package wzm.ui;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.drawable.GradientDrawable;
import android.text.InputType;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.Switch;
import android.widget.TextView;

import org.json.JSONObject;

import static wzm.ui.Kit.MATCH;
import static wzm.ui.Kit.WRAP;

// Small community widgets, styled like the panel (Kit colors, radius, ripple)
final class W {
    final Context ctx;
    final Kit k;

    W(Context ctx, Kit k) {
        this.ctx = ctx;
        this.k = k;
    }

    ImageView icon(String name, int color, int sizeDp) {
        ImageView v = new ImageView(ctx);
        v.setImageDrawable(Icons.get(name, color, k.density));
        v.setScaleType(ImageView.ScaleType.FIT_CENTER);
        Kit.noFocus(v);
        v.setLayoutParams(new LinearLayout.LayoutParams(k.dp(sizeDp), k.dp(sizeDp)));
        return v;
    }

    // icon-only button, 40dp touch target
    FrameLayout iconBtn(String name, int color, View.OnClickListener click) {
        FrameLayout f = new FrameLayout(ctx);
        Kit.noFocus(f);
        ImageView iv = icon(name, color, 20);
        f.addView(iv, new FrameLayout.LayoutParams(k.dp(20), k.dp(20), Gravity.CENTER));
        k.pressable(f, 20, click);
        return f;
    }

