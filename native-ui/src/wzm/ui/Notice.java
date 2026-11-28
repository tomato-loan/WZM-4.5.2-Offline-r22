package wzm.ui;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import static wzm.ui.Kit.MATCH;
import static wzm.ui.Kit.WRAP;

// Notice dialog: scrim + card, only the OK button marks it read
final class Notice {
    private final Overlay owner;
    private final Kit k;
    private final ViewGroup decor;
    private FrameLayout root;
    private View scrim;
    private LinearLayout card;

    Notice(Overlay owner, Kit k, ViewGroup decor) {
        this.owner = owner;
        this.k = k;
        this.decor = decor;
    }

    boolean isOpen() {
        return root != null;
    }

    @SuppressLint("ClickableViewAccessibility")
    void show(final int id, String time, String text) {
        if (root != null) dispose();
        Context ctx = owner.act;
        DisplayMetrics m = ctx.getResources().getDisplayMetrics();
        root = new FrameLayout(ctx);
        root.setElevation(k.dp(40));
        Kit.noFocus(root);
        scrim = new View(ctx);
        scrim.setBackgroundColor(Kit.SCRIM);
        scrim.setClickable(true);
        root.addView(scrim, new FrameLayout.LayoutParams(MATCH, MATCH));

        card = k.vbox();
        card.setBackground(k.round(Kit.CARD, 20, Kit.LINE_STRONG));
        card.setPadding(k.dp(24), k.dp(22), k.dp(16), k.dp(14));
        card.setElevation(k.dp(6));
        card.setClickable(true);
        card.addView(k.line(owner.label("notice", "Announcement"), 17, Kit.TEXT, true), k.lp(MATCH, WRAP, 0, 0, 8, 0));
        if (time != null && !time.isEmpty()) card.addView(k.line(time, 12, Kit.MUTED, false), k.lp(MATCH, WRAP, 0, 6, 8, 0));
        MaxScroll sc = new MaxScroll(ctx, Math.round(m.heightPixels * 0.52f));
        sc.setVerticalScrollBarEnabled(false);
        sc.setOverScrollMode(View.OVER_SCROLL_NEVER);
        TextView body = k.para(text, 14, Kit.SUB, 4);
        body.setTextIsSelectable(false);
        sc.addView(body, new FrameLayout.LayoutParams(MATCH, WRAP));
        card.addView(sc, k.lp(MATCH, WRAP, 0, 12, 8, 0));
        LinearLayout row = k.hbox();
        row.addView(new View(ctx), k.lp(0, 1, 1f));
        TextView ok = k.line(owner.label("ok", "OK"), 14, Kit.ON_ACCENT, true);
        ok.setGravity(Gravity.CENTER);
        ok.setMinWidth(k.dp(72));
        ok.setPadding(k.dp(18), 0, k.dp(18), 0);
        ok.setBackground(k.round(Kit.ACCENT, 19));
        k.pressable(ok, 19, 0x1F000000, v -> {
            Ui.emit("notice:ack:" + id);
            owner.noticeRead(id);
            hide();
        });
        row.addView(ok, k.lp(WRAP, k.dp(38)));
        card.addView(row, k.lp(MATCH, WRAP, 0, 18, 0, 0));
        int w = Math.min(m.widthPixels - k.dp(48), k.dp(400));
        root.addView(card, new FrameLayout.LayoutParams(w, WRAP, Gravity.CENTER));
        decor.addView(root, new FrameLayout.LayoutParams(MATCH, MATCH));
        if (Kit.motion()) {
            scrim.setAlpha(0f);
            scrim.animate().alpha(1f).setDuration(200).setInterpolator(Kit.STD).start();
            card.setAlpha(0f);
            card.setScaleX(0.92f);
            card.setScaleY(0.92f);
            card.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(220).setInterpolator(Kit.ENTER).withLayer().start();
        }
    }

    void hide() {
        final FrameLayout r = root;
        if (r == null) return;
        root = null;
        if (!Kit.motion()) {
            remove(r);
            return;
        }
        scrim.animate().alpha(0f).setDuration(150).setInterpolator(Kit.EXIT).start();
        card.animate().alpha(0f).scaleX(0.96f).scaleY(0.96f).setDuration(150).setInterpolator(Kit.EXIT).withLayer().withEndAction(() -> remove(r)).start();
    }

    void dispose() {
        FrameLayout r = root;
        root = null;
        if (r != null) remove(r);
    }

    private static void remove(View v) {
        ViewGroup p = (ViewGroup) v.getParent();
        if (p != null) p.removeView(v);
    }

    private static final class MaxScroll extends ScrollView {
        private final int max;

        MaxScroll(Context c, int max) {
            super(c);
            this.max = max;
            Kit.noFocus(this);
        }

        @Override
        protected void onMeasure(int w, int h) {
            super.onMeasure(w, MeasureSpec.makeMeasureSpec(max, MeasureSpec.AT_MOST));
        }
    }

    // bell at the panel's top right, red dot when unread
    static final class Bell extends View {
        private final Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint dotPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path path = new Path();
        private final float d;
        private float dotScale;

        Bell(Context c, float density) {
            super(c);
            d = density;
            stroke.setStyle(Paint.Style.STROKE);
            stroke.setStrokeWidth(1.7f * d);
            stroke.setStrokeCap(Paint.Cap.ROUND);
            stroke.setStrokeJoin(Paint.Join.ROUND);
            stroke.setColor(Kit.SUB);
            dotPaint.setColor(Kit.RED);
            Kit.noFocus(this);
        }

        void setDot(boolean on, boolean animate) {
            float to = on ? 1f : 0f;
            if (to == dotScale) return;
            if (!animate || !Kit.motion()) {
                dotScale = to;
                invalidate();
                return;
            }
            android.animation.ValueAnimator a = android.animation.ValueAnimator.ofFloat(dotScale, to);
            a.setDuration(on ? 260 : 160);
            a.setInterpolator(on ? Kit.ENTER : Kit.EXIT);
            a.addUpdateListener(an -> {
                dotScale = (Float) an.getAnimatedValue();
                invalidate();
            });
            a.start();
        }

        @Override
        protected void onDraw(Canvas c) {
            float cx = getWidth() / 2f, cy = getHeight() / 2f;
            float s = d;
            path.reset();
            path.moveTo(cx - 6 * s, cy + 4 * s);
            path.lineTo(cx - 6 * s, cy - 1 * s);
            path.cubicTo(cx - 6 * s, cy - 5.5f * s, cx - 3 * s, cy - 7.5f * s, cx, cy - 7.5f * s);
            path.cubicTo(cx + 3 * s, cy - 7.5f * s, cx + 6 * s, cy - 5.5f * s, cx + 6 * s, cy - 1 * s);
            path.lineTo(cx + 6 * s, cy + 4 * s);
            path.lineTo(cx + 7.5f * s, cy + 5.5f * s);
            path.lineTo(cx - 7.5f * s, cy + 5.5f * s);
            path.close();
            c.drawPath(path, stroke);
            c.drawLine(cx - 2 * s, cy + 8.5f * s, cx + 2 * s, cy + 8.5f * s, stroke);
            if (dotScale > 0f) {
                float r = 3.6f * s * dotScale;
                dotPaint.setColor(Kit.BG);
                c.drawCircle(cx + 6 * s, cy - 6 * s, r + 1.6f * s * dotScale, dotPaint);
                dotPaint.setColor(Kit.RED);
                c.drawCircle(cx + 6 * s, cy - 6 * s, r, dotPaint);
            }
        }
    }
}
