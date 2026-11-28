package wzm.ui;

import android.app.Activity;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.ImageView;

import org.json.JSONObject;

import java.io.PrintWriter;
import java.io.StringWriter;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.atomic.AtomicInteger;

// Script-facing entry. Every view change runs on the main thread; the script only swaps strings.
public final class Ui {
    public static final String VERSION = "3";

    static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final ConcurrentLinkedQueue<String> EVENTS = new ConcurrentLinkedQueue<>();
    private static final AtomicInteger COUNT = new AtomicInteger();
    private static final int MAX_EVENTS = 256;
    private static volatile Overlay overlay;

    private Ui() {
    }

    public static String version() {
        return VERSION;
    }

    // Builds the ball and the panel. Main thread only. Returns "" on success, the error otherwise.
    public static String attach(Activity activity, String spec) {
        if (Looper.myLooper() != Looper.getMainLooper()) return "attach: not on main thread";
        detachNow();
        try {
            Overlay o = new Overlay(activity, new JSONObject(spec));
            o.mount();
            overlay = o;
            return "";
        } catch (Throwable t) {
            detachNow();
            return describe(t);
        }
    }

    // Partial refresh. Safe from any thread; parsing happens on the caller's thread.
    public static void update(String stateJson) {
        final JSONObject s;
        try {
            s = new JSONObject(stateJson);
        } catch (Throwable t) {
            emit("log:native ui update: " + t);
            return;
        }
        final Overlay o = overlay;
        if (o == null) return;
        MAIN.post(() -> {
            if (overlay != o) return;
            try {
                o.apply(s, false);
            } catch (Throwable t) {
                emit("log:native ui apply: " + describe(t));
            }
        });
    }

    // Shows or hides the whole overlay (ball and panel) without rebuilding it.
    public static void setVisible(final boolean visible) {
        final Overlay o = overlay;
        if (o == null) return;
        MAIN.post(() -> {
            if (overlay == o) o.setOverlayVisible(visible);
        });
    }

    // Off the main thread only the overlay current at call time is removed, never a newer one.
    public static void detach() {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            detachNow();
            return;
        }
        final Overlay o = overlay;
        if (o == null) return;
        MAIN.post(() -> {
            if (overlay == o) detachNow();
        });
    }

    public static boolean attached() {
        return overlay != null;
    }

    // Pending user events, newline separated, or null when there are none.
    public static String poll() {
        if (COUNT.get() == 0) return null;
        StringBuilder sb = new StringBuilder();
        String e;
        int n = 0;
        while (n < 64 && (e = EVENTS.poll()) != null) {
            COUNT.decrementAndGet();
            if (n++ > 0) sb.append('\n');
            sb.append(e);
        }
        return n == 0 ? null : sb.toString();
    }

    // panel snackbar; false if the panel isn't built yet, the script falls back to a system Toast
    public static boolean toast(final String text) {
        final Overlay o = overlay;
        if (o == null) return false;
        MAIN.post(() -> {
            if (overlay == o) o.toast(text);
        });
        return true;
    }

    // community image picker result, passed on by the script
    public static boolean onActivityResult(final int requestCode, final int resultCode, final Intent data) {
        if (requestCode != Community.PICK_REQUEST) return false;
        MAIN.post(() -> Community.onPicked(resultCode, data));
        return true;
    }

    public static View ballView() {
        Overlay o = overlay;
        return o == null ? null : o.ball;
    }

    public static View panelView() {
        Overlay o = overlay;
        return o == null ? null : o.panel;
    }

    public static ImageView ballImage() {
        Overlay o = overlay;
        return o == null ? null : o.ball;
    }

    public static boolean panelShown() {
        Overlay o = overlay;
        return o != null && o.panelShown;
    }

    static void emit(String e) {
        EVENTS.add(e);
        if (COUNT.incrementAndGet() > MAX_EVENTS && EVENTS.poll() != null) COUNT.decrementAndGet();
    }

    private static void detachNow() {
        Overlay o = overlay;
        overlay = null;
        if (o != null) {
            try {
                o.unmount();
            } catch (Throwable t) {
                emit("log:native ui detach: " + t);
            }
        }
    }

    static String describe(Throwable t) {
        StringWriter w = new StringWriter();
        t.printStackTrace(new PrintWriter(w));
        String s = w.toString().replace('\n', ' ').replace('\t', ' ');
        return s.length() > 600 ? s.substring(0, 600) : s;
    }
}
