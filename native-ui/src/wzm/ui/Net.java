package wzm.ui;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

// Community API: requests on a worker thread, results on the main thread. Credentials live in the game's own SharedPreferences
final class Net {
    static final String SITE = "https://wzm.tomato.loan";
    private static final String API = SITE + "/api/v1";
    private static final String PREFS = "wzm_community";

    interface Done {
        void ok(Object data);

        default void fail(String msg, String code) {
        }
    }

    static final ExecutorService POOL = new ThreadPoolExecutor(3, 3, 30, TimeUnit.SECONDS, new LinkedBlockingQueue<>(), r -> {
        Thread t = new Thread(r, "wzm-net");
        t.setDaemon(true);
        return t;
    });

    static {
        ((ThreadPoolExecutor) POOL).allowCoreThreadTimeOut(true);
    }

    private static SharedPreferences prefs;
    static String lang = "zh";

    static void init(Context ctx, String language) {
        if (prefs == null) prefs = ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        lang = "en".equals(language) ? "en" : "zh";
    }

    static SharedPreferences prefs() {
        return prefs;
    }

    static String token() {
        return prefs == null ? "" : prefs.getString("token", "");
    }

    static void setToken(String t) {
        if (prefs != null) prefs.edit().putString("token", t == null ? "" : t).apply();
    }

    static boolean signedIn() {
        return !token().isEmpty();
    }

    static String q(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    static void get(String path, Done cb) {
        call("GET", path, null, cb);
    }

    static void post(String path, JSONObject body, Done cb) {
        call("POST", path, body == null ? new JSONObject() : body, cb);
    }

    static void delete(String path, Done cb) {
        call("DELETE", path, null, cb);
    }

    static void call(final String method, final String path, final JSONObject body, final Done cb) {
        final byte[] raw = body == null ? null : body.toString().getBytes(StandardCharsets.UTF_8);
        POOL.execute(() -> run(method, path, raw, "application/json", cb));
    }

    // image upload: multipart, field name file
    static void upload(final String path, final byte[] jpeg, final Done cb) {
        POOL.execute(() -> {
            String b = "----wzm" + Long.toHexString(System.nanoTime());
            ByteArrayOutputStream out = new ByteArrayOutputStream(jpeg.length + 512);
            byte[] head = ("--" + b + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"pic.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n").getBytes(StandardCharsets.UTF_8);
            out.write(head, 0, head.length);
            out.write(jpeg, 0, jpeg.length);
            byte[] tail = ("\r\n--" + b + "--\r\n").getBytes(StandardCharsets.UTF_8);
            out.write(tail, 0, tail.length);
            run("POST", path, out.toByteArray(), "multipart/form-data; boundary=" + b, cb);
        });
    }

    private static void run(String method, String path, byte[] body, String type, Done cb) {
        Object data = null;
        String err = null, code = "";
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(API + path).openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(20000);
            c.setUseCaches(false);
            c.setRequestMethod(method);
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("X-WZM-Lang", lang);
            c.setRequestProperty("User-Agent", "WZM-Panel/" + Ui.VERSION);
            String t = token();
            if (!t.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + t);
            if (body != null) {
                c.setRequestProperty("Origin", SITE);
                c.setRequestProperty("Content-Type", type);
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(body.length);
                try (OutputStream os = c.getOutputStream()) {
                    os.write(body);
                }
            }
            int status = c.getResponseCode();
            InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
            String text = in == null ? "" : read(in);
            JSONObject j = null;
            try {
                j = new JSONObject(text);
            } catch (Exception ignored) {
            }
            if (j != null && j.optBoolean("ok")) {
                data = j.opt("data");
            } else {
                code = j == null ? "http_" + status : j.optString("code", "http_" + status);
                err = j != null && !j.optString("msg").isEmpty() ? Str.server(j.optString("msg"))
                        : status == 403 || status == 444 ? Str.t("请求被防火墙拦截了", "Blocked by the firewall") : Str.t("服务器开小差了，稍后再试", "Server error, try again later");
                if (status == 401 && !token().isEmpty()) {
                    setToken("");
                    Me.clear();
                }
            }
        } catch (Exception e) {
            err = Str.t("网络不太好，检查一下再试", "Network problem, try again");
            code = "network";
        } finally {
            if (c != null) c.disconnect();
        }
        final Object d = data;
        final String m = err, cd = code;
        Ui.MAIN.post(() -> {
            try {
                if (m == null) cb.ok(d == JSONObject.NULL ? null : d);
                else cb.fail(m, cd);
            } catch (Throwable t) {
                Ui.emit("log:community cb " + path + ": " + Ui.describe(t));
            }
        });
    }

    static String read(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        try {
            while ((n = in.read(buf)) > 0) {
                bo.write(buf, 0, n);
                if (bo.size() > 4 * 1024 * 1024) break;
            }
        } finally {
            in.close();
        }
        return bo.toString("UTF-8");
    }

    static JSONObject obj(Object... kv) {
        JSONObject o = new JSONObject();
        try {
            for (int i = 0; i + 1 < kv.length; i += 2) o.put(String.valueOf(kv[i]), kv[i + 1]);
        } catch (Exception ignored) {
        }
        return o;
    }

    static JSONArray arr(Object o) {
        return o instanceof JSONArray ? (JSONArray) o : new JSONArray();
    }
}
