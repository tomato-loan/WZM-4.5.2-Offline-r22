package com.unity3d.services.core.media;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipInputStream;

final class ZipKit {

    interface Cancel { boolean isCancelled(); }

    interface Progress { void onProgress(long done, long total); }

    interface FreeSpace { long freeBytes(); }

    private static final long SPACE_HEADROOM = 512L * 1024 * 1024;

    private ZipKit() { }

    // entries look like files/x, Android/data/pkg/files/x, any/prefix/files/x
    static String filesPrefix(String n) {
        if (n.equals("files") || n.startsWith("files/")) return "files/";
        int idx = n.indexOf("/files/");
        if (idx >= 0) return n.substring(0, idx + "/files/".length());
        return null;
    }

    static boolean isJunk(String n) {
        return n.startsWith("__MACOSX/") || n.contains("/__MACOSX/") || n.endsWith(".DS_Store");
    }

    static String normalize(String name) {
        String n = name.replace('\\', '/');
        while (n.startsWith("./")) n = n.substring(2);
        return n;
    }

    // scan a zip, returns {files root prefix, total uncompressed bytes}, null if not recognized
    static String[] scanRoot(InputStream raw, Cancel cancel) throws IOException {
        Map<String, long[]> stat = new HashMap<>();
        long zipTotal = 0;
        ZipInputStream zis = null;
        try {
            zis = new ZipInputStream(new BufferedInputStream(raw, 1 << 16));
            ZipEntry e;
            while ((e = zis.getNextEntry()) != null) {
                if (cancel != null && cancel.isCancelled()) return null;
                String n = normalize(e.getName());
                if (isJunk(n)) { zis.closeEntry(); continue; }
                long size = e.getSize();
                if (size < 0) {
                    // data-descriptor zips have no sizes in the header, count while reading
                    size = 0;
                    byte[] measure = new byte[1 << 16];
                    int r;
                    while ((r = zis.read(measure)) > 0) size += r;
                }
                zipTotal += size;
                String prefix = filesPrefix(n);
                if (prefix != null) {
                    long[] v = stat.get(prefix);
                    if (v == null) stat.put(prefix, new long[]{size, 1});
                    else { v[0] += size; v[1] += 1; }
                }
                zis.closeEntry();
            }
        } finally {
            closeQuiet(zis);
        }
        String best = null;
        long bestBytes = 0;
        for (Map.Entry<String, long[]> en : stat.entrySet()) {
            if (en.getValue()[0] > bestBytes) { bestBytes = en.getValue()[0]; best = en.getKey(); }
        }
        if (best == null || bestBytes <= 0) return null;
        // files/ must be at least half the archive, avoids false hits on small same-name folders
        if (zipTotal > 0 && bestBytes * 2 < zipTotal) return null;
        return new String[]{best, String.valueOf(bestBytes)};
    }

