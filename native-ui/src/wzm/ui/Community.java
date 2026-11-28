package wzm.ui;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsAnimation;
import android.view.animation.Interpolator;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static wzm.ui.Kit.MATCH;
import static wzm.ui.Kit.WRAP;

// Community: native pages on the right side of the panel. The left rail becomes community tabs, each tab has its own page stack
final class Community {
    static final int PICK_REQUEST = 0x5A7C;

    interface Picked {
        void got(List<Uri> uris);
    }

    // image picker callback is static, so it survives a panel rebuild while picking
    private static Picked pendingPick;
    private static long pickAt;

    final Overlay owner;
    final Activity act;
    final Kit k;
    final W w;
    final JSONObject spec;
    final Cards cards;

    FrameLayout host;
    private LinearLayout col;
    private LinearLayout bar;
    private FrameLayout body;
    private String section = "";
    private final Map<String, ArrayList<Screens.Screen>> stacks = new HashMap<>();
    private boolean active;
    private int prevSoftMode;
    private boolean prevAltIm;
    private final List<View> layers = new ArrayList<>();
    private String logWait;
    private Net.Done logCb;

    Community(Overlay owner, Kit k, JSONObject spec) {
        this.owner = owner;
        this.act = owner.act;
        this.k = k;
        this.w = new W(act, k);
        this.spec = spec == null ? new JSONObject() : spec;
        Net.init(act, this.spec.optString("lang", "zh"));
        Pics.init(act);
        this.cards = new Cards(this);
    }

    boolean isOpen() {
        return active;
    }

    String section() {
        return section;
    }

    View build() {
        host = new FrameLayout(act);
        host.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
        col = k.vbox();
        col.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
        bar = k.hbox();
        bar.setPadding(k.dp(8), 0, k.dp(8), 0);
        col.addView(bar, k.lp(MATCH, k.dp(46)));
        col.addView(k.hair(), k.lp(MATCH, 1));
        body = new FrameLayout(act);
        body.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
        col.addView(body, k.lp(MATCH, 0, 1f));
        host.addView(col, new FrameLayout.LayoutParams(MATCH, MATCH));
        host.setVisibility(View.GONE);
        watchIme();
        return host;
    }

    // ---------- enter / leave ----------