    TextView btn(String text, boolean primary, View.OnClickListener click) {
        TextView b = k.line(text, 13, primary ? Kit.ON_ACCENT : Kit.TEXT, true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(k.dp(14), 0, k.dp(14), 0);
        b.setMinWidth(k.dp(56));
        b.setBackground(k.round(primary ? Kit.ACCENT : Kit.TRACK, 8));
        k.pressable(b, 8, primary ? 0x1F000000 : Kit.STATE_LAYER, click);
        return b;
    }

    TextView ghost(String text, int color, View.OnClickListener click) {
        TextView b = k.line(text, 13, color, true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(k.dp(10), 0, k.dp(10), 0);
        k.pressable(b, 8, click);
        return b;
    }

    TextView chip(String text, boolean on, View.OnClickListener click) {
        TextView c = k.line(text, 12.5f, on ? Kit.ON_ACCENT : Kit.SUB, true);
        c.setGravity(Gravity.CENTER);
        c.setPadding(k.dp(12), 0, k.dp(12), 0);
        c.setBackground(k.round(on ? Kit.ACCENT : Kit.TRACK, 8));
        k.pressable(c, 8, click);
        return c;
    }

    void chipOn(TextView c, boolean on) {
        c.setTextColor(on ? Kit.ON_ACCENT : Kit.SUB);
        c.setBackground(k.round(on ? Kit.ACCENT : Kit.TRACK, 8));
    }

    TextView tag(String text, int tone) {
        TextView t = k.line(text, 10.5f, tone, true);
        t.setGravity(Gravity.CENTER);
        t.setPadding(k.dp(5), 0, k.dp(5), 0);
        t.setBackground(k.round((tone & 0x00FFFFFF) | 0x24000000, 4));
        t.setLayoutParams(k.lp(WRAP, k.dp(16), 6, 0, 0, 0));
        return t;
    }

    // input: the game blocks focus by default, allowed here
    EditText input(String hint, boolean multi) {
        EditText e = new EditText(ctx);
        e.setHint(hint);
        e.setHintTextColor(Kit.MUTED);
        e.setTextColor(Kit.TEXT);
        e.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        e.setTypeface(Kit.REGULAR);
        e.setBackground(k.round(Kit.TRACK, 10));
        e.setPadding(k.dp(12), k.dp(9), k.dp(12), k.dp(9));
        e.setFocusable(true);
        e.setFocusableInTouchMode(true);
        e.setImeOptions(EditorInfo.IME_FLAG_NO_EXTRACT_UI | EditorInfo.IME_FLAG_NO_FULLSCREEN | (multi ? 0 : EditorInfo.IME_ACTION_DONE));
        if (multi) {
            e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
            e.setGravity(Gravity.TOP | Gravity.START);
            e.setSingleLine(false);
        } else {
            e.setInputType(InputType.TYPE_CLASS_TEXT);
            e.setSingleLine(true);
        }
        GradientDrawable cur = k.round(Kit.ACCENT, 1);
        cur.setSize(k.dp(2), k.dp(18));
        e.setTextCursorDrawable(cur);
        e.setHighlightColor(0x55E9B949);
        tintHandles(e);
        return e;
    }

    // text selection handles share the cursor color
    private static void tintHandles(EditText e) {
        android.graphics.drawable.Drawable[] hs = {e.getTextSelectHandleLeft(), e.getTextSelectHandle(), e.getTextSelectHandleRight()};
        if (hs[0] == null || hs[1] == null || hs[2] == null) return;
        for (android.graphics.drawable.Drawable d : hs) d.mutate().setTint(Kit.ACCENT);
        e.setTextSelectHandleLeft(hs[0]);
        e.setTextSelectHandle(hs[1]);
        e.setTextSelectHandleRight(hs[2]);
    }

    EditText password(String hint) {
        EditText e = input(hint, false);
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        e.setTypeface(Kit.REGULAR);
        return e;
    }

    // round avatar: image if there is one, else the first character of the nickname
    FrameLayout avatar(JSONObject u, int sizeDp) {
        FrameLayout f = new FrameLayout(ctx);
        Kit.noFocus(f);
        f.setBackground(Kit.oval(Kit.TRACK));
        f.setOutlineProvider(ViewOutlineProvider.BACKGROUND);
        f.setClipToOutline(true);
        String nick = u == null ? "?" : u.optString("nickname", "?");
        int cp = nick.isEmpty() ? '?' : nick.codePointAt(0);
        TextView t = k.line(new String(Character.toChars(cp)).toUpperCase(), sizeDp * 0.4f, Kit.SUB, true);
        t.setGravity(Gravity.CENTER);
        f.addView(t, new FrameLayout.LayoutParams(MATCH, MATCH));
        String av = u == null ? "" : u.optString("avatar", "");
        if (!av.isEmpty()) {
            ImageView iv = new ImageView(ctx);
            iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
            Kit.noFocus(iv);
            f.addView(iv, new FrameLayout.LayoutParams(MATCH, MATCH));
            Pics.load(iv, av, k.dp(sizeDp));
        }
        f.setLayoutParams(new LinearLayout.LayoutParams(k.dp(sizeDp), k.dp(sizeDp)));
        return f;
    }

    ProgressBar spinner() {
        ProgressBar p = new ProgressBar(ctx);
        p.setIndeterminate(true);
        p.setIndeterminateTintList(ColorStateList.valueOf(Kit.ACCENT));
        Kit.noFocus(p);
        return p;
    }

    LinearLayout center(View... kids) {
        LinearLayout l = k.vbox();
        l.setGravity(Gravity.CENTER);
        l.setPadding(k.dp(16), k.dp(28), k.dp(16), k.dp(28));
        for (View v : kids) if (v != null) l.addView(v, k.lp(WRAP, WRAP, 0, 0, 0, 8));
        return l;
    }

    LinearLayout empty(String text) {
        TextView t = k.para(text, 13, Kit.MUTED, 3);
        t.setGravity(Gravity.CENTER);
        return center(t);
    }

    Switch toggle(boolean on) {
        Switch s = new Switch(ctx);
        s.setChecked(on);
        s.setThumbTintList(new ColorStateList(new int[][]{{android.R.attr.state_checked}, {}}, new int[]{Kit.ACCENT, 0xFFB8BEC4}));
        s.setTrackTintList(new ColorStateList(new int[][]{{android.R.attr.state_checked}, {}}, new int[]{0x66E9B949, 0x33FFFFFF}));
        Kit.noFocus(s);
        s.setSoundEffectsEnabled(false);
        return s;
    }

    // settings row: icon + title + summary + trailing control
    LinearLayout row(String iconName, String title, String sub, View tail, View.OnClickListener click) {
        LinearLayout r = k.hbox();
        r.setMinimumHeight(k.dp(52));
        r.setPadding(k.dp(12), k.dp(8), k.dp(10), k.dp(8));
        if (iconName != null) r.addView(icon(iconName, Kit.SUB, 20), k.lp(k.dp(20), k.dp(20), 0, 0, 14, 0));
        LinearLayout tx = k.vbox();
        tx.addView(k.line(title, 14, Kit.TEXT, false), k.lp(MATCH, WRAP));
        if (sub != null && !sub.isEmpty()) {
            TextView st = k.line(sub, 12, Kit.MUTED, false);
            tx.addView(st, k.lp(MATCH, WRAP, 0, 3, 0, 0));
        }
        r.addView(tx, k.lp(0, WRAP, 1f));
        if (tail != null) r.addView(tail, k.lp(WRAP, WRAP, 8, 0, 0, 0));
        if (click != null) k.pressable(r, 10, click);
        return r;
    }

    LinearLayout card() {
        LinearLayout c = k.vbox();
        c.setBackground(k.round(Kit.CARD, 12, Kit.LINE));
        return c;
    }

    TextView label(String text) {
        TextView t = k.line(text, 12, Kit.SUB, true);
        t.setPadding(k.dp(4), 0, 0, 0);
        return t;
    }

    static String clip(String s, int n) {
        if (s == null) return "";
        s = s.replaceAll("\\s+", " ").trim();
        return s.length() > n ? s.substring(0, n) + "\u2026" : s;
    }

    static void ellipsize(TextView t, int lines) {
        t.setMaxLines(lines);
        t.setEllipsize(TextUtils.TruncateAt.END);
    }

    GradientDrawable dot(int color) {
        return Kit.oval(color);
    }

    static void detach(View v) {
        if (v != null && v.getParent() instanceof ViewGroup) ((ViewGroup) v.getParent()).removeView(v);
    }
}
