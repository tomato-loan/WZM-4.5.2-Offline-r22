package com.unity3d.services.core.media;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.zip.CRC32;
import java.util.zip.Inflater;
import java.util.zip.InflaterInputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;
import java.util.TreeMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.atomic.AtomicLong;

import javax.crypto.Cipher;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;

import org.json.JSONArray;
import org.json.JSONObject;

import android.content.SharedPreferences;

import net.lingala.zip4j.ZipFile;
import net.lingala.zip4j.model.FileHeader;
import net.lingala.zip4j.progress.ProgressMonitor;

// Same flow as the 7723 data download (sjxz plugin): game.gpd for the pack -> 3 parallel resumable ranges -> md5 -> zip4j unpack
final class Dl7723 {

    interface Sink {
        void stage(String phase);
        void progress(String phase, long done, long total);
        boolean cancelled();
    }

    static final class Pack {
        int num;
        String url, backup, md5, path, ext;
        long size;
    }

    static final String GAME_ID = "222824";
    private static final String GATEWAY = "http://m.gateway.7723api.com/v3/";
    private static final String SIGN_KEY = "__WZM_7723_SIGN_KEY__";
    private static final String AES_KEY = "__WZM_7723_AES_KEY__";
    private static final String AES_IV = "d9d71b495a614afc";
    private static final String UA = "okhttp/3.12.0";
    private static final int BLOCKS = 3;

    private final SharedPreferences sp;
    private final File filesDir;
    private final String pkg;

    Dl7723(SharedPreferences sp, File filesDir, String pkg) {
        this.sp = sp;
        this.filesDir = filesDir;
        this.pkg = pkg;
    }

    // ---------- API ----------

    List<Pack> query() throws IOException {
        IOException last = null;
        // the gateway sometimes answers an "ok" stub page, retry a few times
        for (int i = 0; i < 8; i++) {
            try {
                String body = request();
                List<Pack> list = parse(body);
                if (list != null) return list;
            } catch (IOException e) {
                last = e;
            }
            sleep(600L + i * 400L);
        }
        throw last != null ? last : new IOException("资源服务器没有返回清单");
    }

    static String request() throws IOException {
        TreeMap<String, String> head = new TreeMap<>();
        head.put("app-id", "7723cn_android_tool");
        head.put("did", "GT-9500");
        head.put("version", "5.7.1");
        head.put("nonce-str", nonce());
        head.put("time-stamp", String.valueOf(System.currentTimeMillis() / 1000));
        head.put("format", "json");
        head.put("enable-base64", "1");
        head.put("sign-type", "md5");
        head.put("charset", "utf8");
        head.put("method", "game.gpd");
        // a CDN caches by URL in front of the gateway; a signed random param makes every call reach the origin
        String bust = String.valueOf(100000000 + new Random().nextInt(900000000));
        TreeMap<String, String> signed = new TreeMap<>(head);
        signed.put("game_id", GAME_ID);
        signed.put("params_version_code", "1");
        signed.put("t", bust);
        StringBuilder sb = new StringBuilder();
        for (String k : signed.keySet()) {
            if (sb.length() > 0) sb.append('&');
            sb.append(k).append('=').append(signed.get(k));
        }
        head.put("sign", md5Hex(sb.append(SIGN_KEY).toString().getBytes("UTF-8")));
        head.put("vers-code", "1");
        head.put("agent-code", "web");
        head.put("wwwid", "0");

        HttpURLConnection c = (HttpURLConnection) new URL(GATEWAY + "game/gpd/game_id/" + GAME_ID
                + "/params_version_code/1/t/" + bust).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        c.setRequestProperty("User-Agent", UA);
        for (String k : head.keySet()) c.setRequestProperty(k, head.get(k));
        try {
            int code = c.getResponseCode();
            if (code != 200) throw new IOException("资源服务器 HTTP " + code);
            return readAll(c.getInputStream());
        } finally {
            c.disconnect();
        }
    }