    void enter(String sec) {
        if (!active) {
            active = true;
            WindowManager.LayoutParams wl = act.getWindow().getAttributes();
            prevSoftMode = wl.softInputMode;
            prevAltIm = (wl.flags & WindowManager.LayoutParams.FLAG_ALT_FOCUSABLE_IM) != 0;
            if (prevAltIm) act.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_ALT_FOCUSABLE_IM);
            act.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING | WindowManager.LayoutParams.SOFT_INPUT_STATE_HIDDEN);
            Ui.emit("community:open");
            refreshMe();
        }
        show(sec == null ? (section.isEmpty() ? "feed" : section) : sec, false);
    }

    void exit() {
        if (!active) return;
        hideKeyboard();
        closeLayers();
        active = false;
        try {
            act.getWindow().setSoftInputMode(prevSoftMode);
            if (prevAltIm) act.getWindow().addFlags(WindowManager.LayoutParams.FLAG_ALT_FOCUSABLE_IM);
        } catch (Throwable ignored) {
        }
        Screens.Screen top = top();
        if (top != null) top.hidden();
        Ui.emit("community:close");
    }

    void dispose() {
        if (active) exit();
        stacks.clear();
    }

    // switch tab: an existing stack shows as is (scroll position and loaded content kept)
    void show(String sec, boolean reset) {
        Screens.Screen old = top();
        ArrayList<Screens.Screen> st = stacks.get(sec);
        if (st == null || reset || st.isEmpty()) {
            st = new ArrayList<>();
            st.add(Screens.base(this, sec));
            stacks.put(sec, st);
        }
        boolean same = sec.equals(section);
        section = sec;
        Screens.Screen now = st.get(st.size() - 1);
        if (same && old == now) {
            now.reselect();
            return;
        }
        if (old != null) old.hidden();
        swap(now.view(), 0);
        paintBar(now, st.size() > 1);
        now.shown();
        owner.markCommunityNav(sec);
    }

    void push(Screens.Screen s) {
        ArrayList<Screens.Screen> st = stacks.get(section);
        if (st == null) return;
        Screens.Screen old = top();
        if (old != null) old.hidden();
        st.add(s);
        hideKeyboard();
        swap(s.view(), 1);
        paintBar(s, true);
        s.shown();
    }

    boolean pop() {
        ArrayList<Screens.Screen> st = stacks.get(section);
        if (st == null || st.size() < 2) return false;
        Screens.Screen gone = st.remove(st.size() - 1);
        gone.hidden();
        gone.destroyed();
        hideKeyboard();
        Screens.Screen now = st.get(st.size() - 1);
        swap(now.view(), -1);
        paintBar(now, st.size() > 1);
        now.shown();
        return true;
    }

    // back to the first page of the current tab (e.g. Square after posting)
    void popToRoot() {
        while (pop()) {
            // pop one by one
        }
    }

    Screens.Screen top() {
        ArrayList<Screens.Screen> st = stacks.get(section);
        return st == null || st.isEmpty() ? null : st.get(st.size() - 1);
    }

    Screens.Screen base(String sec) {
        ArrayList<Screens.Screen> st = stacks.get(sec);
        return st == null || st.isEmpty() ? null : st.get(0);
    }

    // page transitions: forward slides in from the right, back from the left, tab switch fades (MD3 shared axis / fade through)
    private void swap(View v, int dir) {
        for (int i = body.getChildCount() - 1; i >= 0; i--) {
            View c = body.getChildAt(i);
            if (c == v) continue;
            c.animate().cancel();
            body.removeViewAt(i);
        }
        W.detach(v);
        body.addView(v, new FrameLayout.LayoutParams(MATCH, MATCH));
        v.animate().cancel();
        if (!Kit.motion()) {
            v.setAlpha(1f);
            v.setTranslationX(0);
            return;
        }
        v.setAlpha(0f);
        v.setTranslationX(dir == 0 ? 0 : k.dp(dir > 0 ? 24 : -24));
        v.setScaleX(dir == 0 ? 0.98f : 1f);
        v.setScaleY(dir == 0 ? 0.98f : 1f);
        v.animate().alpha(1f).translationX(0).scaleX(1f).scaleY(1f).setDuration(dir == 0 ? 220 : 260).setInterpolator(Kit.ENTER).withLayer().start();
    }

    void paintBar(Screens.Screen s, boolean back) {
        if (s != top()) return;
        bar.removeAllViews();
        if (back) bar.addView(w.iconBtn("back", Kit.TEXT, v -> pop()), k.lp(k.dp(40), k.dp(40), 0, 0, 2, 0));
        else bar.addView(new View(act), k.lp(k.dp(8), 1));
        TextView t = k.line(s.title(), 15, Kit.TEXT, true);
        bar.addView(t, k.lp(0, WRAP, 1f));
        for (View a : s.actions()) {
            W.detach(a);
            bar.addView(a, k.lp(WRAP, k.dp(a instanceof TextView ? 32 : 40), 6, 0, 0, 0));
        }
    }

    // ---------- account ----------

    void refreshMe() {
        if (!Net.signedIn()) {
            Me.clear();
            owner.setMailCount(0);
            return;
        }
        Net.get("/me", new Net.Done() {
            @Override
            public void ok(Object d) {
                Me.set((JSONObject) d);
                owner.setMailCount(Me.unread);
            }
        });
    }

    // check for new mail once a minute while the panel is open
    void tick() {
        if (!Net.signedIn() || System.currentTimeMillis() - Me.checkedAt < 60000) return;
        Me.checkedAt = System.currentTimeMillis();
        Net.get("/me/unread", new Net.Done() {
            @Override
            public void ok(Object d) {
                if (d instanceof JSONObject) {
                    Me.unread = ((JSONObject) d).optInt("letters");
                    owner.setMailCount(Me.unread);
                }
            }
        });
    }

    boolean needLogin() {
        if (Net.signedIn()) return true;
        owner.toast(Str.t("登录后才能操作", "Sign in first"));
        show("me", false);
        return false;
    }

    // rebuild every tab after login state changes
    void signedChanged() {
        stacks.clear();
        String s = section;
        section = "";
        show(s.isEmpty() ? "me" : s, true);
        owner.setMailCount(Me.unread);
    }

    JSONObject deviceSigned() {
        try {
            return new JSONObject(spec.optString("device", ""));
        } catch (Exception e) {
            return null;
        }
    }

    JSONObject devInfo() {
        JSONObject d = spec.optJSONObject("dev");
        return d == null ? new JSONObject() : d;
    }

    String scriptBuild() {
        return spec.optString("build", "");
    }

    // ---------- log (attached to feedback) ----------

    void requestLog(Net.Done cb) {
        logCb = cb;
        logWait = "wait";
        Ui.emit("community:log");
        owner.panel.postDelayed(() -> {
            if ("wait".equals(logWait) && logCb == cb) {
                logWait = null;
                logCb = null;
                cb.fail(Str.t("日志打包超时，可以不带日志先发", "Log upload timed out"), "timeout");
            }
        }, 45000);
    }

    void onLog(String id, String err) {
        Net.Done cb = logCb;
        logCb = null;
        logWait = null;
        if (cb == null) return;
        if (id != null && !id.isEmpty()) cb.ok(id);
        else cb.fail(err == null || err.isEmpty() ? Str.t("日志上传失败", "Log upload failed") : err, "log");
    }

    // ---------- image picker ----------

    void pick(int max, Picked cb) {
        pendingPick = cb;
        pickAt = System.currentTimeMillis();
        Intent i;
        try {
            i = new Intent(MediaStore.ACTION_PICK_IMAGES);
            i.setType("image/*");
            if (max > 1) i.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, Math.min(max, MediaStore.getPickImagesMaxLimit()));
            if (i.resolveActivity(act.getPackageManager()) == null) throw new IllegalStateException("no photo picker");
        } catch (Throwable t) {
            i = new Intent(Intent.ACTION_GET_CONTENT);
            i.setType("image/*");
            i.addCategory(Intent.CATEGORY_OPENABLE);
            if (max > 1) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        }
        hideKeyboard();
        Ui.emit("log:community pick start max " + max + " via " + i.getAction());
        try {
            act.startActivityForResult(i, PICK_REQUEST);
        } catch (Throwable t) {
            pendingPick = null;
            Ui.emit("log:community pick failed: " + t);
            owner.toast(Str.t("打不开相册", "Could not open the gallery"));
        }
    }

    static void onPicked(int resultCode, Intent data) {
        Picked cb = pendingPick;
        pendingPick = null;
        List<Uri> out = new ArrayList<>();
        if (resultCode == Activity.RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount() && i < 9; i++) out.add(clip.getItemAt(i).getUri());
            } else if (data.getData() != null) {
                out.add(data.getData());
            }
        }
        Ui.emit("log:community pick back result " + resultCode + ", " + out.size() + " image(s), " + (System.currentTimeMillis() - pickAt) + " ms, callback " + (cb != null));
        if (cb != null && !out.isEmpty()) cb.got(out);
    }

    // decode and compress to JPEG, long side max 1600, on a worker thread
    byte[] readImage(Uri u) {
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            try (InputStream in = act.getContentResolver().openInputStream(u)) {
                BitmapFactory.decodeStream(in, null, o);
            }
            int s = 1;
            while (Math.max(o.outWidth, o.outHeight) / (s * 2) >= 1600) s *= 2;
            o.inJustDecodeBounds = false;
            o.inSampleSize = s;
            Bitmap b;
            try (InputStream in = act.getContentResolver().openInputStream(u)) {
                b = BitmapFactory.decodeStream(in, null, o);
            }
            if (b == null) return null;
            int max = Math.max(b.getWidth(), b.getHeight());
            if (max > 1600) {
                float f = 1600f / max;
                Bitmap sc = Bitmap.createScaledBitmap(b, Math.round(b.getWidth() * f), Math.round(b.getHeight() * f), true);
                if (sc != b) b.recycle();
                b = sc;
            }
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            b.compress(Bitmap.CompressFormat.JPEG, 86, bo);
            b.recycle();
            return bo.toByteArray();
        } catch (Throwable t) {
            Ui.emit("log:community read image: " + t);
            return null;
        }
    }

    // ---------- keyboard ----------

    // lift the panel only by what the keyboard really covers at the bottom; floating keyboards leave it alone
    void watchInput(final EditText e) {
        e.setOnFocusChangeListener((v, has) -> {
            if (has) {
                focused = v;
                showKeyboard(v);
                refit(220, Kit.STD);
            } else if (focused == v) {
                focused = null;
            }
        });
        e.setOnTouchListener((v, ev) -> {
            if (ev.getActionMasked() == MotionEvent.ACTION_UP && v.hasFocus()) {
                focused = v;
                showKeyboard(v);
            }
            return false;
        });
    }

    private View focused;
    private boolean imeMoving;

    private void watchIme() {
        final View p = owner.panel;
        p.setOnApplyWindowInsetsListener((v, in) -> {
            if (active && !imeMoving) refit(200, Kit.STD);
            return v.onApplyWindowInsets(in);
        });
        p.setWindowInsetsAnimationCallback(new WindowInsetsAnimation.Callback(WindowInsetsAnimation.Callback.DISPATCH_MODE_CONTINUE_ON_SUBTREE) {
            @Override
            public void onPrepare(WindowInsetsAnimation a) {
                if ((a.getTypeMask() & WindowInsets.Type.ime()) != 0) imeMoving = true;
            }

            @Override
            public WindowInsetsAnimation.Bounds onStart(WindowInsetsAnimation a, WindowInsetsAnimation.Bounds b) {
                if ((a.getTypeMask() & WindowInsets.Type.ime()) != 0 && active) {
                    Interpolator ip = a.getInterpolator();
                    refit(Math.max(120, a.getDurationMillis()), ip == null ? Kit.STD : ip);
                }
                return b;
            }

            @Override
            public WindowInsets onProgress(WindowInsets in, List<WindowInsetsAnimation> running) {
                return in;
            }

            @Override
            public void onEnd(WindowInsetsAnimation a) {
                if ((a.getTypeMask() & WindowInsets.Type.ime()) == 0) return;
                imeMoving = false;
                if (active) refit(120, Kit.STD);
            }
        });
    }

    private void refit(long ms, Interpolator ip) {
        View p = owner.panel;
        WindowInsets in = p == null ? null : p.getRootWindowInsets();
        int ime = in == null ? 0 : in.getInsets(WindowInsets.Type.ime()).bottom;
        View f = focused;
        if (ime <= 0 || f == null || !f.isAttachedToWindow() || !f.isFocused()) {
            owner.liftPanel(0, ms, ip);
            return;
        }
        float shift = p.getTranslationY() - owner.restY();
        int[] at = new int[2];
        f.getLocationInWindow(at);
        float fieldBottom = at[1] - shift + Math.min(f.getHeight(), k.dp(96));
        p.getLocationInWindow(at);
        float panelTop = at[1] - shift;
        float need = fieldBottom - (p.getRootView().getHeight() - ime - k.dp(12));
        float lift = Math.max(0, Math.min(need, panelTop - k.dp(8)));
        owner.liftPanel(lift, ms, ip);
        float rest = need - lift;
        if (rest > 1) {
            for (View v = (View) f.getParent(); v != null && v != host; v = v.getParent() instanceof View ? (View) v.getParent() : null) {
                if (v instanceof ScrollView) {
                    ((ScrollView) v).smoothScrollBy(0, Math.round(rest));
                    break;
                }
            }
        }
    }

    void unlift() {
        focused = null;
        owner.liftPanel(0);
    }

    void showKeyboard(View v) {
        try {
            InputMethodManager imm = (InputMethodManager) act.getSystemService(Activity.INPUT_METHOD_SERVICE);
            if (imm != null) imm.showSoftInput(v, InputMethodManager.SHOW_IMPLICIT);
        } catch (Throwable ignored) {
        }
    }

    void hideKeyboard() {
        try {
            View f = host == null ? null : host.findFocus();
            InputMethodManager imm = (InputMethodManager) act.getSystemService(Activity.INPUT_METHOD_SERVICE);
            if (imm != null && host != null) imm.hideSoftInputFromWindow(host.getWindowToken(), 0);
            if (f != null) f.clearFocus();
        } catch (Throwable ignored) {
        }
        unlift();
    }

    // ---------- overlays: dialog, menu, image viewer (cover the whole panel) ----------

    FrameLayout layer(boolean dim) {
        return layer(dim ? Kit.SCRIM : 0xF20B0C0E);
    }

    FrameLayout layer(int bg) {
        final FrameLayout f = new FrameLayout(act);
        f.setClickable(true);
        f.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
        f.setBackgroundColor(bg);
        f.setFocusable(true);
        f.setFocusableInTouchMode(true);
        f.setOnKeyListener((v, code, ev) -> {
            if (code != KeyEvent.KEYCODE_BACK) return false;
            if (ev.getAction() == KeyEvent.ACTION_UP && f.getTag(R_STICKY) == null) closeLayer(f);
            return true;
        });
        FrameLayout root = owner.layerRoot;
        root.setVisibility(View.VISIBLE);
        root.addView(f, new FrameLayout.LayoutParams(MATCH, MATCH));
        layers.add(f);
        f.requestFocus();
        if (Kit.motion()) {
            f.setAlpha(0f);
            f.animate().alpha(1f).setDuration(200).setInterpolator(Kit.STD).start();
        }
        return f;
    }

    private static final int R_STICKY = 0x7f0a5a01;

    void closeLayer(final View f) {
        if (!layers.remove(f)) return;
        hideKeyboard();
        Runnable gone = () -> {
            W.detach(f);
            if (layers.isEmpty()) owner.layerRoot.setVisibility(View.GONE);
        };
        if (Kit.motion()) {
            View card = f instanceof ViewGroup && ((ViewGroup) f).getChildCount() > 0 ? ((ViewGroup) f).getChildAt(0) : null;
            if (card != null && card.getTag(R_CARD) != null) card.animate().scaleX(0.96f).scaleY(0.96f).setDuration(150).setInterpolator(Kit.EXIT).start();
            f.animate().alpha(0f).setDuration(150).setInterpolator(Kit.EXIT).withEndAction(gone).start();
        } else {
            gone.run();
        }
        if (!layers.isEmpty()) layers.get(layers.size() - 1).requestFocus();
    }

    private static final int R_CARD = 0x7f0a5a02;

    void closeLayers() {
        for (View f : new ArrayList<>(layers)) {
            layers.remove(f);
            f.animate().cancel();
            W.detach(f);
        }
        if (owner.layerRoot != null) owner.layerRoot.setVisibility(View.GONE);
    }

    boolean layerOpen() {
        return !layers.isEmpty();
    }

    // dialog (MD3 basic dialog): title and buttons fixed, only the body scrolls; destructive ones ignore scrim taps
    LinearLayout dialog(String title, String text, View extra, String cancel, String ok, boolean danger, final Runnable onOk) {
        final FrameLayout f = layer(true);
        if (danger) f.setTag(R_STICKY, Boolean.TRUE);
        else f.setOnClickListener(v -> closeLayer(f));
        LinearLayout card = k.vbox();
        card.setClickable(true);
        card.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
        card.setBackground(k.round(Kit.CARD, 20, Kit.LINE_STRONG));
        card.setElevation(k.dp(6));
        card.setPadding(0, k.dp(22), 0, k.dp(14));
        card.setTag(R_CARD, Boolean.TRUE);
        if (title != null && !title.isEmpty()) {
            TextView t = k.text(title, 17, Kit.TEXT, true);
            t.setPadding(k.dp(24), 0, k.dp(24), 0);
            card.addView(t, k.lp(MATCH, WRAP));
        }
        LinearLayout content = k.vbox();
        content.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
        content.setPadding(k.dp(24), 0, k.dp(24), 0);
        if (text != null && !text.isEmpty()) content.addView(k.para(text, 14, Kit.SUB, 4), k.lp(MATCH, WRAP, 0, 10, 0, 0));
        if (extra != null) content.addView(extra, k.lp(MATCH, WRAP, 0, 14, 0, 0));
        ScrollView sc = new ScrollView(act);
        sc.setOverScrollMode(View.OVER_SCROLL_NEVER);
        sc.setVerticalScrollBarEnabled(false);
        sc.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
        sc.addView(content, new FrameLayout.LayoutParams(MATCH, WRAP));
        card.addView(sc, k.lp(MATCH, 0, 1f));
        LinearLayout btns = k.hbox();
        btns.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        btns.setPadding(k.dp(16), 0, k.dp(16), 0);
        if (cancel != null) btns.addView(w.ghost(cancel, Kit.SUB, v -> closeLayer(f)), k.lp(WRAP, k.dp(38)));
        if (ok != null) {
            TextView b = w.btn(ok, !danger, v -> {
                if (onOk != null) onOk.run();
                closeLayer(f);
            });
            if (danger) {
                b.setBackground(k.round(Kit.RED, 19));
                b.setTextColor(0xFFFFFFFF);
            } else {
                b.setBackground(k.round(Kit.ACCENT, 19));
            }
            b.setPadding(k.dp(18), 0, k.dp(18), 0);
            btns.addView(b, k.lp(WRAP, k.dp(38), 8, 0, 0, 0));
        }
        if (btns.getChildCount() > 0) card.addView(btns, k.lp(MATCH, WRAP, 0, 18, 0, 0));
        int pw = owner.panel.getWidth() > 0 ? owner.panel.getWidth() : act.getResources().getDisplayMetrics().widthPixels;
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(Math.min(k.dp(360), pw - k.dp(48)), WRAP, Gravity.CENTER);
        lp.topMargin = lp.bottomMargin = k.dp(24);
        f.addView(card, lp);
        if (Kit.motion()) {
            card.setScaleX(0.92f);
            card.setScaleY(0.92f);
            card.animate().scaleX(1f).scaleY(1f).setDuration(220).setInterpolator(Kit.ENTER).start();
        }
        card.setTag(f);
        return card;
    }

    void confirm(String title, String text, String ok, boolean danger, Runnable onOk) {
        dialog(title, text, null, Str.t("取消", "Cancel"), ok, danger, onOk);
    }

    // action menu: without a title it pops at the touch point (MD3 menu), with a title it lists options in a dialog
    void menu(String title, String[] labels, int[] tones, final Runnable[] acts) {
        if (title != null) {
            LinearLayout list = k.vbox();
            final LinearLayout[] holder = new LinearLayout[1];
            for (int i = 0; i < labels.length; i++) {
                final int idx = i;
                TextView t = k.line(labels[i], 14, tones != null && tones[i] != 0 ? tones[i] : Kit.TEXT, false);
                t.setGravity(Gravity.CENTER_VERTICAL);
                t.setPadding(k.dp(12), 0, k.dp(12), 0);
                k.pressable(t, 10, v -> {
                    closeLayer((View) holder[0].getTag());
                    acts[idx].run();
                });
                list.addView(t, k.lp(MATCH, k.dp(44), -12, 0, -12, 0));
            }
            holder[0] = dialog(title, null, list, Str.t("取消", "Cancel"), null, false, null);
            return;
        }
        final FrameLayout f = layer(0x00000000);
        f.setOnClickListener(v -> closeLayer(f));
        final LinearLayout card = k.vbox();
        card.setClickable(true);
        card.setBackground(k.round(Kit.TRACK, 12, Kit.LINE_STRONG));
        card.setElevation(k.dp(8));
        card.setPadding(0, k.dp(6), 0, k.dp(6));
        card.setTag(R_CARD, Boolean.TRUE);
        for (int i = 0; i < labels.length; i++) {
            final int idx = i;
            TextView t = k.line(labels[i], 14, tones != null && tones[i] != 0 ? tones[i] : Kit.TEXT, false);
            t.setGravity(Gravity.CENTER_VERTICAL);
            t.setPadding(k.dp(16), 0, k.dp(24), 0);
            t.setMinWidth(k.dp(148));
            k.pressable(t, 0, v -> {
                closeLayer(f);
                acts[idx].run();
            });
            card.addView(t, k.lp(MATCH, k.dp(44)));
        }
        card.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED);
        int cw = card.getMeasuredWidth(), ch = card.getMeasuredHeight();
        int pw = owner.panel.getWidth(), ph = owner.panel.getHeight();
        int[] at = new int[2];
        owner.panel.getLocationOnScreen(at);
        float tx = owner.downX - at[0], ty = owner.downY - at[1];
        int m = k.dp(8);
        boolean right = tx > pw / 2f;
        int x = Math.round(right ? tx - cw + k.dp(8) : tx - k.dp(8));
        boolean below = ty + k.dp(14) + ch <= ph - m;
        int y = Math.round(below ? ty + k.dp(14) : ty - k.dp(14) - ch);
        x = Math.max(m, Math.min(pw - cw - m, x));
        y = Math.max(m, Math.min(ph - ch - m, y));
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(cw, ch, Gravity.TOP | Gravity.START);
        lp.leftMargin = x;
        lp.topMargin = y;
        f.addView(card, lp);
        if (Kit.motion()) {
            card.setPivotX(right ? cw : 0);
            card.setPivotY(below ? 0 : ch);
            card.setScaleX(0.92f);
            card.setScaleY(0.92f);
            card.animate().scaleX(1f).scaleY(1f).setDuration(180).setInterpolator(Kit.ENTER).start();
        }
    }

    // image viewer: tap the sides to page, the middle to close
    void viewer(final JSONArray imgs, int start) {
        final FrameLayout f = layer(false);
        final ImageView iv = new ImageView(act);
        iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
        Kit.noFocus(iv);
        f.addView(iv, new FrameLayout.LayoutParams(MATCH, MATCH));
        final TextView idx = k.line("", 12, Kit.SUB, true);
        FrameLayout.LayoutParams il = new FrameLayout.LayoutParams(WRAP, WRAP, Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        il.topMargin = k.dp(12);
        f.addView(idx, il);
        FrameLayout.LayoutParams cl = new FrameLayout.LayoutParams(k.dp(40), k.dp(40), Gravity.TOP | Gravity.END);
        cl.setMargins(0, k.dp(6), k.dp(6), 0);
        f.addView(w.iconBtn("close", Kit.TEXT, v -> closeLayer(f)), cl);
        final int[] cur = {start};
        final int maxPx = Math.max(act.getResources().getDisplayMetrics().widthPixels, act.getResources().getDisplayMetrics().heightPixels);
        final Runnable paint = () -> {
            JSONObject im = imgs.optJSONObject(cur[0]);
            if (im == null) return;
            Pics.load(iv, im.optString("thumb"), k.dp(480));
            Pics.load(iv, im.optString("url"), maxPx);
            idx.setText(imgs.length() > 1 ? (cur[0] + 1) + " / " + imgs.length() : "");
        };
        f.setOnTouchListener((v, ev) -> {
            if (ev.getActionMasked() != MotionEvent.ACTION_UP) return true;
            float x = ev.getX() / Math.max(1, v.getWidth());
            if (x < 0.3f && cur[0] > 0) {
                cur[0]--;
                paint.run();
            } else if (x > 0.7f && cur[0] < imgs.length() - 1) {
                cur[0]++;
                paint.run();
            } else {
                closeLayer(f);
            }
            return true;
        });
        paint.run();
    }

    // ---------- slider captcha ----------

    interface Ticket {
        void got(String ticket);
    }

    void captcha(final Ticket cb) {
        final LinearLayout box = k.vbox();
        final FrameLayout stage = new FrameLayout(act);
        Kit.noFocus(stage);
        stage.setBackground(k.round(Kit.TRACK, 8));
        stage.setOutlineProvider(android.view.ViewOutlineProvider.BACKGROUND);
        stage.setClipToOutline(true);
        // size the puzzle by the panel's real free height: short landscape screens must show image and slider without scrolling
        // fixed dialog cost: margins 24+24, card padding 22+14, title ~24, content gap 14, button row 18+38, about 178dp; slider 40 + gap 12
        int ph = owner.panel.getHeight() > 0 ? owner.panel.getHeight() : act.getResources().getDisplayMetrics().heightPixels;
        int room = ph - k.dp(178 + 52 + 6);
        final int sw = Math.max(k.dp(150), Math.min(k.dp(260), Math.round(room * 300f / 160f)));
        final float scale = sw / 300f;
        box.addView(stage, k.lp(sw, Math.round(160 * scale)));
        final FrameLayout track = new FrameLayout(act);
        Kit.noFocus(track);
        track.setBackground(k.round(Kit.TRACK, 20));
        final View fill = new View(act);
        fill.setBackground(k.round(0x33E9B949, 20));
        track.addView(fill, new FrameLayout.LayoutParams(k.dp(40), MATCH));
        final TextView hint = k.line(Str.t("拖动滑块完成拼图", "Slide to fit the piece"), 12, Kit.MUTED, false);
        track.addView(hint, new FrameLayout.LayoutParams(WRAP, WRAP, Gravity.CENTER));
        final FrameLayout thumb = new FrameLayout(act);
        thumb.setBackground(k.round(Kit.ACCENT, 20));
        thumb.addView(w.icon("next", Kit.ON_ACCENT, 18), new FrameLayout.LayoutParams(k.dp(18), k.dp(18), Gravity.CENTER));
        track.addView(thumb, new FrameLayout.LayoutParams(k.dp(40), k.dp(40)));
        box.addView(track, k.lp(sw, k.dp(40), 0, 12, 0, 0));
        final LinearLayout card = dialog(Str.t("请完成验证", "Quick check"), null, box, Str.t("取消", "Cancel"), null, false, null);
        final View layerView = (View) card.getTag();
        final JSONObject[] data = {null};
        final ImageView[] piece = {null};
        final ArrayList<long[]> pts = new ArrayList<>();
        final long[] t0 = {0};
        final float[] startX = {0};
        final boolean[] busy = {false};
        final int maxX = sw - k.dp(40);
        final Runnable[] load = new Runnable[1];
        load[0] = () -> {
            stage.removeAllViews();
            stage.addView(w.spinner(), new FrameLayout.LayoutParams(k.dp(28), k.dp(28), Gravity.CENTER));
            thumb.setTranslationX(0);
            fill.getLayoutParams().width = k.dp(40);
            fill.requestLayout();
            Net.post("/captcha", null, new Net.Done() {
                @Override
                public void ok(Object d) {
                    data[0] = (JSONObject) d;
                    stage.removeAllViews();
                    ImageView bg = new ImageView(act);
                    bg.setScaleType(ImageView.ScaleType.FIT_XY);
                    bg.setImageBitmap(dataUri(data[0].optString("bg")));
                    stage.addView(bg, new FrameLayout.LayoutParams(MATCH, MATCH));
                    ImageView pc = new ImageView(act);
                    pc.setScaleType(ImageView.ScaleType.FIT_XY);
                    pc.setImageBitmap(dataUri(data[0].optString("piece")));
                    int ps = Math.round(data[0].optInt("size", 48) * scale);
                    FrameLayout.LayoutParams pl = new FrameLayout.LayoutParams(ps, ps);
                    pl.topMargin = Math.round(data[0].optInt("y") * scale);
                    stage.addView(pc, pl);
                    piece[0] = pc;
                    busy[0] = false;
                }

                @Override
                public void fail(String msg, String code) {
                    owner.toast(msg);
                    closeLayer(layerView);
                }
            });
        };
        thumb.setOnTouchListener((v, ev) -> {
            if (busy[0] || data[0] == null) return true;
            float x;
            switch (ev.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    startX[0] = ev.getRawX() - thumb.getTranslationX();
                    t0[0] = System.currentTimeMillis();
                    pts.clear();
                    pts.add(new long[]{0, 0});
                    hint.setAlpha(0f);
                    return true;
                case MotionEvent.ACTION_MOVE:
                    x = Math.max(0, Math.min(maxX, ev.getRawX() - startX[0]));
                    thumb.setTranslationX(x);
                    fill.getLayoutParams().width = Math.round(x) + k.dp(40);
                    fill.requestLayout();
                    if (piece[0] != null) piece[0].setTranslationX(x * (sw - piece[0].getWidth()) / (float) maxX);
                    pts.add(new long[]{System.currentTimeMillis() - t0[0], Math.round(x / scale)});
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    busy[0] = true;
                    float px = thumb.getTranslationX() * (sw - (piece[0] == null ? 0 : piece[0].getWidth())) / (float) maxX / scale;
                    JSONArray tr = new JSONArray();
                    int from = Math.max(0, pts.size() - 200);
                    for (int i = from; i < pts.size(); i++) tr.put(new JSONArray().put(pts.get(i)[0]).put(pts.get(i)[1]));
                    Net.post("/captcha/verify", Net.obj("id", data[0].optString("id"), "x", String.format(java.util.Locale.US, "%.1f", px), "track", tr), new Net.Done() {
                        @Override
                        public void ok(Object d) {
                            closeLayer(layerView);
                            // the API returns {"ticket":"..."}; send back the ticket only, the whole object fails with "finish the captcha first"
                            String t = d instanceof JSONObject ? ((JSONObject) d).optString("ticket", "") : String.valueOf(d);
                            cb.got(t);
                        }

                        @Override
                        public void fail(String msg, String code) {
                            owner.toast(msg);
                            hint.setAlpha(1f);
                            thumb.postDelayed(load[0], 500);
                        }
                    });
                    return true;
                default:
                    return true;
            }
        });
        load[0].run();
    }

    private static Bitmap dataUri(String s) {
        int i = s.indexOf(',');
        byte[] raw = Base64.decode(i >= 0 ? s.substring(i + 1) : s, Base64.DEFAULT);
        return BitmapFactory.decodeByteArray(raw, 0, raw.length);
    }
}
