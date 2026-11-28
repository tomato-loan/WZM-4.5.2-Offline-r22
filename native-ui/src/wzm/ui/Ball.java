package wzm.ui;

import android.annotation.SuppressLint;
import android.graphics.drawable.GradientDrawable;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewOutlineProvider;
import android.widget.ImageView;

// Floating ball: drag, edge snap, tap to toggle the panel and idle fade, all on the UI thread.
@SuppressLint("ViewConstructor")
final class Ball extends ImageView {
    private static final long FADE_MS = 10000;
    private static final long FADE_CONCEALED_MS = 3000;

    private final Overlay owner;
    private final Kit kit;
    private final int slop;
    private final Runnable fade = this::fadeNow;

    float idle = 1f;
    boolean concealed;
    boolean hidden;
    private boolean dragging;
    private boolean moved;
    private float downX, downY, startTx, startTy;

    Ball(Overlay owner, Kit kit) {
        super(owner.act);
        this.owner = owner;
        this.kit = kit;
        this.slop = kit.dp(8);
        setScaleType(ScaleType.CENTER_CROP);
        setBackground(Kit.oval(Kit.TRACK));
        setOutlineProvider(ViewOutlineProvider.BACKGROUND);
        setClipToOutline(true);
        GradientDrawable rim = Kit.oval(0);
        rim.setStroke(kit.dp(1.5f), 0xB3FFFFFF);
        setForeground(rim);
        setClickable(true);
        setSoundEffectsEnabled(false);
        setHapticFeedbackEnabled(false);
        Kit.noFocus(this);
        setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    float faint() {
        return concealed ? 0f : idle * 0.45f;
    }

    void setLook(float idleAlpha, boolean conceal) {
        boolean was = concealed;
        idle = Math.max(0.1f, Math.min(1f, idleAlpha));
        concealed = conceal;
        if (owner.panelShown || dragging) return;
        if (concealed) {
            removeCallbacks(fade);
            hidden = true;
            Kit.alphaTo(this, 0f, 300, Kit.STD);
            return;
        }
        if (was) hidden = false;
        Kit.alphaTo(this, hidden ? faint() : idle, 200, Kit.STD);
        if (!hidden) scheduleFade();
    }

    void initialLook() {
        hidden = concealed;
        setAlpha(concealed ? 0f : idle);
        scheduleFade();
    }

    void reveal() {
        hidden = false;
        Kit.alphaTo(this, idle, 200, Kit.STD);
        scheduleFade();
    }

    // While the panel is open the ball stays where it is, fully visible; tapping it closes the panel.
    void pin() {
        removeCallbacks(fade);
        hidden = false;
        setVisibility(View.VISIBLE);
        Kit.alphaTo(this, 1f, 160, Kit.STD);
    }

    void unpin() {
        hidden = concealed;
        Kit.alphaTo(this, concealed ? 0f : idle, 200, Kit.STD);
        if (!concealed) scheduleFade();
    }

    void scheduleFade() {
        removeCallbacks(fade);
        if (!owner.panelShown) postDelayed(fade, concealed ? FADE_CONCEALED_MS : FADE_MS);
    }

    void stop() {
        removeCallbacks(fade);
        animate().cancel();
    }

    private void fadeNow() {
        if (owner.panelShown || dragging) return;
        hidden = true;
        if (Kit.motion()) animate().alpha(faint()).setDuration(300).setInterpolator(Kit.STD).start();
        else setAlpha(faint());
    }

    @SuppressLint("ClickableViewAccessibility")
    @Override
    public boolean onTouchEvent(MotionEvent ev) {
        switch (ev.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                dragging = true;
                moved = false;
                downX = ev.getRawX();
                downY = ev.getRawY();
                startTx = getTranslationX();
                startTy = getTranslationY();
                removeCallbacks(fade);
                if (getAlpha() > 0.05f) Kit.scaleTo(this, 0.96f, 160);
                return true;
            case MotionEvent.ACTION_MOVE: {
                if (!dragging) return true;
                float dx = ev.getRawX() - downX, dy = ev.getRawY() - downY;
                if (!moved && Math.abs(dx) + Math.abs(dy) > slop) {
                    moved = true;
                    if (hidden) {
                        hidden = false;
                        animate().cancel();
                        setAlpha(idle);
                        setScaleX(0.96f);
                        setScaleY(0.96f);
                    }
                }
                if (moved) {
                    View p = (View) getParent();
                    if (p == null) return true;
                    setTranslationX(clamp(startTx + dx, -getLeft(), p.getWidth() - getLeft() - getWidth()));
                    setTranslationY(clamp(startTy + dy, -getTop(), p.getHeight() - getTop() - getHeight()));
                }
                return true;
            }
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL: {
                boolean up = ev.getActionMasked() == MotionEvent.ACTION_UP;
                dragging = false;
                Kit.scaleTo(this, 1f, 160);
                if (moved) {
                    snapToEdge();
                    if (!owner.panelShown) scheduleFade();
                } else if (up) {
                    if (hidden && concealed) reveal();
                    else owner.togglePanel();
                } else if (!owner.panelShown) {
                    scheduleFade();
                }
                moved = false;
                return true;
            }
            default:
                return true;
        }
    }

    void snapToEdge() {
        View p = (View) getParent();
        if (p == null) return;
        float center = getLeft() + getTranslationX() + getWidth() / 2f;
        float target = center < p.getWidth() / 2f
                ? -getLeft() + kit.dp(6)
                : p.getWidth() - getLeft() - getWidth() - kit.dp(6);
        if (Kit.motion()) animate().translationX(target).setDuration(260).setInterpolator(Kit.STD).start();
        else setTranslationX(target);
    }

    private static float clamp(float v, float lo, float hi) {
        return Math.max(lo, Math.min(hi, v));
    }
}