    // read the central directory (ZIP64 too) from the file tail only, tens of ms; null falls back to a stream scan
    static String[] scanCentral(java.nio.channels.FileChannel ch) {
        try {
            long len = ch.size();
            int tail = (int) Math.min(len, 65557);
            java.nio.ByteBuffer t = readAt(ch, len - tail, tail);
            int eocd = -1;
            for (int i = tail - 22; i >= 0; i--) {
                if (t.getInt(i) == 0x06054b50) { eocd = i; break; }
            }
            if (eocd < 0) return null;
            long count = t.getShort(eocd + 10) & 0xffff;
            long cdSize = t.getInt(eocd + 12) & 0xffffffffL;
            long cdOff = t.getInt(eocd + 16) & 0xffffffffL;
            if (eocd >= 20 && t.getInt(eocd - 20) == 0x07064b50) {
                long z64 = t.getLong(eocd - 20 + 8);
                java.nio.ByteBuffer z = readAt(ch, z64, 56);
                if (z.getInt(0) != 0x06064b50) return null;
                count = z.getLong(32);
                cdSize = z.getLong(40);
                cdOff = z.getLong(48);
            }
            if (cdSize <= 0 || cdSize > (256L << 20) || cdOff + cdSize > len) return null;
            java.nio.ByteBuffer cd = readAt(ch, cdOff, (int) cdSize);
            Map<String, long[]> stat = new HashMap<>();
            long zipTotal = 0;
            int p = 0;
            for (long n = 0; n < count && p + 46 <= cdSize; n++) {
                if (cd.getInt(p) != 0x02014b50) return null;
                long usize = cd.getInt(p + 24) & 0xffffffffL;
                int nl = cd.getShort(p + 28) & 0xffff, xl = cd.getShort(p + 30) & 0xffff, cl = cd.getShort(p + 32) & 0xffff;
                byte[] nb = new byte[nl];
                for (int i = 0; i < nl; i++) nb[i] = cd.get(p + 46 + i);
                String name = normalize(new String(nb, "UTF-8"));
                if (usize == 0xffffffffL) {
                    int x = p + 46 + nl, end = x + xl;
                    while (x + 4 <= end) {
                        int id = cd.getShort(x) & 0xffff, sz = cd.getShort(x + 2) & 0xffff;
                        if (id == 1 && sz >= 8) { usize = cd.getLong(x + 4); break; }
                        x += 4 + sz;
                    }
                }
                p += 46 + nl + xl + cl;
                if (isJunk(name) || name.endsWith("/")) continue;
                zipTotal += usize;
                String prefix = filesPrefix(name);
                if (prefix == null) continue;
                long[] v = stat.get(prefix);
                if (v == null) stat.put(prefix, new long[]{usize, 1});
                else { v[0] += usize; v[1] += 1; }
            }
            String best = null;
            long bestBytes = 0;
            for (Map.Entry<String, long[]> en : stat.entrySet()) {
                if (en.getValue()[0] > bestBytes) { bestBytes = en.getValue()[0]; best = en.getKey(); }
            }
            if (best == null || bestBytes <= 0) return new String[0];
            if (zipTotal > 0 && bestBytes * 2 < zipTotal) return new String[0];
            return new String[]{best, String.valueOf(bestBytes)};
        } catch (Exception e) {
            return null;
        }
    }

    private static java.nio.ByteBuffer readAt(java.nio.channels.FileChannel ch, long pos, int n) throws IOException {
        java.nio.ByteBuffer b = java.nio.ByteBuffer.allocate(n).order(java.nio.ByteOrder.LITTLE_ENDIAN);
        while (b.hasRemaining()) {
            int r = ch.read(b, pos + b.position());
            if (r < 0) throw new IOException("eof");
        }
        b.flip();
        return b;
    }

    // single-pass stream unpack: rootPrefix contents into dstRoot, total comes from the scan
    static String extractSinglePass(InputStream raw, String rootPrefix, File dstRoot,
                                    long total, Progress cb, Cancel cancel) {
        String root = canonical(dstRoot);
        ZipInputStream zis = null;
        long done = 0;
        byte[] buf = new byte[1 << 16];
        try {
            zis = new ZipInputStream(new BufferedInputStream(raw, 1 << 16));
            ZipEntry e;
            while ((e = zis.getNextEntry()) != null) {
                if (cancel != null && cancel.isCancelled()) return null;
                String n = normalize(e.getName());
                if (isJunk(n) || !n.startsWith(rootPrefix)) { zis.closeEntry(); continue; }
                String rel = n.substring(rootPrefix.length());
                if (rel.isEmpty() || rel.equals("/")) { zis.closeEntry(); continue; }
                File target = safeFile(root, rel);
                if (target == null) { zis.closeEntry(); continue; }
                if (e.isDirectory()) {
                    target.mkdirs();
                    zis.closeEntry();
                    continue;
                }
                target.getParentFile().mkdirs();
                OutputStream os = new FileOutputStream(target);
                int r;
                long tick = System.currentTimeMillis();
                while ((r = zis.read(buf)) > 0) {
                    os.write(buf, 0, r);
                    done += r;
                    if (System.currentTimeMillis() - tick >= 400) {
                        tick = System.currentTimeMillis();
                        if (cb != null) cb.onProgress(done, total);
                    }
                    if (cancel != null && cancel.isCancelled()) { os.close(); return null; }
                }
                os.close();
                zis.closeEntry();
            }
            if (cb != null) cb.onProgress(done, total);
            return null;
        } catch (IOException ex) {
            return cancel != null && cancel.isCancelled() ? null : "导入中断，请重新选择文件重试";
        } finally {
            closeQuiet(zis);
        }
    }

