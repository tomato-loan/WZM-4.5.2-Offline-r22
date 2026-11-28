package wzm.ui;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.PathInterpolator;
import android.widget.LinearLayout;
import android.widget.TextView;

// Design tokens (overview section 8) and small view helpers.
final class Kit {
    static final int BG = 0xFF121417;
    static final int CARD = 0xFF181B1F;
    static final int TRACK = 0xFF1E2226;
    static final int LINE = 0x14FFFFFF;
    static final int LINE_STRONG = 0x24FFFFFF;
    static final int TEXT = 0xFFECEEF0;
    static final int SUB = 0xFF9AA1A8;
    static final int MUTED = 0xFF6B7279;
    static final int ACCENT = 0xFFE9B949;
    static final int ACCENT_PRESSED = 0xFFCDA340;
    static final int ON_ACCENT = 0xFF16181B;
    static final int GREEN = 0xFF4CC38A;
    static final int RED = 0xFFE5484D;
    static final int STATE_LAYER = 0x14FFFFFF;
    static final int ACCENT_TINT = 0x24E9B949;
    static final int SCRIM = 0x80000000;

    static final PathInterpolator ENTER = new PathInterpolator(0.05f, 0.7f, 0.1f, 1f);
    static final PathInterpolator EXIT = new PathInterpolator(0.3f, 0f, 0.8f, 0.15f);
    static final PathInterpolator STD = new PathInterpolator(0.2f, 0f, 0f, 1f);

    static final Typeface REGULAR = Typeface.create("sans-serif", Typeface.NORMAL);
    static final Typeface MEDIUM = Typeface.create("sans-serif-medium", Typeface.NORMAL);

    static final int MATCH = ViewGroup.LayoutParams.MATCH_PARENT;
    static final int WRAP = ViewGroup.LayoutParams.WRAP_CONTENT;

    private final Context ctx;
    final float density;

    Kit(Context ctx) {
        this.ctx = ctx;
        this.density = ctx.getResources().getDisplayMetrics().density;
    }

    int dp(float v) {
        return Math.round(v * density);
    }

    // System "remove animations" turns every transition into an instant change.
    static boolean motion() {
        return ValueAnimator.areAnimatorsEnabled();
    }

    static int tone(String name, int fallback) {
        if (name == null) return fallback;
        switch (name) {
            case "accent":
            case "amber":
                return ACCENT;
            case "green":
                return GREEN;
            case "red":
                return RED;
            case "sub":
                return SUB;
            case "muted":
                return MUTED;
            case "text":
                return TEXT;
            default:
                return fallback;
        }
    }

    TextView text(CharSequence s, float sp, int color, boolean medium) {
        TextView t = new TextView(ctx);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        t.setIncludeFontPadding(false);
        t.setTypeface(medium ? MEDIUM : REGULAR);
        noFocus(t);
        return t;
    }

    TextView line(CharSequence s, float sp, int color, boolean medium) {
        TextView t = text(s, sp, color, medium);
        t.setSingleLine(true);
        t.setEllipsize(TextUtils.TruncateAt.END);
        return t;
    }

    TextView para(CharSequence s, float sp, int color, float extraDp) {
        TextView t = text(s, sp, color, false);
        t.setLineSpacing(dp(extraDp), 1f);
        return t;
    }

    LinearLayout vbox() {
        LinearLayout l = new LinearLayout(ctx);
        l.setOrientation(LinearLayout.VERTICAL);
        noFocus(l);
        return l;
    }

    LinearLayout hbox() {
        LinearLayout l = new LinearLayout(ctx);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        noFocus(l);
        return l;
    }

    View hair() {
        View v = new View(ctx);
        v.setBackgroundColor(LINE);
        noFocus(v);
        return v;
    }

    GradientDrawable round(int fill, float radiusDp) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setCornerRadius(dp(radiusDp));
        return g;
    }

    GradientDrawable round(int fill, float radiusDp, int stroke) {
        GradientDrawable g = round(fill, radiusDp);
        g.setStroke(Math.max(1, dp(1) / 2), stroke);
        return g;
    }

    static GradientDrawable oval(int fill) {
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL);
        g.setColor(fill);
        return g;
    }

    LinearLayout.LayoutParams lp(int w, int h) {
        return new LinearLayout.LayoutParams(w, h);
    }

    LinearLayout.LayoutParams lp(int w, int h, float weight) {
        return new LinearLayout.LayoutParams(w, h, weight);
    }

    LinearLayout.LayoutParams lp(int w, int h, float weight, float l, float t, float r, float b) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(w, h, weight);
        p.setMargins(dp(l), dp(t), dp(r), dp(b));
        return p;
    }

    LinearLayout.LayoutParams lp(int w, int h, float l, float t, float r, float b) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(w, h);
        p.setMargins(dp(l), dp(t), dp(r), dp(b));
        return p;
    }

    // Touch-only overlay: nothing here may take key focus from the game surface.
    static void noFocus(View v) {
        v.setFocusable(false);
        v.setFocusableInTouchMode(false);
        if (v instanceof ViewGroup) ((ViewGroup) v).setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
    }

    // Pressed state layer plus a 0.96 press scale; the click itself is handled by the view.
    void pressable(View v, float radiusDp, View.OnClickListener click) {
        pressable(v, radiusDp, STATE_LAYER, click);
    }

    void pressable(View v, float radiusDp, int layer, View.OnClickListener click) {
        StateListDrawable fg = new StateListDrawable();
        fg.addState(new int[]{android.R.attr.state_pressed}, round(layer, radiusDp));
        fg.addState(new int[]{}, new GradientDrawable());
        v.setForeground(fg);
        v.setClickable(true);
        v.setSoundEffectsEnabled(false);
        noFocus(v);
        v.setOnClickListener(click);
        v.setOnTouchListener(PRESS);
    }

    // Plain tap target: no state layer, no press scale.
    void tap(View v, View.OnClickListener click) {
        v.setClickable(true);
        v.setSoundEffectsEnabled(false);
        noFocus(v);
        v.setOnClickListener(click);
    }

    static final View.OnTouchListener PRESS = (v, ev) -> {
        switch (ev.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                scaleTo(v, 0.96f, 160);
                break;
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                scaleTo(v, 1f, 160);
                break;
            default:
                break;
        }
        return false;
    };

    static void scaleTo(View v, float s, long ms) {
        if (!motion()) {
            v.setScaleX(s);
            v.setScaleY(s);
            return;
        }
        v.animate().scaleX(s).scaleY(s).setDuration(ms).setInterpolator(STD).start();
    }

    static void alphaTo(View v, float a, long ms, PathInterpolator ip) {
        if (!motion()) {
            v.animate().cancel();
            v.setAlpha(a);
            return;
        }
        v.animate().alpha(a).setDuration(ms).setInterpolator(ip).start();
    }
}
