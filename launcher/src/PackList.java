package com.unity3d.services.core.media;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

// Data pack manifest: size and offset of every file from the zip central directory, used for checks and repair
final class PackList {

    static final String NAME = "wzm_pack.lst";
    static final String LOCAL = "local";
    private static final String HEAD = "#wzm-pack 1";

    static final class Entry {
        String pack, name;
        int method;
        long comp, size, crc, off;
    }

    interface Reader {
        ByteBuffer read(long pos, int n) throws IOException;
    }

    private PackList() { }

    // only real assets count; saves, crash records, shaders and caches are managed by the game
    static boolean required(String rel) {
        return (rel.startsWith("zone/") || rel.startsWith("shard_cache/")) && !rel.endsWith(".tmp");
    }

    static File file(File filesDir) {
        return new File(filesDir, NAME);
    }

    // read the central directory (ZIP64 too), regular files under files/ only, prefix stripped
    static List<Entry> central(Reader r, long len, String pack) throws IOException {
        int tail = (int) Math.min(len, 65557);
        ByteBuffer t = r.read(len - tail, tail);
        int eocd = -1;
        for (int i = tail - 22; i >= 0; i--) {
            if (t.getInt(i) == 0x06054b50) { eocd = i; break; }
        }
        if (eocd < 0) throw new IOException("zip 结尾目录缺失");
        long count = t.getShort(eocd + 10) & 0xffff;
        long cdSize = t.getInt(eocd + 12) & 0xffffffffL;
        long cdOff = t.getInt(eocd + 16) & 0xffffffffL;
        if (eocd >= 20 && t.getInt(eocd - 20) == 0x07064b50) {
            ByteBuffer z = r.read(t.getLong(eocd - 20 + 8), 56);
            if (z.getInt(0) != 0x06064b50) throw new IOException("zip64 目录损坏");
            count = z.getLong(32);
            cdSize = z.getLong(40);
            cdOff = z.getLong(48);
        }
        if (cdSize <= 0 || cdSize > (256L << 20) || cdOff + cdSize > len) throw new IOException("zip 目录大小异常");
        ByteBuffer cd = r.read(cdOff, (int) cdSize);
        List<Entry> all = new ArrayList<>();
        Map<String, Long> prefixBytes = new LinkedHashMap<>();
        int p = 0;
        for (long n = 0; n < count && p + 46 <= cdSize; n++) {
            if (cd.getInt(p) != 0x02014b50) throw new IOException("zip 目录项损坏");
            Entry e = new Entry();
            e.pack = pack;
            int flags = cd.getShort(p + 8) & 0xffff;
            e.method = cd.getShort(p + 10) & 0xffff;
            e.crc = cd.getInt(p + 16) & 0xffffffffL;
            e.comp = cd.getInt(p + 20) & 0xffffffffL;
            e.size = cd.getInt(p + 24) & 0xffffffffL;
            int nl = cd.getShort(p + 28) & 0xffff, xl = cd.getShort(p + 30) & 0xffff, cl = cd.getShort(p + 32) & 0xffff;
            e.off = cd.getInt(p + 42) & 0xffffffffL;
            byte[] nb = new byte[nl];
            for (int i = 0; i < nl; i++) nb[i] = cd.get(p + 46 + i);
            e.name = ZipKit.normalize(new String(nb, "UTF-8"));
            int x = p + 46 + nl, end = x + xl;
            while (x + 4 <= end) {
                int id = cd.getShort(x) & 0xffff, sz = cd.getShort(x + 2) & 0xffff;
                if (id == 1) {
                    int q = x + 4;
                    if (e.size == 0xffffffffL && q + 8 <= x + 4 + sz) { e.size = cd.getLong(q); q += 8; }
                    if (e.comp == 0xffffffffL && q + 8 <= x + 4 + sz) { e.comp = cd.getLong(q); q += 8; }
                    if (e.off == 0xffffffffL && q + 8 <= x + 4 + sz) e.off = cd.getLong(q);
                }
                x += 4 + sz;
            }
            p += 46 + nl + xl + cl;
            if ((flags & 1) != 0 || ZipKit.isJunk(e.name) || e.name.endsWith("/")) continue;
            String prefix = ZipKit.filesPrefix(e.name);
            if (prefix == null) continue;
            Long b = prefixBytes.get(prefix);
            prefixBytes.put(prefix, (b == null ? 0 : b) + e.size);
            all.add(e);
        }
        String best = null;
        long bestBytes = 0;
        for (Map.Entry<String, Long> en : prefixBytes.entrySet()) {
            if (en.getValue() > bestBytes) { bestBytes = en.getValue(); best = en.getKey(); }
        }
        if (best == null) throw new IOException("压缩包里没有找到 files 文件夹");
        List<Entry> out = new ArrayList<>();
        for (Entry e : all) {
            if (!e.name.startsWith(best)) continue;
            e.name = e.name.substring(best.length());
            if (!required(e.name) || ZipKit.safeFile("/x", e.name) == null) continue;
            out.add(e);
        }
        return out;
    }