    // downloaded local zip: random access, per-file resume
    static String extractFile(File zip, File dstRoot, FreeSpace free,
                              Progress cb, Cancel cancel) throws IOException {
        String root = canonical(dstRoot);
        ZipFile zf = null;
        try {
            zf = new ZipFile(zip);
            Map<String, long[]> stat = new HashMap<>();
            List<ZipEntry> entries = new ArrayList<>();
            Enumeration<? extends ZipEntry> en0 = zf.entries();
            while (en0.hasMoreElements()) {
                ZipEntry e = en0.nextElement();
                String n = normalize(e.getName());
                if (isJunk(n)) continue;
                entries.add(e);
                String prefix = filesPrefix(n);
                if (prefix != null) {
                    long size = e.getSize() > 0 ? e.getSize() : 0;
                    long[] v = stat.get(prefix);
                    if (v == null) stat.put(prefix, new long[]{size, 1});
                    else { v[0] += size; v[1] += 1; }
                }
            }
            String rootPrefix = null;
            long total = 0;
            for (Map.Entry<String, long[]> en : stat.entrySet()) {
                if (en.getValue()[0] > total) { total = en.getValue()[0]; rootPrefix = en.getKey(); }
            }
            if (rootPrefix == null || total <= 0) return "压缩包里没有找到 files 文件夹";
            if (free != null) {
                long avail = free.freeBytes();
                if (avail > 0 && avail < total + SPACE_HEADROOM) {
                    return "存储空间不足，需要约 " + gb(total) + " GB 可用空间";
                }
            }
            long done = 0;
            long tick = System.currentTimeMillis();
            byte[] buf = new byte[1 << 16];
            for (ZipEntry e : entries) {
                if (cancel != null && cancel.isCancelled()) return null;
                String n = normalize(e.getName());
                if (!n.startsWith(rootPrefix)) continue;
                String rel = n.substring(rootPrefix.length());
                if (rel.isEmpty() || rel.equals("/")) continue;
                File target = safeFile(root, rel);
                if (target == null) continue;
                if (e.isDirectory()) { target.mkdirs(); continue; }
                // same name and size: skip, so a retry works as a resume
                if (target.isFile() && target.length() == e.getSize()) {
                    done += e.getSize();
                    if (cb != null) cb.onProgress(done, total);
                    continue;
                }
                target.getParentFile().mkdirs();
                InputStream in = zf.getInputStream(e);
                OutputStream os = new FileOutputStream(target);
                int r;
                while ((r = in.read(buf)) > 0) {
                    os.write(buf, 0, r);
                    done += r;
                    if (System.currentTimeMillis() - tick >= 400) {
                        tick = System.currentTimeMillis();
                        if (cb != null) cb.onProgress(done, total);
                    }
                    if (cancel != null && cancel.isCancelled()) { os.close(); in.close(); return null; }
                }
                os.close();
                in.close();
                if (cb != null) cb.onProgress(done, total);
            }
            if (cb != null) cb.onProgress(done, total);
            return null;
        } catch (IOException ex) {
            return cancel != null && cancel.isCancelled() ? null : "解压中断，可点击重试继续";
        } finally {
            try { if (zf != null) zf.close(); } catch (IOException ignored) { }
        }
    }

    static File safeFile(String dstRoot, String rel) {
        if (rel.startsWith("/") || rel.contains("..")) return null;
        File f = new File(dstRoot, rel);
        try {
            if (!f.getCanonicalPath().startsWith(dstRoot)) return null;
        } catch (IOException ignored) {
            return null;
        }
        return f;
    }

    static String canonical(File f) {
        try {
            return f.getCanonicalPath();
        } catch (IOException e) {
            return f.getAbsolutePath();
        }
    }

    static long gb(long bytes) {
        return bytes / (1024L * 1024 * 1024);
    }

    static void closeQuiet(java.io.Closeable c) {
        try { if (c != null) c.close(); } catch (IOException ignored) { }
    }
}