    static List<Pack> parse(String body) {
        if (body == null) return null;
        String text = body.trim();
        if (!text.contains("public_response") && text.matches("[0-9a-fA-F]{32,}")) text = aes(text);
        if (text == null || !text.contains("game_gpd_response")) return null;
        try {
            JSONObject o = new JSONObject(text);
            JSONObject pr = o.optJSONObject("public_response");
            if (pr != null && pr.optInt("code") != 20000) return null;
            JSONArray arr = o.optJSONArray("game_gpd_response");
            if (arr == null || arr.length() == 0) return null;
            List<Pack> out = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject b = arr.getJSONObject(i);
                Pack p = new Pack();
                p.num = b.optInt("data_num", i + 1);
                p.url = b.optString("data_url", "");
                p.backup = b.optString("backup_url", "");
                p.md5 = b.optString("data_md5", "").toLowerCase();
                p.path = b.optString("data_path", "");
                if (p.url.isEmpty() || !p.md5.matches("[0-9a-f]{32}")) continue;
                String name = p.url.split("[?#]")[0];
                name = name.substring(name.lastIndexOf('/') + 1);
                int dot = name.lastIndexOf('.');
                p.ext = dot > 0 ? name.substring(dot).toLowerCase() : "";
                out.add(p);
            }
            Collections.sort(out, (a, b) -> Integer.compare(a.num, b.num));
            return out.isEmpty() ? null : out;
        } catch (Exception e) {
            return null;
        }
    }

    // ---------- state ----------

    File zipFile(Pack p) {
        return new File(filesDir, p.md5 + p.ext);
    }

    File unzipDir(Pack p) {
        File ours = filesDir.getParentFile();
        if (p.path.isEmpty() || p.path.replaceAll("/+$", "").endsWith(pkg)) return ours;
        return new File(p.path);
    }

    boolean installed(Pack p) {
        return sp.getBoolean("done_" + p.md5, false)
                || new File(unzipDir(p), ".unzip_complete" + p.md5 + p.ext).isFile();
    }

    void markDone(Pack p) {
        sp.edit().putBoolean("done_" + p.md5, true).apply();
        try {
            new File(unzipDir(p), ".unzip_complete" + p.md5 + p.ext).createNewFile();
        } catch (IOException ignored) { }
    }

    // a new id doesn't mean new content: check local files against the new pack's directory one by one.
    // null: less than half of this pack is local (or it's outside our dir), do the full download as before.
    // empty: everything matches, marked installed. Non-empty: only these files are missing.
    List<PackList.Entry> reconcile(Pack p) throws IOException {
        if (!unzipDir(p).equals(filesDir.getParentFile())) return null;
        List<PackList.Entry> list = remoteList(p);
        if (list.isEmpty()) return null;
        java.util.Map<String, PackList.Entry> old = new java.util.HashMap<>();
        List<PackList.Entry> had = PackList.load(filesDir);
        if (had != null) for (PackList.Entry e : had) old.put(e.name, e);
        List<PackList.Entry> miss = new ArrayList<>();
        for (PackList.Entry e : list) {
            File f = new File(filesDir, e.name);
            PackList.Entry o = old.get(e.name);
            boolean same = f.isFile() && f.length() == e.size && (o == null || o.size != e.size || o.crc == e.crc);
            if (!same) miss.add(e);
        }
        if (PackList.bytes(miss) * 2 > PackList.bytes(list)) return null;
        if (miss.isEmpty()) {
            PackList.merge(filesDir, list);
            markDone(p);
        }
        return miss;
    }

    long downloaded(Pack p) {
        long n = 0;
        for (int i = 0; i < BLOCKS; i++) n += sp.getLong("blk_" + p.md5 + "_" + i, 0);
        return n;
    }

    long size(Pack p) throws IOException {
        if (p.size > 0) return p.size;
        long known = sp.getLong("size_" + p.md5, 0);
        if (known > 0) return p.size = known;
        for (String u : new String[]{p.url, p.backup}) {
            if (u == null || u.isEmpty()) continue;
            HttpURLConnection c = open(u, "bytes=0-0");
            try {
                String cr = c.getHeaderField("Content-Range");
                if (c.getResponseCode() == 206 && cr != null && cr.contains("/")) {
                    p.size = Long.parseLong(cr.substring(cr.lastIndexOf('/') + 1).trim());
                    sp.edit().putLong("size_" + p.md5, p.size).apply();
                    return p.size;
                }
            } finally {
                c.disconnect();
            }
        }
        throw new IOException("无法获取数据包大小");
    }

    // ---------- download ----------

    String download(Pack p, Sink sink) {
        long total;
        try {
            total = size(p);
        } catch (IOException e) {
            return "连接资源服务器失败，请检查网络后重试";
        }
        File out = zipFile(p);
        if (!out.isFile() && downloaded(p) > 0) clearBlocks(p);
        long part = total / BLOCKS;
        long[][] ranges = new long[BLOCKS][2];
        for (int i = 0; i < BLOCKS; i++) {
            ranges[i][0] = i * part;
            ranges[i][1] = i == BLOCKS - 1 ? total - 1 : (i + 1) * part - 1;
        }
        final AtomicLong done = new AtomicLong(downloaded(p));
        sink.progress("dl", done.get(), total);
        // first 3 tries on the main URL, last 3 on the backup
        for (int attempt = 0; attempt < 6 && !sink.cancelled(); attempt++) {
            final String url = attempt <= 2 || p.backup.isEmpty() ? p.url : p.backup;
            final boolean[] failed = new boolean[BLOCKS];
            final CountDownLatch latch = new CountDownLatch(BLOCKS);
            for (int i = 0; i < BLOCKS; i++) {
                final int idx = i;
                new Thread(() -> {
                    try {
                        failed[idx] = !block(p, url, out, idx, ranges[idx], done, total, sink);
                    } finally {
                        latch.countDown();
                    }
                }, "wzm-dl-" + i).start();
            }
            try {
                latch.await();
            } catch (InterruptedException e) {
                return null;
            }
            if (sink.cancelled()) return null;
            boolean any = false;
            for (boolean f : failed) any |= f;
            if (!any && downloaded(p) >= total) break;
            sleep(3000);
        }
        if (sink.cancelled()) return null;
        if (downloaded(p) < total) return "网络不稳定，下载已暂停，点击重试会从断点继续";
        sink.progress("dl", total, total);
        return null;
    }

    private boolean block(Pack p, String url, File out, int idx, long[] range,
                          AtomicLong done, long total, Sink sink) {
        String key = "blk_" + p.md5 + "_" + idx;
        long have = sp.getLong(key, 0);
        long from = range[0] + have;
        if (from > range[1]) return true;
        HttpURLConnection c = null;
        RandomAccessFile raf = null;
        try {
            c = open(url, "bytes=" + from + "-" + range[1]);
            if (c.getResponseCode() != 206) return false;
            InputStream in = c.getInputStream();
            raf = new RandomAccessFile(out, "rw");
            raf.seek(from);
            byte[] buf = new byte[1 << 16];
            long lastSave = System.currentTimeMillis(), unsaved = 0;
            int r;
            while ((r = in.read(buf)) > 0) {
                long room = range[1] - (range[0] + have) + 1;
                if (r > room) r = (int) room;
                raf.write(buf, 0, r);
                have += r;
                unsaved += r;
                long now = System.currentTimeMillis();
                if (now - lastSave > 1000 || unsaved > 512 * 1024) {
                    sp.edit().putLong(key, have).apply();
                    lastSave = now;
                    unsaved = 0;
                }
                sink.progress("dl", done.addAndGet(r), total);
                if (sink.cancelled() || room <= r) break;
            }
            return range[0] + have > range[1];
        } catch (IOException e) {
            return false;
        } finally {
            sp.edit().putLong(key, have).apply();
            try { if (raf != null) raf.close(); } catch (IOException ignored) { }
            if (c != null) c.disconnect();
        }
    }

    void clearBlocks(Pack p) {
        SharedPreferences.Editor ed = sp.edit();
        for (int i = 0; i < BLOCKS; i++) ed.remove("blk_" + p.md5 + "_" + i);
        ed.apply();
    }

    // ---------- verify and unpack ----------

    String verify(Pack p, Sink sink) {
        File f = zipFile(p);
        try {
            MessageDigest md = MessageDigest.getInstance("MD5");
            long total = f.length(), done = 0;
            FileInputStream in = new FileInputStream(f);
            try {
                byte[] buf = new byte[1 << 16];
                int r;
                while ((r = in.read(buf)) > 0) {
                    md.update(buf, 0, r);
                    done += r;
                    sink.progress("md5", done, total);
                    if (sink.cancelled()) return null;
                }
            } finally {
                in.close();
            }
            if (hex(md.digest()).equals(p.md5)) return null;
        } catch (Exception e) {
            return "读取数据包失败，请重试";
        }
        f.delete();
        clearBlocks(p);
        return "下载文件损坏，已删除，点击重试将重新下载";
    }

    long unzipSize(Pack p) {
        try {
            long n = 0;
            for (FileHeader h : new ZipFile(zipFile(p)).getFileHeaders()) n += h.getUncompressedSize();
            return n;
        } catch (Exception e) {
            return -1;
        }
    }

    String extract(Pack p, Sink sink) {
        File zip = zipFile(p);
        File dst = unzipDir(p);
        try {
            ZipFile zf = new ZipFile(zip);
            zf.setRunInThread(true);
            ProgressMonitor pm = zf.getProgressMonitor();
            zf.extractAll(dst.getAbsolutePath());
            while (pm.getState() == ProgressMonitor.State.BUSY) {
                if (sink.cancelled()) {
                    pm.setCancelAllTasks(true);
                    return null;
                }
                sink.progress("unzip", pm.getWorkCompleted(), pm.getTotalWork());
                sleep(200);
            }
            if (pm.getResult() != ProgressMonitor.Result.SUCCESS) {
                Exception ex = pm.getException();
                return "解压失败" + (ex != null && ex.getMessage() != null ? "：" + ex.getMessage() : "") + "，点击重试";
            }
            sink.progress("unzip", pm.getTotalWork(), pm.getTotalWork());
        } catch (Exception e) {
            return "解压失败，点击重试";
        }
        sp.edit().putBoolean("done_" + p.md5, true).apply();
        try {
            new File(dst, ".unzip_complete" + p.md5 + p.ext).createNewFile();
        } catch (IOException ignored) { }
        if (dst.equals(filesDir.getParentFile())) {
            try {
                PackList.merge(filesDir, PackList.central(zip, p.md5));
            } catch (IOException ignored) { }
        }
        zip.delete();
        clearBlocks(p);
        return null;
    }

    // ---------- manifest and repair ----------

    // no full download: read the remote zip's central directory by range
    List<PackList.Entry> remoteList(Pack p) throws IOException {
        return PackList.central((pos, n) -> range(p, pos, n), size(p), p.md5);
    }

    private ByteBuffer range(Pack p, long pos, int n) throws IOException {
        IOException last = null;
        for (String u : new String[]{p.url, p.backup}) {
            if (u == null || u.isEmpty()) continue;
            HttpURLConnection c = null;
            try {
                c = open(u, "bytes=" + pos + "-" + (pos + n - 1));
                if (c.getResponseCode() != 206) { last = new IOException("资源服务器 HTTP " + c.getResponseCode()); continue; }
                byte[] b = new byte[n];
                int off = 0, r;
                try (InputStream in = c.getInputStream()) {
                    while (off < n && (r = in.read(b, off, n - off)) > 0) off += r;
                }
                if (off == n) return ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN);
                last = new IOException("读取中断");
            } catch (IOException e) {
                last = e;
            } finally {
                if (c != null) c.disconnect();
            }
        }
        throw last != null ? last : new IOException("没有可用的下载地址");
    }

    // download one file by range and inflate to dst, replace only if CRC and size match
    String fetch(Pack p, PackList.Entry e, File dst, AtomicLong done, long total, Sink sink) {
        File tmp = new File(dst.getPath() + ".part");
        if (e.method != 0 && e.method != 8) return "数据包压缩格式不支持";
        long base = done.get();
        for (int attempt = 0; attempt < 4 && !sink.cancelled(); attempt++) {
            String url = attempt < 2 || p.backup.isEmpty() ? p.url : p.backup;
            HttpURLConnection c = null;
            try {
                ByteBuffer h = range(p, e.off, 30);
                if (h.getInt(0) != 0x04034b50) return "数据包文件头损坏";
                long data = e.off + 30 + (h.getShort(26) & 0xffff) + (h.getShort(28) & 0xffff);
                if (e.comp == 0) {
                    dst.getParentFile().mkdirs();
                    new FileOutputStream(dst).close();
                    return null;
                }
                c = open(url, "bytes=" + data + "-" + (data + e.comp - 1));
                if (c.getResponseCode() != 206) continue;
                dst.getParentFile().mkdirs();
                CRC32 crc = new CRC32();
                long n = 0;
                done.set(base);
                try (InputStream raw = c.getInputStream();
                     InputStream in = e.method == 8 ? new InflaterInputStream(raw, new Inflater(true), 1 << 16) : raw;
                     OutputStream os = new FileOutputStream(tmp)) {
                    byte[] buf = new byte[1 << 16];
                    int r;
                    while (n < e.size && (r = in.read(buf, 0, (int) Math.min(buf.length, e.size - n))) > 0) {
                        os.write(buf, 0, r);
                        crc.update(buf, 0, r);
                        n += r;
                        sink.progress("repair", done.addAndGet(r), total);
                        if (sink.cancelled()) return null;
                    }
                }
                if (n != e.size || crc.getValue() != e.crc) continue;
                if (dst.exists()) dst.delete();
                if (!tmp.renameTo(dst)) return "写入失败：" + e.name;
                return null;
            } catch (IOException ex) {
                sleep(1500);
            } finally {
                if (c != null) c.disconnect();
                tmp.delete();
            }
        }
        if (sink.cancelled()) return null;
        done.set(base);
        return "网络不稳定，补齐中断，点击重试会接着补";
    }

    // ---------- utils ----------

    private HttpURLConnection open(String url, String range) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(60000);
        c.setRequestProperty("User-Agent", UA);
        c.setRequestProperty("Accept-Encoding", "identity");
        if (range != null) c.setRequestProperty("Range", range);
        c.setInstanceFollowRedirects(true);
        return c;
    }

    private static String aes(String hexText) {
        try {
            byte[] raw = new byte[hexText.length() / 2];
            for (int i = 0; i < raw.length; i++)
                raw[i] = (byte) Integer.parseInt(hexText.substring(i * 2, i * 2 + 2), 16);
            Cipher c = Cipher.getInstance("AES/CBC/PKCS5Padding");
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(AES_KEY.getBytes("UTF-8"), "AES"),
                    new IvParameterSpec(AES_IV.getBytes("UTF-8")));
            return new String(c.doFinal(raw), "UTF-8");
        } catch (Exception e) {
            return null;
        }
    }

    private static String nonce() {
        String a = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        Random r = new Random();
        StringBuilder sb = new StringBuilder(32);
        for (int i = 0; i < 32; i++) sb.append(a.charAt(r.nextInt(a.length())));
        return sb.toString();
    }

    static String md5Hex(byte[] b) {
        try {
            return hex(MessageDigest.getInstance("MD5").digest(b));
        } catch (Exception e) {
            return "";
        }
    }

    private static String hex(byte[] d) {
        StringBuilder sb = new StringBuilder(d.length * 2);
        for (byte x : d) sb.append(String.format("%02x", x & 0xff));
        return sb.toString();
    }

    static String readAll(InputStream in) throws IOException {
        try {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int r;
            while ((r = in.read(buf)) > 0 && bos.size() < (1 << 20)) bos.write(buf, 0, r);
            return bos.toString("UTF-8");
        } finally {
            in.close();
        }
    }

    private static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException ignored) { }
    }
}