    static List<Entry> central(File zip, String pack) throws IOException {
        try (FileInputStream in = new FileInputStream(zip); FileChannel ch = in.getChannel()) {
            return central((pos, n) -> readAt(ch, pos, n), ch.size(), pack);
        }
    }

    static ByteBuffer readAt(FileChannel ch, long pos, int n) throws IOException {
        ByteBuffer b = ByteBuffer.allocate(n).order(ByteOrder.LITTLE_ENDIAN);
        while (b.hasRemaining()) {
            if (ch.read(b, pos + b.position()) < 0) throw new IOException("eof");
        }
        b.flip();
        return b;
    }

    static List<Entry> load(File filesDir) {
        File f = file(filesDir);
        if (!f.isFile()) return null;
        List<Entry> out = new ArrayList<>();
        try (BufferedReader br = new BufferedReader(new InputStreamReader(new FileInputStream(f), "UTF-8"))) {
            String line = br.readLine();
            if (line == null || !line.equals(HEAD)) return null;
            while ((line = br.readLine()) != null) {
                String[] c = line.split("\t", 7);
                if (c.length != 7) return null;
                Entry e = new Entry();
                e.pack = c[0];
                e.method = Integer.parseInt(c[1]);
                e.comp = Long.parseLong(c[2]);
                e.size = Long.parseLong(c[3]);
                e.crc = Long.parseLong(c[4]);
                e.off = Long.parseLong(c[5]);
                e.name = c[6];
                out.add(e);
            }
        } catch (IOException | RuntimeException e) {
            return null;
        }
        return out.isEmpty() ? null : out;
    }

    // same name: the newer manifest wins
    static void merge(File filesDir, List<Entry> add) throws IOException {
        Map<String, Entry> m = new LinkedHashMap<>();
        List<Entry> old = load(filesDir);
        if (old != null) for (Entry e : old) m.put(e.name, e);
        for (Entry e : add) m.put(e.name, e);
        File tmp = new File(filesDir, NAME + ".tmp");
        try (Writer w = new OutputStreamWriter(new FileOutputStream(tmp), "UTF-8")) {
            w.write(HEAD + "\n");
            for (Entry e : m.values()) {
                w.write(e.pack + "\t" + e.method + "\t" + e.comp + "\t" + e.size + "\t" + e.crc + "\t" + e.off + "\t" + e.name + "\n");
            }
        }
        File dst = file(filesDir);
        if (!tmp.renameTo(dst)) {
            tmp.delete();
            throw new IOException("清单写入失败");
        }
    }

    // missing or wrong-size files
    static List<Entry> missing(File filesDir, List<Entry> list) {
        List<Entry> out = new ArrayList<>();
        for (Entry e : list) {
            File f = new File(filesDir, e.name);
            if (!f.isFile() || f.length() != e.size) out.add(e);
        }
        return out;
    }

    static long bytes(List<Entry> list) {
        long n = 0;
        for (Entry e : list) n += e.size;
        return n;
    }
}
