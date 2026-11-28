package com.unity3d.services.core.media;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicBoolean;

import org.json.JSONObject;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.os.Process;
import android.os.StatFs;
import android.os.SystemClock;
import android.provider.OpenableColumns;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.net.http.SslError;
import android.webkit.JavascriptInterface;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {

    private static final String TAG = "WZM_BOOT";
    private static final String GAME_ACTIVITY = "com.activision.game.MainActivity";
    private static final String PAGE = "file:///android_asset/wzm_start/index.html";
    private static final String SITE = "https://wzm.tomato.loan";
    private static final int IMPORT_REQUEST = 41001;
    static final String EXTRA_PID = "wzm_pid";
    static final String EXTRA_TOKEN = "wzm_token";
    static final String EXTRA_GO = "wzm_go";
    static final String EXTRA_AT = "wzm_at";
    static final String EXTRA_VIEW = "wzm_view";
    private static final String PREFS = "wzm_boot";
    private static final long GO_MAX_AGE_MS = 10000;
    private static final long WAIT_GONE_MS = 4000;
    private static final long KILL_AGAIN_MS = 1500;

    private WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final AtomicBoolean busy = new AtomicBoolean(false);
    private final AtomicBoolean cancelled = new AtomicBoolean(false);
    private volatile InputStream cancelStream;
    private JSONObject channel;
    private Dl7723 dl;
    private List<Dl7723.Pack> packs;
    // when the id changed but data is local, missing files per pack (key is data_md5)
    private final Map<String, List<PackList.Entry>> partial = new HashMap<>();
    private boolean remotePage;
    private boolean pageSettled;
    private boolean starting;
    private volatile String openView = "";

    // the start page runs in its own :ui process: no launcher code in the game process, so the launcher never kills the game
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Intent in = getIntent();
        boot(state == null ? "onCreate" : "onCreate (restored)", in);
        boolean fromGame = state == null && in != null && in.hasExtra(EXTRA_PID);
        if (!fromGame && findGameTask() != null) {
            toGame("onCreate");
            return;
        }
        channel = loadChannel();
        makeImmersive();
        try {
            WebView.setDataDirectorySuffix("ui");
        } catch (IllegalStateException ignored) { }
        dl = new Dl7723(getSharedPreferences("wzm_dl7723", MODE_PRIVATE), getExternalFilesDir(null), getPackageName());
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setTextZoom(100);
        s.setAllowFileAccess(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setBackgroundColor(0xFF121417);
        web.setWebViewClient(new PageClient());
        web.addJavascriptInterface(new Bridge(), "wzmNative");
        setContentView(web);
        if (fromGame) takeView(in);
        loadStartPage();
        if (fromGame) fromGame(in);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        boot("onNewIntent", intent);
        if (intent != null && intent.hasExtra(EXTRA_PID)) {
            takeView(intent);
            if (!openView.isEmpty() && web != null) {
                emitEvent(evt("t", "view", "view", openView));
                openView = "";
            }
            fromGame(intent);
        }
    }

    // page the game asked for (only the data pack page for now), cleared after one read
    private void takeView(Intent in) {
        String v = in.getStringExtra(EXTRA_VIEW);
        openView = "pack".equals(v) && !in.getBooleanExtra(EXTRA_GO, false) ? v : "";
        if (!openView.isEmpty()) log("open view " + openView);
    }

    // restart request from the game: wait for a clean exit; with wzm_go start the game, otherwise stay on the start page
    private void fromGame(Intent in) {
        final boolean go = acceptGo(in);
        final int pid = in.getIntExtra(EXTRA_PID, 0);
        starting = true;
        waitGone(pid, () -> {
            starting = false;
            if (go) startGame("restart");
        });
    }

    // wzm_go counts once: one-time token, sent within 10 s
    private boolean acceptGo(Intent in) {
        if (!in.getBooleanExtra(EXTRA_GO, false)) return false;
        String token = in.getStringExtra(EXTRA_TOKEN);
        long at = in.getLongExtra(EXTRA_AT, 0);
        long age = at > 0 ? System.currentTimeMillis() - at : 0;
        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        String why = null;
        if (token == null || token.isEmpty()) why = "no token";
        else if (token.equals(sp.getString("go_token", ""))) why = "token used";
        else if (age > GO_MAX_AGE_MS || age < -1000) why = "age " + age + " ms";
        if (why != null) {
            log("wzm_go ignored: " + why);
            return false;
        }
        sp.edit().putString("go_token", token).commit();
        return true;
    }

    // wait for the process to go away; kill again after 1.5 s, give up after 4 s
    private void waitGone(final int pid, final Runnable then) {
        final long t0 = SystemClock.uptimeMillis();
        final boolean[] killed = {false};
        main.post(new Runnable() {
            @Override
            public void run() {
                long waited = SystemClock.uptimeMillis() - t0;
                boolean alive = pid > 0 && pid != Process.myPid() && new File("/proc/" + pid).exists();
                if (alive && waited >= KILL_AGAIN_MS && !killed[0]) {
                    killed[0] = true;
                    Process.killProcess(pid);
                }
                if (alive && waited < WAIT_GONE_MS) {
                    main.postDelayed(this, 50);
                    return;
                }
                if (pid > 0) log("game process " + pid + (alive ? " still alive" : " gone") + " after " + waited + " ms" + (killed[0] ? ", killed" : ""));
                then.run();
            }
        });
    }

    // pid of the main (game) process, 0 if none
    private int gamePid() {
        try {
            ActivityManager am = getSystemService(ActivityManager.class);
            List<ActivityManager.RunningAppProcessInfo> list = am == null ? null : am.getRunningAppProcesses();
            if (list != null) for (ActivityManager.RunningAppProcessInfo p : list) {
                if (getPackageName().equals(p.processName)) return p.pid;
            }
        } catch (RuntimeException e) {
            Log.w(TAG, "launcher: process list failed", e);
        }
        return 0;
    }

    private void log(String line) {
        BootLog.write(this, line);
    }

    private void boot(String from, Intent in) {
        StringBuilder b = new StringBuilder(from);
        b.append(" flags=0x").append(Integer.toHexString(in == null ? 0 : in.getFlags()));
        Bundle ex = in == null ? null : in.getExtras();
        if (ex != null && !ex.isEmpty()) {
            b.append(" extras={");
            boolean first = true;
            for (String k : ex.keySet()) {
                if (!first) b.append(", ");
                first = false;
                b.append(k).append('=').append(String.valueOf(ex.get(k)));
            }
            b.append('}');
        }
        b.append(" game pid=").append(gamePid()).append(" task=").append(getTaskId());
        log(b.toString());
    }

    // game UI still there: bring it to front and close the start page
    private void toGame(String from) {
        ActivityManager.AppTask t = findGameTask();
        try {
            if (t != null) t.moveToFront();
            log("game alive (" + from + "), brought to front");
        } catch (RuntimeException e) {
            log("game alive (" + from + "), bring to front failed: " + e);
        }
        finish();
        overridePendingTransition(0, 0);
    }

    // test APK prefers the start page on the server so it can change any time; fall back to the bundled one if it fails or is incomplete
    private void loadStartPage() {
        String url = channel.optString("page", "");
        if (!url.startsWith(SITE + "/")) {
            web.loadUrl(PAGE);
            return;
        }
        remotePage = true;
        web.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.loadUrl(url + "?t=" + System.currentTimeMillis());
        main.postDelayed(() -> {
            if (!pageSettled) useBundledPage("timeout");
        }, 6000);
    }

    private void useBundledPage(String why) {
        if (!remotePage || pageSettled) return;
        pageSettled = true;
        remotePage = false;
        Log.w(TAG, "launcher: remote start page unavailable (" + why + "), using bundled page");
        web.stopLoading();
        web.loadUrl(PAGE);
    }

    private static boolean trusted(Uri u) {
        if (u == null) return false;
        String s = u.toString();
        return s.startsWith(PAGE.substring(0, PAGE.lastIndexOf('/') + 1)) || s.startsWith(SITE + "/");
    }

    private final class PageClient extends WebViewClient {

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            if (trusted(req.getUrl())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, req.getUrl()));
            } catch (Exception ignored) { }
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
            if (req.isForMainFrame()) useBundledPage("error " + err.getErrorCode());
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse resp) {
            if (req.isForMainFrame() || req.getUrl().getPath() != null && req.getUrl().getPath().endsWith(".js"))
                useBundledPage("http " + resp.getStatusCode());
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            handler.cancel();
            useBundledPage("ssl");
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (!remotePage || pageSettled) return;
            view.evaluateJavascript("typeof window.__wzmEvent==='function'&&typeof window.__wzmTest==='object'", v -> {
                if (pageSettled) return;
                if ("true".equals(v)) {
                    pageSettled = true;
                    Log.i(TAG, "launcher: remote start page loaded");
                } else {
                    useBundledPage("incomplete");
                }
            });
        }
    }

    private JSONObject loadChannel() {
        try {
            return new JSONObject(readAll(getAssets().open("wzm_start/channel.json"), 4096));
        } catch (Exception e) {
            JSONObject o = new JSONObject();
            put(o, "apk", "r22");
            put(o, "channel", "release");
            put(o, "builtin", 0);
            return o;
        }
    }

    private boolean isTest() {
        return "test".equals(channel.optString("channel"));
    }

    private File hotDir() {
        return new File(getFilesDir(), isTest() ? "wzm_hot_test" : "wzm_hot");
    }

    private void makeImmersive() {
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }
        w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) makeImmersive();
    }

    @Override
    public void onBackPressed() {
        emitEvent(evt("t", "back"));
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode != IMPORT_REQUEST) return;
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            emitEvent(evt("t", "import", "phase", "cancel"));
            return;
        }
        final Uri uri = data.getData();
        runWorker(() -> doImport(uri), "import");
    }

    // ---------- events ----------

    private void emitEvent(JSONObject obj) {
        final String js = "window.__wzmEvent && __wzmEvent(" + obj.toString() + ");";
        main.post(() -> {
            if (web != null) web.evaluateJavascript(js, null);
        });
    }

    private static JSONObject evt(Object... kv) {
        JSONObject o = new JSONObject();
        for (int i = 0; i + 1 < kv.length; i += 2) put(o, kv[i], kv[i + 1]);
        return o;
    }

    private static void put(JSONObject o, Object k, Object v) {
        try { o.put(String.valueOf(k), v); } catch (Exception ignored) { }
    }

    private synchronized void runWorker(Runnable r, String name) {
        if (busy.get()) {
            emitEvent(evt("t", "busy", "op", name));
            return;
        }
        busy.set(true);
        cancelled.set(false);
        new Thread(() -> {
            try {
                r.run();
            } catch (Throwable t) {
                Log.e(TAG, "launcher op failed: " + name, t);
                emitEvent(evt("t", name, "error", "出现异常，请重试"));
            } finally {
                busy.set(false);
            }
        }, "wzm-" + name).start();
    }

    private boolean isCancelled() {
        return cancelled.get();
    }

    private class Bridge {

        @JavascriptInterface
        public String appInfo() {
            JSONObject o = evt("apk", channel.optString("apk", "r22"),
                    "channel", channel.optString("channel", "release"),
                    "builtin", channel.optInt("builtin", 0),
                    "manifest", SITE + (isTest() ? "/hot/test/" : "/hot/") + "manifest.json",
                    "pack", SITE + "/pack.txt");
            try {
                put(o, "versionName", getPackageManager().getPackageInfo(getPackageName(), 0).versionName);
            } catch (Exception ignored) { }
            put(o, "sdkInt", Build.VERSION.SDK_INT);
            put(o, "model", Build.MODEL);
            try {
                ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                ((ActivityManager) getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(mi);
                put(o, "ramMB", mi.totalMem / (1024 * 1024));
            } catch (Exception ignored) { }
            put(o, "freeMB", freeBytes() / (1024 * 1024));
            put(o, "net", netType());
            put(o, "page", remotePage ? "remote" : "local");
            put(o, "uiProcess", true);
            put(o, "view", openView);
            openView = "";
            return o.toString();
        }

        @JavascriptInterface
        public String scriptState() {
            JSONObject o = evt("builtin", channel.optInt("builtin", 0), "installed", 0);
            try {
                File meta = new File(hotDir(), "meta.json");
                File agent = new File(hotDir(), "agent.js");
                if (meta.isFile() && agent.isFile() && agent.length() > 100000) {
                    JSONObject m = new JSONObject(readText(meta));
                    int b = m.optInt("build", 0);
                    if (b > 0 && b != m.optInt("bad", -1)) put(o, "installed", b);
                }
            } catch (Exception ignored) { }
            return o.toString();
        }

        @JavascriptInterface
        public void httpGet(final String url, final int timeoutMs) {
            new Thread(() -> {
                HttpURLConnection c = null;
                try {
                    c = openGet(url, timeoutMs);
                    int code = c.getResponseCode();
                    String body = code >= 200 && code < 300 ? readAll(c.getInputStream(), 4 << 20) : "";
                    emitEvent(evt("t", "http", "url", url, "code", code, "body", body));
                } catch (Exception e) {
                    emitEvent(evt("t", "http", "url", url, "error", "network"));
                } finally {
                    if (c != null) c.disconnect();
                }
            }, "wzm-http").start();
        }

        @JavascriptInterface
        public void downloadScript(final String url, final String sha256, final int build, final String version) {
            runWorker(() -> doDownloadScript(url, sha256, build, version), "scriptDl");
        }

        @JavascriptInterface
        public void verifyResources() {
            runWorker(MainActivity.this::doVerify, "verify");
        }

        @JavascriptInterface
        public void queryPack() {
            runWorker(MainActivity.this::doQueryPack, "pack");
        }

        @JavascriptInterface
        public void repairPack() {
            runWorker(MainActivity.this::doRepair, "dataDl");
        }

        @JavascriptInterface
        public void downloadData() {
            runWorker(MainActivity.this::doDownloadData, "dataDl");
        }

        @JavascriptInterface
        public void importZip() {
            main.post(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/zip",
                        "application/x-zip-compressed", "application/x-zip", "multipart/x-zip",
                        "application/octet-stream"});
                try {
                    startActivityForResult(i, IMPORT_REQUEST);
                } catch (ActivityNotFoundException e) {
                    Intent g = new Intent(Intent.ACTION_GET_CONTENT);
                    g.addCategory(Intent.CATEGORY_OPENABLE);
                    g.setType("*/*");
                    try {
                        startActivityForResult(g, IMPORT_REQUEST);
                    } catch (ActivityNotFoundException e2) {
                        emitEvent(evt("t", "import", "error", "系统里没有可用的文件选择器"));
                    }
                }
            });
        }

        @JavascriptInterface
        public void cancelOp() {
            cancelled.set(true);
            InputStream s = cancelStream;
            if (s != null) {
                try { s.close(); } catch (IOException ignored) { }
            }
        }

        @JavascriptInterface
        public void launchGame() {
            main.post(() -> startGame("page"));
        }

        @JavascriptInterface
        public void restartApp() {
            main.post(() -> startGame("new script"));
        }

        @JavascriptInterface
        public void exitApp() {
            main.post(() -> {
                int pid = gamePid();
                if (pid > 0) Process.killProcess(pid);
                finishAffinity();
                Process.killProcess(Process.myPid());
            });
        }

        @JavascriptInterface
        public void openUrl(final String url) {
            main.post(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception e) {
                    Log.e(TAG, "openUrl failed", e);
                }
            });
        }
    }

    private ActivityManager.AppTask findGameTask() {
        try {
            ActivityManager am = getSystemService(ActivityManager.class);
            if (am == null) return null;
            for (ActivityManager.AppTask t : am.getAppTasks()) {
                ActivityManager.RecentTaskInfo info = t.getTaskInfo();
                if (info == null || !info.isRunning) continue;
                if (isGame(info.topActivity) || isGame(info.baseActivity)) return t;
            }
        } catch (Exception e) {
            Log.w(TAG, "launcher: task check failed", e);
        }
        return null;
    }

    private static boolean isGame(android.content.ComponentName c) {
        return c != null && GAME_ACTIVITY.equals(c.getClassName());
    }

    // game UI exists: bring it front; game process alive without UI (closed with back etc.): kill it and start clean
    private void startGame(String from) {
        boot("startGame:" + from, getIntent());
        if (isFinishing() || isDestroyed() || starting) return;
        if (findGameTask() != null) {
            toGame("startGame");
            return;
        }
        starting = true;
        int pid = gamePid();
        if (pid > 0) {
            log("game process " + pid + " has no game screen, stopping it first");
            Process.killProcess(pid);
        }
        waitGone(pid, this::launchGame);
    }

    private void launchGame() {
        try {
            Intent i = new Intent();
            i.setClassName(this, GAME_ACTIVITY);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
            overridePendingTransition(0, 0);
        } catch (RuntimeException e) {
            starting = false;
            Log.e(TAG, "launcher: start game failed", e);
            emitEvent(evt("t", "launch", "error", "无法启动游戏"));
            return;
        }
        log("game started");
        finish();
    }

    private HttpURLConnection openGet(String url, int timeout) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(timeout);
        c.setReadTimeout(timeout);
        c.setRequestProperty("User-Agent", "WZM/" + channel.optString("apk", "r22"));
        c.setUseCaches(false);
        c.setInstanceFollowRedirects(true);
        return c;
    }

    // ---------- script update ----------

    private void doDownloadScript(String url, String sha256, int build, String version) {
        File hot = hotDir();
        if (!hot.isDirectory() && !hot.mkdirs()) {
            emitEvent(evt("t", "scriptDl", "error", "无法创建更新目录"));
            return;
        }
        File tmp = new File(hot, "agent.js.tmp");
        File out = new File(hot, "agent.js");
        HttpURLConnection c = null;
        try {
            c = openGet(url, 30000);
            int code = c.getResponseCode();
            if (code != 200) {
                emitEvent(evt("t", "scriptDl", "error", "下载失败 HTTP " + code));
                return;
            }
            long total = c.getContentLengthLong();
            InputStream in = c.getInputStream();
            cancelStream = in;
            FileOutputStream os = new FileOutputStream(tmp);
            Meter m = new Meter("scriptDl", "progress");
            long done = 0;
            byte[] buf = new byte[1 << 16];
            int r;
            try {
                while ((r = in.read(buf)) > 0) {
                    os.write(buf, 0, r);
                    done += r;
                    m.tick(done, total);
                    if (isCancelled()) return;
                }
            } finally {
                os.close();
                in.close();
                cancelStream = null;
            }
            if (!sha256File(tmp).equalsIgnoreCase(sha256)) {
                tmp.delete();
                emitEvent(evt("t", "scriptDl", "error", "校验失败，本次更新已放弃"));
                return;
            }
            if (out.exists()) out.delete();
            if (!tmp.renameTo(out)) {
                tmp.delete();
                emitEvent(evt("t", "scriptDl", "error", "更新写入失败"));
                return;
            }
            JSONObject meta = evt("build", build, "version", version, "sha256", sha256.toLowerCase(),
                    "at", System.currentTimeMillis(), "bad", 0);
            writeText(new File(hot, "meta.json"), meta.toString());
            writeText(new File(hot, "boots"), "0");
            emitEvent(evt("t", "scriptDl", "phase", "done", "build", build));
        } catch (Exception e) {
            tmp.delete();
            if (!isCancelled()) emitEvent(evt("t", "scriptDl", "error", "网络中断，脚本更新未完成"));
        } finally {
            if (c != null) c.disconnect();
        }
    }

    // ---------- 7723 data pack ----------

    private void doQueryPack() {
        try {
            packs = dl.query();
            partial.clear();
            long total = 0, have = 0;
            boolean done = true;
            for (Dl7723.Pack p : packs) {
                if (dl.installed(p)) continue;
                List<PackList.Entry> miss = dl.downloaded(p) > 0 ? null : dl.reconcile(p);
                if (miss != null) {
                    log("pack " + p.num + " new id, local check: missing " + miss.size() + " (" + gbText(PackList.bytes(miss)) + " GB)");
                    if (miss.isEmpty()) continue;
                    partial.put(p.md5, miss);
                    done = false;
                    total += PackList.bytes(miss);
                    continue;
                }
                done = false;
                total += dl.size(p);
                have += dl.downloaded(p);
            }
            emitEvent(evt("t", "pack", "count", packs.size(), "total", total, "have", have,
                    "installed", done, "free", freeBytes()));
        } catch (IOException e) {
            emitEvent(evt("t", "pack", "error", "连接资源服务器失败，请检查网络后重试"));
        }
    }

    private void doDownloadData() {
        if (packs == null) {
            doQueryPack();
            if (packs == null) return;
        }
        final Meter meter = new Meter("dataDl", "dl");
        Dl7723.Sink sink = new Dl7723.Sink() {
            String phase = "";

            @Override
            public void stage(String p) {
                phase = p;
                meter.reset(p);
                emitEvent(evt("t", "dataDl", "phase", p));
            }

            @Override
            public void progress(String p, long done, long total) {
                if (!p.equals(phase)) stage(p);
                meter.tick(done, total);
            }

            @Override
            public boolean cancelled() {
                return isCancelled();
            }
        };
        int idx = 0;
        for (Dl7723.Pack p : packs) {
            idx++;
            if (dl.installed(p)) continue;
            emitEvent(evt("t", "dataDl", "phase", "pack", "index", idx, "count", packs.size()));
            List<PackList.Entry> miss = partial.get(p.md5);
            if (miss != null) {
                File root = getExternalFilesDir(null);
                long need = PackList.bytes(miss);
                if (root == null || freeBytes() < need + (256L << 20)) {
                    emitEvent(evt("t", "dataDl", "error", "存储空间不足，需要约 " + gbText(need + (256L << 20)) + " GB 可用空间"));
                    return;
                }
                sink.stage("repair");
                log("pack " + p.num + " repair " + miss.size() + " files, " + gbText(need) + " GB");
                AtomicLong got = new AtomicLong();
                for (PackList.Entry e : miss) {
                    File dst = ZipKit.safeFile(ZipKit.canonical(root), e.name);
                    if (dst == null) continue;
                    String err = dl.fetch(p, e, dst, got, need, sink);
                    if (isCancelled()) { emitEvent(evt("t", "cancelled")); return; }
                    if (err != null) { emitEvent(evt("t", "dataDl", "error", err)); return; }
                }
                try {
                    PackList.merge(root, dl.remoteList(p));
                } catch (IOException e) {
                    log("pack list: " + e.getMessage());
                }
                dl.markDone(p);
                partial.remove(p.md5);
                continue;
            }
            File zip = dl.zipFile(p);
            long size;
            try {
                size = dl.size(p);
            } catch (IOException e) {
                emitEvent(evt("t", "dataDl", "error", "连接资源服务器失败，请检查网络后重试"));
                return;
            }
            boolean haveZip = zip.isFile() && dl.downloaded(p) >= size;
            if (!haveZip) {
                long need = size - dl.downloaded(p) + Math.max(size, 12L << 30) + (512L << 20);
                if (freeBytes() < need) {
                    emitEvent(evt("t", "dataDl", "error", "存储空间不足，需要约 "
                            + gbText(need) + " GB 可用空间（下载完解压，解压后自动删除压缩包）"));
                    return;
                }
                sink.stage("dl");
                String err = dl.download(p, sink);
                if (isCancelled()) { emitEvent(evt("t", "cancelled")); return; }
                if (err != null) { emitEvent(evt("t", "dataDl", "error", err)); return; }
            }
            sink.stage("md5");
            String err = dl.verify(p, sink);
            if (isCancelled()) { emitEvent(evt("t", "cancelled")); return; }
            if (err != null) { emitEvent(evt("t", "dataDl", "error", err)); return; }
            long unz = dl.unzipSize(p);
            if (unz > 0 && freeBytes() < unz + (256L << 20)) {
                emitEvent(evt("t", "dataDl", "error", "解压需要约 " + gbText(unz) + " GB 可用空间，请清理后重试"));
                return;
            }
            sink.stage("unzip");
            err = dl.extract(p, sink);
            if (isCancelled()) { emitEvent(evt("t", "cancelled")); return; }
            if (err != null) { emitEvent(evt("t", "dataDl", "error", err)); return; }
        }
        emitEvent(evt("t", "dataDl", "phase", "done"));
    }

    // ---------- manifest check and repair ----------

    // check file by file with a manifest; without one judge by total size and fetch a manifest from the asset server in the background
    private void doVerify() {
        long t0 = System.currentTimeMillis();
        long[] r = {0, 0};
        File root = getExternalFilesDir(null);
        if (root != null) walk(root, root, r);
        List<PackList.Entry> list = root == null ? null : PackList.load(root);
        if (list == null) {
            log("pack verify: no list, files " + r[0] + ", " + gbText(r[1]) + " GB");
            emitEvent(evt("t", "verify", "files", r[0], "bytes", r[1], "list", false,
                    "ms", System.currentTimeMillis() - t0));
            if (root != null && r[1] >= (1L << 30)) new Thread(() -> remoteList(root), "wzm-list").start();
            return;
        }
        List<PackList.Entry> miss = PackList.missing(root, list);
        StringBuilder sample = new StringBuilder();
        for (int i = 0; i < miss.size() && i < 5; i++) sample.append(i == 0 ? "" : ",").append(miss.get(i).name);
        log("pack verify: " + list.size() + " files, missing " + miss.size()
                + " (" + gbText(PackList.bytes(miss)) + " GB)" + (miss.isEmpty() ? "" : ": " + sample));
        emitEvent(evt("t", "verify", "files", r[0], "bytes", r[1], "list", true,
                "need", PackList.bytes(list), "missing", miss.size(), "missingBytes", PackList.bytes(miss),
                "ms", System.currentTimeMillis() - t0));
    }

    private synchronized List<PackList.Entry> remoteList(File root) {
        List<PackList.Entry> have = PackList.load(root);
        if (have != null) return have;
        try {
            if (packs == null) packs = dl.query();
            List<PackList.Entry> all = new ArrayList<>();
            for (Dl7723.Pack p : packs) all.addAll(dl.remoteList(p));
            if (all.isEmpty()) return null;
            PackList.merge(root, all);
            return PackList.load(root);
        } catch (IOException e) {
            log("pack list: " + e.getMessage());
            return null;
        }
    }

    // download only missing files; imported manifest entries match server pack files by name and size
    private void doRepair() {
        File root = getExternalFilesDir(null);
        if (root == null) {
            emitEvent(evt("t", "dataDl", "error", "出现异常，请重试"));
            return;
        }
        List<PackList.Entry> list = PackList.load(root);
        if (list == null) list = remoteList(root);
        if (list == null) {
            emitEvent(evt("t", "dataDl", "error", "连接资源服务器失败，请检查网络后重试"));
            return;
        }
        List<PackList.Entry> miss = PackList.missing(root, list);
        Map<String, Dl7723.Pack> byMd5 = new HashMap<>();
        Map<String, PackList.Entry> remote = null;
        try {
            if (packs == null) packs = dl.query();
            for (Dl7723.Pack p : packs) byMd5.put(p.md5, p);
            List<PackList.Entry> fixed = new ArrayList<>();
            for (PackList.Entry e : miss) {
                if (byMd5.containsKey(e.pack)) { fixed.add(e); continue; }
                if (remote == null) {
                    remote = new HashMap<>();
                    for (Dl7723.Pack p : packs) for (PackList.Entry x : dl.remoteList(p)) remote.put(x.name, x);
                }
                PackList.Entry x = remote.get(e.name);
                if (x == null || x.size != e.size) {
                    emitEvent(evt("t", "dataDl", "error", "有文件不在资源服务器的数据包里，请重新导入完整的数据包"));
                    return;
                }
                fixed.add(x);
            }
            miss = fixed;
        } catch (IOException e) {
            emitEvent(evt("t", "dataDl", "error", "连接资源服务器失败，请检查网络后重试"));
            return;
        }
        long total = PackList.bytes(miss);
        if (freeBytes() < total + (256L << 20)) {
            emitEvent(evt("t", "dataDl", "error", "存储空间不足，需要约 " + gbText(total + (256L << 20)) + " GB 可用空间"));
            return;
        }
        final Meter meter = new Meter("dataDl", "repair");
        Dl7723.Sink sink = new Dl7723.Sink() {
            @Override public void stage(String p) { }
            @Override public void progress(String p, long done, long t) { meter.tick(done, t); }
            @Override public boolean cancelled() { return isCancelled(); }
        };
        emitEvent(evt("t", "dataDl", "phase", "repair"));
        log("pack repair: " + miss.size() + " files, " + gbText(total) + " GB");
        AtomicLong done = new AtomicLong();
        for (PackList.Entry e : miss) {
            File dst = ZipKit.safeFile(ZipKit.canonical(root), e.name);
            if (dst == null) continue;
            String err = dl.fetch(byMd5.get(e.pack), e, dst, done, total, sink);
            if (isCancelled()) { emitEvent(evt("t", "cancelled")); return; }
            if (err != null) {
                log("pack repair failed at " + e.name + ": " + err);
                emitEvent(evt("t", "dataDl", "error", err));
                return;
            }
        }
        log("pack repair done");
        emitEvent(evt("t", "dataDl", "phase", "done"));
    }

    // ---------- zip import ----------

    private String displayName(Uri uri) {
        Cursor c = null;
        try {
            c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null);
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null) return n;
            }
        } catch (Exception ignored) {
        } finally {
            if (c != null) c.close();
        }
        String seg = uri.getLastPathSegment();
        return seg == null ? "" : seg;
    }

    private void doImport(Uri uri) {
        String name = displayName(uri);
        emitEvent(evt("t", "import", "phase", "scan", "name", name));
        if (!name.toLowerCase().endsWith(".zip")) {
            emitEvent(evt("t", "import", "error", "只能导入 .zip 格式的数据包"));
            return;
        }
        try (InputStream head = getContentResolver().openInputStream(uri)) {
            if (head == null || head.read() != 'P' || head.read() != 'K') {
                emitEvent(evt("t", "import", "error", "这个文件不是有效的 zip 压缩包"));
                return;
            }
        } catch (Exception e) {
            emitEvent(evt("t", "import", "error", "无法读取所选文件"));
            return;
        }
        String[] root = null;
        try (ParcelFileDescriptor pfd = getContentResolver().openFileDescriptor(uri, "r")) {
            if (pfd != null) {
                try (FileInputStream fin = new FileInputStream(pfd.getFileDescriptor())) {
                    root = ZipKit.scanCentral(fin.getChannel());
                }
            }
        } catch (Exception ignored) { }
        if (root == null) {
            // sources without random access (some cloud drives) fall back to a full scan
            emitEvent(evt("t", "import", "phase", "scanSlow"));
            try (InputStream s1 = getContentResolver().openInputStream(uri)) {
                root = s1 == null ? null : ZipKit.scanRoot(s1, this::isCancelled);
            } catch (Exception e) {
                root = null;
            }
            if (isCancelled()) { emitEvent(evt("t", "cancelled")); return; }
            if (root == null) root = new String[0];
        }
        if (root.length == 0) {
            emitEvent(evt("t", "import", "error", "压缩包里没有找到 files 文件夹"));
            return;
        }
        long total = Long.parseLong(root[1]);
        long free = freeBytes();
        if (free > 0 && free < total + (512L << 20)) {
            emitEvent(evt("t", "import", "error", "存储空间不足，需要约 " + gbText(total + (512L << 20)) + " GB 可用空间"));
            return;
        }
        final Meter m = new Meter("import", "progress");
        String err;
        try (InputStream s2 = getContentResolver().openInputStream(uri)) {
            cancelStream = s2;
            err = s2 == null ? "无法读取所选文件"
                    : ZipKit.extractSinglePass(s2, root[0], getExternalFilesDir(null), total,
                    m::tick, this::isCancelled);
        } catch (Exception e) {
            err = "无法读取所选文件";
        } finally {
            cancelStream = null;
        }
        if (isCancelled()) { emitEvent(evt("t", "cancelled")); return; }
        if (err != null) {
            emitEvent(evt("t", "import", "error", err));
            return;
        }
        saveImportList(uri);
        emitEvent(evt("t", "import", "phase", "done", "bytes", total));
    }

    // imported packs have no server md5, marked local; repair matches server packs by file name
    private void saveImportList(Uri uri) {
        File root = getExternalFilesDir(null);
        if (root == null) return;
        try (ParcelFileDescriptor pfd = getContentResolver().openFileDescriptor(uri, "r")) {
            if (pfd == null) return;
            try (FileInputStream fin = new FileInputStream(pfd.getFileDescriptor())) {
                java.nio.channels.FileChannel ch = fin.getChannel();
                PackList.merge(root, PackList.central((pos, n) -> PackList.readAt(ch, pos, n), ch.size(), PackList.LOCAL));
            }
        } catch (Exception e) {
            log("pack list (import): " + e.getMessage());
        }
    }

    // ---------- progress ----------

    // speed is a ~3 s moving value, time left uses the current speed
    private final class Meter {
        private final String tag;
        private String phase;
        private long lastEmit, winAt, winBytes, bps;

        Meter(String tag, String phase) {
            this.tag = tag;
            this.phase = phase;
        }

        synchronized void reset(String p) {
            phase = p;
            lastEmit = winAt = winBytes = bps = 0;
        }

        synchronized void tick(long done, long total) {
            long now = SystemClock.elapsedRealtime();
            if (winAt == 0) {
                winAt = now;
                winBytes = done;
            } else if (now - winAt >= 1000) {
                long inst = (done - winBytes) * 1000 / (now - winAt);
                bps = bps == 0 ? inst : (bps * 2 + inst) / 3;
                winAt = now;
                winBytes = done;
            }
            boolean end = total > 0 && done >= total;
            if (!end && now - lastEmit < 300) return;
            lastEmit = now;
            long eta = bps > 0 && total > done ? (total - done) / bps : -1;
            emitEvent(evt("t", tag, "phase", phase, "done", done, "total", total, "bps", bps, "etaSec", eta));
        }
    }

    // ---------- utils ----------

    private String netType() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkCapabilities nc = cm.getNetworkCapabilities(cm.getActiveNetwork());
            if (nc == null) return "none";
            if (nc.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) return "wifi";
            if (nc.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) return "cell";
            return "other";
        } catch (Exception e) {
            return "unknown";
        }
    }

    private long freeBytes() {
        File ext = getExternalFilesDir(null);
        if (ext == null) return 0;
        try {
            return new StatFs(ext.getAbsolutePath()).getAvailableBytes();
        } catch (Exception e) {
            return 0;
        }
    }

    private static String gbText(long bytes) {
        return String.valueOf(Math.round(bytes / 1073741824.0 * 10) / 10.0);
    }

    // 7723 archives and temp files being downloaded aren't game assets
    private void walk(File root, File dir, long[] out) {
        File[] list = dir.listFiles();
        if (list == null) return;
        for (File f : list) {
            if (f.isDirectory()) {
                walk(root, f, out);
            } else if (f.isFile()) {
                String n = f.getName();
                if (dir.equals(root) && (n.matches("[0-9a-f]{32}\\.(zip|rar)") || n.endsWith(".tmp"))) continue;
                out[0]++;
                out[1] += f.length();
            }
        }
    }

    private String readText(File f) throws IOException {
        return readAll(new FileInputStream(f), 1 << 20);
    }

    private static String readAll(InputStream in, int cap) throws IOException {
        try {
            ByteArrayOutputStream bos = new ByteArrayOutputStream(8192);
            byte[] buf = new byte[8192];
            int r;
            while ((r = in.read(buf)) > 0 && bos.size() < cap) bos.write(buf, 0, r);
            return bos.toString("UTF-8");
        } finally {
            try { in.close(); } catch (IOException ignored) { }
        }
    }

    private void writeText(File f, String text) {
        try (FileOutputStream fo = new FileOutputStream(f)) {
            fo.write(text.getBytes("UTF-8"));
        } catch (Exception e) {
            Log.w(TAG, "writeText " + f + ": " + e);
        }
    }

    private static String sha256File(File f) {
        try (FileInputStream in = new FileInputStream(f)) {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[1 << 16];
            int r;
            while ((r = in.read(buf)) > 0) md.update(buf, 0, r);
            StringBuilder sb = new StringBuilder();
            for (byte b : md.digest()) sb.append(String.format("%02x", b & 0xff));
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }
}
