package wzm.ui;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.util.LruCache;
import android.widget.ImageView;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

// Community images: memory LRU + disk cache, decoded at display size so lists scroll smoothly
final class Pics {
    private static final LruCache<String, Bitmap> MEM = new LruCache<String, Bitmap>(
            (int) Math.min(32L * 1024 * 1024, Runtime.getRuntime().maxMemory() / 10)) {
        @Override
        protected int sizeOf(String key, Bitmap b) {
            return b.getAllocationByteCount();
        }
    };
    private static final ExecutorService POOL = new ThreadPoolExecutor(2, 2, 30, TimeUnit.SECONDS, new LinkedBlockingQueue<>(), r -> {
        Thread t = new Thread(r, "wzm-pic");
        t.setDaemon(true);
        t.setPriority(Thread.MIN_PRIORITY + 1);
        return t;
    });
    private static File dir;
    private static ConnectivityManager cm;

    static void init(Context ctx) {
        if (dir == null) {
            dir = new File(ctx.getCacheDir(), "wzm_pics");
            dir.mkdirs();
        }
        if (cm == null) cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
    }

    // data saver on and on mobile data: large images don't autoload
    static boolean metered() {
        try {
            NetworkCapabilities c = cm.getNetworkCapabilities(cm.getActiveNetwork());
            return c == null || !c.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED);
        } catch (Throwable t) {
            return true;
        }
    }

    static void load(final ImageView v, String path, final int maxPx) {
        if (path == null || path.isEmpty()) {
            v.setTag(null);
            v.setImageDrawable(null);
            return;
        }
        final String url = path.startsWith("http") ? path : Net.SITE + path;
        final String key = url + "@" + maxPx;
        v.setTag(key);
        Bitmap hit = MEM.get(key);
        if (hit != null) {
            v.setImageBitmap(hit);
            return;
        }
        v.setImageDrawable(null);
        POOL.execute(() -> {
            Bitmap b = fetch(url, maxPx);
            if (b == null) return;
            MEM.put(key, b);
            Ui.MAIN.post(() -> {
                if (key.equals(v.getTag())) {
                    v.setImageBitmap(b);
                    if (Kit.motion()) {
                        v.setAlpha(0f);
                        v.animate().alpha(1f).setDuration(160).setInterpolator(Kit.STD).start();
                    }
                }
            });
        });
    }

    interface Got {
        void got(Bitmap b);
    }

    // small images with alpha (stickers), ARGB decode, callback on the main thread
    static void bitmap(String path, final int maxPx, final Got cb) {
        final String url = path.startsWith("http") ? path : Net.SITE + path;
        final String key = "a:" + url + "@" + maxPx;
        Bitmap hit = MEM.get(key);
        if (hit != null) {
            cb.got(hit);
            return;
        }
        POOL.execute(() -> {
            Bitmap b = fetch(url, maxPx, true);
            if (b == null) return;
            MEM.put(key, b);
            Ui.MAIN.post(() -> cb.got(b));
        });
    }

    private static Bitmap fetch(String url, int maxPx) {
        return fetch(url, maxPx, false);
    }

    private static Bitmap fetch(String url, int maxPx, boolean alpha) {
        try {
            File f = new File(dir, hash(url));
            if (!f.isFile() || f.length() == 0) {
                File tmp = new File(dir, f.getName() + ".part");
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(20000);
                try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(tmp)) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                } finally {
                    c.disconnect();
                }
                if (!tmp.renameTo(f)) return null;
                trim();
            }
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(f.getPath(), o);
            int s = 1;
            while (Math.max(o.outWidth, o.outHeight) / (s * 2) >= maxPx) s *= 2;
            o.inJustDecodeBounds = false;
            o.inSampleSize = s;
            o.inPreferredConfig = alpha ? Bitmap.Config.ARGB_8888 : Bitmap.Config.RGB_565;
            return BitmapFactory.decodeFile(f.getPath(), o);
        } catch (Throwable t) {
            return null;
        }
    }

    private static long lastTrim;

    // drop the oldest files when the disk cache passes 80 MB
    private static void trim() {
        if (System.currentTimeMillis() - lastTrim < 60000) return;
        lastTrim = System.currentTimeMillis();
        File[] fs = dir.listFiles();
        if (fs == null) return;
        long total = 0;
        for (File f : fs) total += f.length();
        if (total < 80L * 1024 * 1024) return;
        java.util.Arrays.sort(fs, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (File f : fs) {
            if (total < 60L * 1024 * 1024) break;
            total -= f.length();
            f.delete();
        }
    }

    static long cacheBytes() {
        File[] fs = dir == null ? null : dir.listFiles();
        long t = 0;
        if (fs != null) for (File f : fs) t += f.length();
        return t;
    }

    static void clearCache() {
        MEM.evictAll();
        File[] fs = dir == null ? null : dir.listFiles();
        if (fs != null) for (File f : fs) f.delete();
    }

    private static String hash(String s) throws Exception {
        byte[] d = MessageDigest.getInstance("SHA-1").digest(s.getBytes("UTF-8"));
        StringBuilder sb = new StringBuilder();
        for (byte b : d) sb.append(String.format("%02x", b));
        return sb.toString();
    }
}
