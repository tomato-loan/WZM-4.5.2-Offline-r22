package wzm.ui;

import android.animation.ValueAnimator;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;
import android.content.Intent;
import android.text.TextUtils;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static wzm.ui.Kit.MATCH;
import static wzm.ui.Kit.WRAP;

// Ball and panel, built once per activity. Pages are created up front and only change visibility.
final class Overlay {
    final Activity act;
    private final Kit k;
    private final JSONObject spec;
    private final ViewGroup decor;

    Ball ball;
    FrameLayout panel;
    FrameLayout layerRoot;
    private LinearLayout sheet;
    float downX, downY;
    boolean panelShown;
    private int panelToken;
    private float offX, offY;

    private String tab;
    private final LinkedHashMap<String, View> pages = new LinkedHashMap<>();
    private final List<String> navOrder = new ArrayList<>();
    private NavColumn mainNav, commNav;
    private LinearLayout body;
    private FrameLayout holder;
    private View foot, footHair;
    private FrameLayout mailBtn;
    private TextView mailBadge;
    private float liftY;

    private final Map<String, Row> rows = new LinkedHashMap<>();
    private final Map<String, TextView> slots = new HashMap<>();
    private final List<Img> images = new ArrayList<>();

    private TextView phaseText;
    private View dot;
    private int dotColor;
    private TextView play;
    private String playTone = "";
    private LinearLayout banner;
    private TextView bannerText;
    private View bannerFill;
    private int bannerColor = Kit.ACCENT;
    private boolean gfxOn = true;
    private int labelW;

    private final JSONObject labels;
    private final JSONObject communitySpec;
    private final Notice notice;
    final Community community;
    private Notice.Bell bell;
    private int noticeId;
    private String noticeTime = "", noticeText = "";
    private boolean noticeUnread;
    private boolean inMatch;
    JSONObject keymap;
    JSONObject gun;
    Runnable gunWait;
    private JSONObject optAsk;
    Runnable keymapWait;
    private TextView toastView;
    private final Runnable toastHide = this::hideToast;

    private static final class Row {
        String key;
        String page;
        String label;
        String type;
        View view;
        boolean gfx;
        int value = -1;
        TextView[] chips;
        Drawable[] onLayer;
        ValueAnimator[] anims;
        HorizontalScrollView strip;
        TextView val;
        int min, max, mul = 1;
        String unit = "";

        String fmt(int v) {
            return (v * mul) + unit;
        }
    }

    private static final class Img {
        final ImageView view;
        final String path;

        Img(ImageView view, String path) {
            this.view = view;
            this.path = path;
        }
    }

    Overlay(Activity act, JSONObject spec) {
        this.act = act;
        this.k = new Kit(act);
        this.spec = spec;
        this.decor = (ViewGroup) act.getWindow().getDecorView();
        this.labelW = spec.optInt("labelW", 240);
        this.labels = spec.optJSONObject("labels");
        this.communitySpec = spec.optJSONObject("community");
        this.notice = new Notice(this, k, decor);
        this.community = new Community(this, k, communitySpec);
    }

    String label(String key, String def) {
        return labels == null ? def : labels.optString(key, def);
    }

    void mount() {
        DisplayMetrics m = act.getResources().getDisplayMetrics();
        int sw = m.widthPixels, sh = m.heightPixels;
        panel = new FrameLayout(act) {
            @Override
            public boolean dispatchTouchEvent(MotionEvent ev) {
                if (ev.getActionMasked() == MotionEvent.ACTION_DOWN) {
                    downX = ev.getRawX();
                    downY = ev.getRawY();
                }
                return super.dispatchTouchEvent(ev);
            }
        };
        panel.setBackground(k.round(Kit.BG, 16, Kit.LINE_STRONG));
        panel.setElevation(k.dp(18));
        panel.setOutlineProvider(ViewOutlineProvider.BACKGROUND);
        panel.setClipToOutline(true);
        sheet = buildPanel();
        panel.addView(sheet, new FrameLayout.LayoutParams(MATCH, MATCH));
        layerRoot = new FrameLayout(act);
        layerRoot.setVisibility(View.GONE);
        panel.addView(layerRoot, new FrameLayout.LayoutParams(MATCH, MATCH));
        Kit.noFocus(panel);
        panel.setVisibility(View.GONE);
        FrameLayout.LayoutParams plp = new FrameLayout.LayoutParams(
                Math.min(sw - k.dp(40), k.dp(1020)), sh - k.dp(28), Gravity.CENTER);

        ball = new Ball(this, k);
        ball.setElevation(k.dp(20));
        loadBall();
        JSONObject b = spec.optJSONObject("ball");
        if (b != null) {
            ball.idle = (float) b.optDouble("idle", 1);
            ball.concealed = b.optBoolean("concealed", false);
        }
        int size = k.dp(46);
        FrameLayout.LayoutParams blp = new FrameLayout.LayoutParams(size, size, Gravity.TOP | Gravity.START);
        blp.leftMargin = k.dp(10);
        blp.topMargin = Math.round(sh * 0.42f);

        decor.addView(ball, blp);
        decor.addView(panel, plp);

        showTab(spec.optString("tab", ""), false);
        JSONObject s = spec.optJSONObject("state");
        if (s != null) apply(s, true);
        ball.initialLook();
        loadImages();
    }

    void unmount() {
        community.dispose();
        notice.dispose();
        if (toastView != null) {
            toastView.removeCallbacks(toastHide);
            detachView(toastView);
            toastView = null;
        }
        if (ball != null) {
            ball.stop();
            detachView(ball);
        }
        if (panel != null) {
            panel.animate().cancel();
            detachView(panel);
        }
    }

    private static void detachView(View v) {
        ViewGroup p = (ViewGroup) v.getParent();
        if (p != null) p.removeView(v);
    }

    // ---------- structure ----------

    @SuppressLint("ClickableViewAccessibility")
    private LinearLayout buildPanel() {
        LinearLayout p = k.vbox();
        p.setClickable(true);

        LinearLayout head = k.hbox();
        head.setPadding(k.dp(24), 0, k.dp(8), 0);
        head.addView(k.line(spec.optString("brand", "WZM"), 17, Kit.TEXT, true), k.lp(WRAP, WRAP));
        String apk = spec.optString("apk", "");
        if (!apk.isEmpty()) head.addView(k.line(apk, 12, Kit.MUTED, true), k.lp(WRAP, WRAP, 8, 2, 0, 0));
        dot = new View(act);
        Kit.noFocus(dot);
        dotColor = Kit.ACCENT;
        dot.setBackground(Kit.oval(dotColor));
        head.addView(dot, k.lp(k.dp(7), k.dp(7), 16, 0, 8, 0));
        phaseText = k.line("", 12, Kit.SUB, false);
        head.addView(phaseText, k.lp(0, WRAP, 1f));
        bell = new Notice.Bell(act, k.density);
        k.pressable(bell, 22, v -> {
            if (noticeId > 0) notice.show(noticeId, noticeTime, noticeText);
            else toast(label("noNotice", "No announcements yet"));
        });
        if (communitySpec != null) {
            mailBtn = new FrameLayout(act);
            Kit.noFocus(mailBtn);
            ImageView mi = new ImageView(act);
            mi.setImageDrawable(Icons.get("mail", Kit.SUB, k.density));
            Kit.noFocus(mi);
            mailBtn.addView(mi, new FrameLayout.LayoutParams(k.dp(21), k.dp(21), Gravity.CENTER));
            mailBadge = k.line("", 9.5f, 0xFFFFFFFF, true);
            mailBadge.setGravity(Gravity.CENTER);
            mailBadge.setPadding(k.dp(4), 0, k.dp(4), 0);
            mailBadge.setMinWidth(k.dp(15));
            mailBadge.setBackground(k.round(Kit.RED, 8));
            mailBadge.setVisibility(View.GONE);
            FrameLayout.LayoutParams bl = new FrameLayout.LayoutParams(WRAP, k.dp(15), Gravity.TOP | Gravity.END);
            bl.setMargins(0, k.dp(7), k.dp(5), 0);
            mailBtn.addView(mailBadge, bl);
            k.pressable(mailBtn, 22, v -> openCommunity("letters"));
            head.addView(mailBtn, k.lp(k.dp(44), k.dp(44)));
        }
        head.addView(bell, k.lp(k.dp(44), k.dp(44)));
        TextView lang = k.line(spec.optString("langLabel", "EN"), 13, Kit.SUB, true);
        lang.setGravity(Gravity.CENTER);
        k.pressable(lang, 10, v -> Ui.emit("lang"));
        head.addView(lang, k.lp(k.dp(44), k.dp(44)));
        head.setOnTouchListener(new PanelDrag());
        p.addView(head, k.lp(MATCH, k.dp(54)));
        p.addView(k.hair(), k.lp(MATCH, 1));

        banner = k.hbox();
        banner.setPadding(k.dp(20), k.dp(10), k.dp(20), k.dp(10));
        banner.setBackgroundColor(Kit.CARD);
        bannerText = k.line("", 13, Kit.TEXT, false);
        banner.addView(bannerText, k.lp(0, WRAP, 1f));
        FrameLayout track = new FrameLayout(act);
        Kit.noFocus(track);
        track.setBackground(k.round(Kit.TRACK, 2));
        bannerFill = new View(act);
        bannerFill.setBackground(k.round(bannerColor, 2));
        bannerFill.setPivotX(0);
        bannerFill.setScaleX(0);
        track.addView(bannerFill, new FrameLayout.LayoutParams(MATCH, MATCH));
        banner.addView(track, k.lp(k.dp(160), k.dp(4), 16, 0, 0, 0));
        banner.setVisibility(View.GONE);
        p.addView(banner, k.lp(MATCH, WRAP));

        body = k.hbox();
        body.setGravity(Gravity.TOP);
        body.addView(buildNav(), k.lp(k.dp(128), MATCH));
        body.addView(k.hair(), k.lp(1, MATCH));
        holder = new FrameLayout(act);
        Kit.noFocus(holder);
        JSONObject ps = spec.optJSONObject("pages");
        for (String id : navOrder) {
            View pv = buildPage(id, ps == null ? null : ps.optJSONArray(id));
            pv.setVisibility(View.GONE);
            holder.addView(pv, new FrameLayout.LayoutParams(MATCH, MATCH));
            pages.put(id, pv);
        }
        if (communitySpec != null) holder.addView(community.build(), new FrameLayout.LayoutParams(MATCH, MATCH));
        body.addView(holder, k.lp(0, MATCH, 1f));
        p.addView(body, k.lp(MATCH, 0, 1f));
        footHair = k.hair();
        p.addView(footHair, k.lp(MATCH, 1));

        LinearLayout foot = k.hbox();
        this.foot = foot;
        foot.setPadding(k.dp(20), 0, k.dp(12), 0);
        foot.addView(new View(act), k.lp(0, 1, 1f));
        play = k.line("", 15, Kit.ON_ACCENT, true);
        play.setGravity(Gravity.CENTER);
        play.setPadding(k.dp(16), 0, k.dp(16), 0);
        play.setBackground(k.round(Kit.ACCENT, 10));
        k.pressable(play, 10, 0x1F000000, v -> Ui.emit("play"));
        foot.addView(play, k.lp(k.dp(160), k.dp(40), 12, 0, 0, 0));
        p.addView(foot, k.lp(MATCH, k.dp(60)));
        Kit.noFocus(p);
        return p;
    }

    // left rail: feature tabs and community tabs stacked, cross-fade on enter/leave
    private View buildNav() {
        FrameLayout f = new FrameLayout(act);
        Kit.noFocus(f);
        mainNav = new NavColumn();
        JSONArray nav = spec.optJSONArray("nav");
        for (int i = 0; nav != null && i < nav.length(); i++) {
            JSONObject n = nav.optJSONObject(i);
            if (n == null) continue;
            final String id = n.optString("id");
            if ("about".equals(id) && communitySpec != null) mainNav.add("community", label("community", "Community"), v -> openCommunity(null));
            mainNav.add(id, n.optString("label", id), v -> {
                if (id.equals(tab)) return;
                showTab(id, true);
                Ui.emit("nav:" + id);
            });
            navOrder.add(id);
        }
        if (communitySpec != null && !navOrder.contains("about")) mainNav.add("community", label("community", "Community"), v -> openCommunity(null));
        f.addView(mainNav.scroll, new FrameLayout.LayoutParams(MATCH, MATCH));
        if (communitySpec != null) {
            boolean en = "en".equals(communitySpec.optString("lang"));
            commNav = new NavColumn();
            commNav.add("panel", en ? "Panel" : "\u8fd4\u56de\u9762\u677f", v -> closeCommunity());
            commNav.sep();
            String[][] items = {{"feed", en ? "Square" : "\u5e7f\u573a"}, {"follow", en ? "Following" : "\u5173\u6ce8"},
                    {"bug", en ? "Bug reports" : "\u53cd\u9988"}, {"config", en ? "Settings" : "\u914d\u7f6e"}, {"keymap", en ? "Controls" : "\u952e\u4f4d"}, {"gun", en ? "Weapons" : "\u67aa\u68b0"},
                    {"search", en ? "Search" : "\u641c\u7d22"}};
            for (String[] it : items) {
                final String id = it[0];
                commNav.add(id, it[1], v -> community.show(id, false));
            }
            commNav.sep();
            commNav.add("me", en ? "Me" : "\u6211\u7684", v -> community.show("me", false));
            commNav.add("settings", en ? "Options" : "\u8bbe\u7f6e", v -> community.show("settings", false));
            commNav.scroll.setVisibility(View.GONE);
            f.addView(commNav.scroll, new FrameLayout.LayoutParams(MATCH, MATCH));
        }
        return f;
    }

    private final class NavColumn {
        final ScrollView scroll;
        final FrameLayout frame;
        final LinearLayout list;
        final View ink;
        final Map<String, LinearLayout> items = new HashMap<>();
        final Map<String, TextView> texts = new HashMap<>();
        String on;
        float inkY = -1;

        NavColumn() {
            scroll = new ScrollView(act);
            scroll.setVerticalScrollBarEnabled(false);
            scroll.setOverScrollMode(View.OVER_SCROLL_NEVER);
            scroll.setFillViewport(true);
            Kit.noFocus(scroll);
            frame = new FrameLayout(act);
            Kit.noFocus(frame);
            ink = new View(act);
            ink.setBackground(k.round(Kit.ACCENT_TINT, 20));
            ink.setVisibility(View.INVISIBLE);
            FrameLayout.LayoutParams il = new FrameLayout.LayoutParams(MATCH, k.dp(40));
            il.leftMargin = il.rightMargin = k.dp(10);
            frame.addView(ink, il);
            list = k.vbox();
            list.setPadding(k.dp(10), k.dp(12), k.dp(10), k.dp(12));
            frame.addView(list, new FrameLayout.LayoutParams(MATCH, WRAP));
            scroll.addView(frame, new FrameLayout.LayoutParams(MATCH, WRAP));
            // selected background follows layout: re-aligned on first show, rotation and language change
            list.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> place(false));
        }

        void add(String id, String text, View.OnClickListener click) {
            LinearLayout row = k.hbox();
            row.setPadding(k.dp(14), 0, k.dp(8), 0);
            TextView t = k.line(text, 14, Kit.SUB, false);
            row.addView(t, k.lp(0, WRAP, 1f));
            k.tap(row, click);
            list.addView(row, k.lp(MATCH, k.dp(40), 0, 0, 0, 4));
            items.put(id, row);
            texts.put(id, t);
        }

        void sep() {
            list.addView(k.hair(), k.lp(MATCH, 1, 10, 4, 10, 8));
        }

        void select(final String id, final boolean animate) {
            on = id;
            for (Map.Entry<String, TextView> e : texts.entrySet()) {
                boolean sel = e.getKey().equals(id);
                e.getValue().setTextColor(sel ? Kit.ACCENT : Kit.SUB);
                e.getValue().setTypeface(sel ? Kit.MEDIUM : Kit.REGULAR);
            }
            place(animate);
        }

        private void place(boolean animate) {
            LinearLayout row = on == null ? null : items.get(on);
            if (row == null) {
                ink.setVisibility(View.INVISIBLE);
                return;
            }
            if (row.getHeight() == 0) return;
            float y = list.getTop() + row.getTop();
            boolean wasHidden = ink.getVisibility() != View.VISIBLE;
            // a weight change fires a layout pass; don't interrupt the sliding background if the target didn't change
            if (!wasHidden && y == inkY) return;
            inkY = y;
            ink.setVisibility(View.VISIBLE);
            ink.animate().cancel();
            if (animate && !wasHidden && Kit.motion()) ink.animate().translationY(y).setDuration(280).setInterpolator(Kit.STD).start();
            else ink.setTranslationY(y);
        }
    }

    private View buildPage(String pageId, JSONArray blocks) {
        ScrollView sc = new ScrollView(act);
        sc.setVerticalScrollBarEnabled(false);
        sc.setOverScrollMode(View.OVER_SCROLL_NEVER);
        Kit.noFocus(sc);
        LinearLayout body = k.vbox();
        body.setPadding(k.dp(20), k.dp(12), k.dp(20), k.dp(20));
        boolean first = true;
        for (int i = 0; blocks != null && i < blocks.length(); i++) {
            JSONObject b = blocks.optJSONObject(i);
            if (b == null) continue;
            String t = b.optString("t");
            switch (t) {
                case "group": {
                    String title = b.optString("title", "");
                    if (!title.isEmpty()) sectionLabel(body, title, first);
                    LinearLayout card = k.vbox();
                    JSONArray rs = b.optJSONArray("rows");
                    for (int j = 0; rs != null && j < rs.length(); j++) {
                        JSONObject r = rs.optJSONObject(j);
                        if (r == null) continue;
                        if (j > 0) card.addView(k.hair(), k.lp(MATCH, 1, 4, 0, 4, 0));
                        card.addView(buildRow(pageId, r), k.lp(MATCH, WRAP));
                    }
                    body.addView(card, k.lp(MATCH, WRAP, 0, title.isEmpty() && !first ? 12 : 0, 0, 0));
                    break;
                }
                case "section":
                    sectionLabel(body, b.optString("text"), first);
                    break;
                case "title":
                    body.addView(k.line(b.optString("text"), 20, Kit.TEXT, true), k.lp(MATCH, WRAP, 0, first ? 4 : 16, 0, 0));
                    break;
                case "para": {
                    boolean small = "muted".equals(b.optString("tone"));
                    TextView pt = k.para(b.optString("text"), small ? 12 : 13, Kit.tone(b.optString("tone"), Kit.SUB), 3);
                    body.addView(pt, k.lp(MATCH, WRAP, 0, first ? 0 : 8, 0, 0));
                    break;
                }
                case "info": {
                    TextView it = k.line(b.optString("text"), 12, Kit.MUTED, false);
                    slots.put(b.optString("id"), it);
                    body.addView(it, k.lp(MATCH, WRAP, 0, 8, 0, 0));
                    break;
                }
                case "people":
                    body.addView(buildPeople(b.optJSONArray("items")), k.lp(MATCH, WRAP));
                    break;
                case "tips":
                    buildTips(body, b.optJSONArray("items"));
                    break;
                case "sponsors":
                    body.addView(buildSponsors(b), k.lp(MATCH, WRAP));
                    break;
                default:
                    break;
            }
            first = false;
        }
        sc.addView(body, new FrameLayout.LayoutParams(MATCH, WRAP));
        return sc;
    }

    private void sectionLabel(LinearLayout body, String text, boolean first) {
        body.addView(k.line(text, 12, Kit.SUB, true), k.lp(MATCH, WRAP, 4, first ? 4 : 20, 0, 8));
    }

    private View buildRow(String pageId, JSONObject r) {
        LinearLayout row = k.hbox();
        row.setMinimumHeight(k.dp(56));
        row.setPadding(k.dp(4), k.dp(12), k.dp(4), k.dp(12));
        LinearLayout lab = k.vbox();
        lab.addView(k.line(r.optString("label"), 14, Kit.TEXT, false), k.lp(MATCH, WRAP));
        String desc = r.optString("desc", "");
        if (!desc.isEmpty()) {
            TextView d = k.para(desc, 12, Kit.SUB, 2);
            d.setMaxLines(3);
            d.setEllipsize(TextUtils.TruncateAt.END);
            lab.addView(d, k.lp(MATCH, WRAP, 0, 4, 0, 0));
        }
        row.addView(lab, k.lp(k.dp(labelW), WRAP, 0, 0, 16, 0));

        final Row m = new Row();
        m.key = r.optString("key");
        m.page = pageId;
        m.label = r.optString("label");
        m.type = r.optString("t");
        m.view = row;
        m.gfx = r.optBoolean("gfx", false);
        switch (m.type) {
            case "opt": {
                JSONArray opts = r.optJSONArray("opts");
                int n = opts == null ? 0 : opts.length();
                m.chips = new TextView[n];
                m.onLayer = new Drawable[n];
                m.anims = new ValueAnimator[n];
                HorizontalScrollView hs = new HorizontalScrollView(act);
                hs.setHorizontalScrollBarEnabled(false);
                hs.setOverScrollMode(View.OVER_SCROLL_NEVER);
                hs.setHorizontalFadingEdgeEnabled(true);
                hs.setFadingEdgeLength(k.dp(24));
                Kit.noFocus(hs);
                LinearLayout strip = k.hbox();
                for (int i = 0; i < n; i++) {
                    final int idx = i;
                    TextView c = k.line(opts.optString(i), 13, Kit.SUB, true);
                    c.setGravity(Gravity.CENTER);
                    c.setMinWidth(k.dp(48));
                    c.setPadding(k.dp(12), 0, k.dp(12), 0);
                    GradientDrawable on = k.round(Kit.ACCENT, 8);
                    on.setAlpha(0);
                    c.setBackground(new LayerDrawable(new Drawable[]{k.round(Kit.TRACK, 8), on}));
                    m.chips[i] = c;
                    m.onLayer[i] = on;
                    k.pressable(c, 8, v -> {
                        // some options confirm first, e.g. experimental modes
                        JSONObject ask = optAsk == null || m.value == idx ? null : optAsk.optJSONObject(m.key + ":" + idx);
                        if (ask != null) {
                            community.confirm(ask.optString("title"), ask.optString("text"), ask.optString("ok"), false, () -> {
                                paintChips(m, idx, true);
                                Ui.emit("opt:" + m.key + ":" + idx);
                            });
                            return;
                        }
                        if (m.value != idx) paintChips(m, idx, true);
                        Ui.emit("opt:" + m.key + ":" + idx);
                    });
                    strip.addView(c, k.lp(WRAP, k.dp(32), 0, 0, i < n - 1 ? 6 : 0, 0));
                }
                hs.addView(strip, new FrameLayout.LayoutParams(WRAP, WRAP));
                m.strip = hs;
                row.addView(hs, k.lp(0, WRAP, 1f));
                rows.put(m.key, m);
                break;
            }
            case "step": {
                m.min = r.optInt("min", 0);
                m.max = r.optInt("max", 10);
                m.mul = r.optInt("mul", 1);
                m.unit = r.optString("unit", "");
                LinearLayout box = k.hbox();
                box.addView(stepButton("\u2212", m, -1), k.lp(k.dp(36), k.dp(32)));
                m.val = k.line("", 15, Kit.TEXT, true);
                m.val.setGravity(Gravity.CENTER);
                box.addView(m.val, k.lp(k.dp(m.mul == 1 && m.unit.isEmpty() ? 48 : 60), WRAP));
                box.addView(stepButton("+", m, 1), k.lp(k.dp(36), k.dp(32)));
                row.addView(box, k.lp(0, WRAP, 1f));
                rows.put(m.key, m);
                break;
            }
            case "act": {
                JSONArray btns = r.optJSONArray("btns");
                for (int i = 0; btns != null && i < btns.length(); i++) {
                    JSONArray bt = btns.optJSONArray(i);
                    if (bt == null) continue;
                    final String tag = bt.optString(1);
                    TextView b = k.line(bt.optString(0), 13, Kit.TEXT, true);
                    b.setGravity(Gravity.CENTER);
                    b.setMinWidth(k.dp(64));
                    b.setPadding(k.dp(14), 0, k.dp(14), 0);
                    b.setBackground(k.round(Kit.TRACK, 8));
                    k.pressable(b, 8, v -> Ui.emit(tag));
                    row.addView(b, k.lp(WRAP, k.dp(32), 0, 0, 8, 0));
                }
                String info = r.optString("info", "");
                if (!info.isEmpty()) {
                    TextView it = k.line("", 13, Kit.SUB, false);
                    slots.put(info, it);
                    row.addView(it, k.lp(0, WRAP, 1f, 4, 0, 0, 0));
                }
                break;
            }
            default:
                break;
        }
        return row;
    }

    private View stepButton(String glyph, final Row m, final int delta) {
        TextView b = k.line(glyph, 16, Kit.TEXT, false);
        b.setGravity(Gravity.CENTER);
        b.setBackground(k.round(Kit.TRACK, 8));
        k.pressable(b, 8, v -> {
            int nv = m.value + delta;
            if (m.value >= 0 && nv >= m.min && nv <= m.max) paintStep(m, nv);
            Ui.emit("step:" + m.key + ":" + delta);
        });
        return b;
    }

    private View buildPeople(JSONArray items) {
        LinearLayout pair = k.hbox();
        pair.setGravity(Gravity.TOP);
        int n = items == null ? 0 : items.length();
        for (int i = 0; i < n; i++) {
            JSONObject p = items.optJSONObject(i);
            if (p == null) continue;
            LinearLayout card = k.vbox();
            card.setPadding(k.dp(16), k.dp(16), k.dp(16), k.dp(14));
            card.setBackground(k.round(Kit.CARD, 12, Kit.LINE));
            LinearLayout head = k.hbox();
            ImageView av = new ImageView(act);
            av.setScaleType(ImageView.ScaleType.CENTER_CROP);
            av.setBackground(Kit.oval(Kit.TRACK));
            av.setOutlineProvider(ViewOutlineProvider.BACKGROUND);
            av.setClipToOutline(true);
            Kit.noFocus(av);
            images.add(new Img(av, p.optString("img")));
            head.addView(av, k.lp(k.dp(48), k.dp(48)));
            LinearLayout names = k.vbox();
            names.addView(k.line(p.optString("name"), 16, Kit.TEXT, true), k.lp(MATCH, WRAP));
            names.addView(k.line(p.optString("role"), 12, Kit.MUTED, false), k.lp(MATCH, WRAP, 0, 5, 0, 0));
            head.addView(names, k.lp(0, WRAP, 1f, 14, 0, 0, 0));
            card.addView(head, k.lp(MATCH, WRAP));
            card.addView(k.para(p.optString("bio"), 13, Kit.SUB, 3), k.lp(MATCH, WRAP, 0, 12, 0, 0));
            HorizontalScrollView hs = new HorizontalScrollView(act);
            hs.setHorizontalScrollBarEnabled(false);
            hs.setOverScrollMode(View.OVER_SCROLL_NEVER);
            Kit.noFocus(hs);
            LinearLayout links = k.hbox();
            JSONArray ls = p.optJSONArray("links");
            for (int j = 0; ls != null && j < ls.length(); j++) {
                JSONObject l = ls.optJSONObject(j);
                if (l == null) continue;
                final String tag = l.optString("tag");
                LinearLayout chip = k.hbox();
                chip.setGravity(Gravity.CENTER);
                chip.setPadding(k.dp(12), 0, k.dp(14), 0);
                chip.setBackground(k.round(Kit.TRACK, 8));
                String icon = l.optString("icon", "");
                if (!icon.isEmpty()) {
                    ImageView iv = new ImageView(act);
                    iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
                    Kit.noFocus(iv);
                    images.add(new Img(iv, icon));
                    chip.addView(iv, k.lp(k.dp(16), k.dp(16), 0, 0, 8, 0));
                }
                chip.addView(k.line(l.optString("label"), 13, Kit.TEXT, true), k.lp(WRAP, WRAP));
                k.pressable(chip, 8, v -> Ui.emit(tag));
                links.addView(chip, k.lp(WRAP, k.dp(32), 0, 0, 8, 0));
            }
            hs.addView(links, new FrameLayout.LayoutParams(WRAP, WRAP));
            card.addView(hs, k.lp(MATCH, WRAP, 0, 14, 0, 0));
            pair.addView(card, k.lp(0, MATCH, 1f, i > 0 ? 6 : 0, 0, i < n - 1 ? 6 : 0, 0));
        }
        return pair;
    }

    // supporters: avatar list from the site's sponsors.json, same file as the web community and the site
    private View buildSponsors(JSONObject b) {
        final LinearLayout box = k.vbox();
        box.setPadding(k.dp(16), k.dp(14), k.dp(16), k.dp(14));
        box.setBackground(k.round(Kit.CARD, 12, Kit.LINE));
        String lead = b.optString("text", "");
        if (!lead.isEmpty()) box.addView(k.para(lead, 13, Kit.SUB, 3), k.lp(MATCH, WRAP));
        final LinearLayout grid = k.vbox();
        box.addView(grid, k.lp(MATCH, WRAP, 0, 12, 0, 0));
        final TextView state = k.line(b.optString("loading", "\u2026"), 12, Kit.MUTED, false);
        grid.addView(state, k.lp(MATCH, WRAP));
        final String empty = b.optString("empty", ""), failed = b.optString("failed", "");
        Pics.init(act);
        Net.POOL.execute(() -> {
            JSONArray list = null;
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(Net.SITE + "/sponsors.json").openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(15000);
                try (java.io.InputStream in = c.getInputStream()) {
                    java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                    list = new JSONObject(bo.toString("UTF-8")).optJSONArray("list");
                } finally {
                    c.disconnect();
                }
            } catch (Throwable ignored) {
            }
            final JSONArray got = list;
            Ui.MAIN.post(() -> paintSponsors(grid, state, got, empty, failed));
        });
        String tag = b.optString("tag", "");
        if (!tag.isEmpty()) {
            final String t = tag;
            LinearLayout chip = k.hbox();
            chip.setGravity(Gravity.CENTER);
            chip.setPadding(k.dp(14), 0, k.dp(16), 0);
            chip.setBackground(k.round(Kit.ACCENT, 8));
            ImageView ic = new ImageView(act);
            ic.setImageDrawable(Icons.get("tv", Kit.ON_ACCENT, k.density));
            Kit.noFocus(ic);
            chip.addView(ic, k.lp(k.dp(18), k.dp(18), 0, 0, 8, 0));
            chip.addView(k.line(b.optString("label"), 13, Kit.ON_ACCENT, true), k.lp(WRAP, WRAP));
            k.pressable(chip, 8, 0x1F000000, v -> Ui.emit(t));
            box.addView(chip, k.lp(WRAP, k.dp(36), 0, 14, 0, 0));
        }
        return box;
    }

    private void paintSponsors(LinearLayout grid, TextView state, JSONArray list, String empty, String failed) {
        if (list == null || list.length() == 0) {
            state.setText(list == null ? failed : empty);
            return;
        }
        grid.removeAllViews();
        java.util.List<JSONObject> a = new ArrayList<>();
        for (int i = 0; i < list.length(); i++) if (list.optJSONObject(i) != null) a.add(list.optJSONObject(i));
        java.util.Collections.sort(a, (x, y) -> x.optInt("months") != y.optInt("months") ? y.optInt("months") - x.optInt("months") : y.optString("last_seen").compareTo(x.optString("last_seen")));
        int per = 6;
        LinearLayout row = null;
        for (int i = 0; i < a.size(); i++) {
            JSONObject p = a.get(i);
            if (i % per == 0) {
                row = k.hbox();
                row.setGravity(Gravity.TOP);
                grid.addView(row, k.lp(MATCH, WRAP, 0, i == 0 ? 0 : 12, 0, 0));
            }
            LinearLayout cell = k.vbox();
            cell.setGravity(Gravity.CENTER_HORIZONTAL);
            ImageView av = new ImageView(act);
            av.setScaleType(ImageView.ScaleType.CENTER_CROP);
            av.setBackground(Kit.oval(Kit.TRACK));
            av.setOutlineProvider(ViewOutlineProvider.BACKGROUND);
            av.setClipToOutline(true);
            Kit.noFocus(av);
            cell.addView(av, k.lp(k.dp(40), k.dp(40)));
            Pics.load(av, p.optString("face"), k.dp(40));
            TextView nm = k.line(p.optString("name"), 11, Kit.SUB, false);
            nm.setGravity(Gravity.CENTER);
            cell.addView(nm, k.lp(MATCH, WRAP, 0, 6, 0, 0));
            row.addView(cell, k.lp(0, WRAP, 1f, i % per == 0 ? 0 : 6, 0, 0, 0));
        }
        int rest = a.size() % per;
        if (rest != 0) for (int i = rest; i < per; i++) row.addView(new View(act), k.lp(0, 1, 1f, 6, 0, 0, 0));
    }

    private void buildTips(LinearLayout body, JSONArray items) {
        for (int i = 0; items != null && i < items.length(); i++) {
            LinearLayout row = k.hbox();
            row.setGravity(Gravity.TOP);
            row.addView(k.line(String.valueOf(i + 1), 13, Kit.ACCENT, true), k.lp(k.dp(22), WRAP));
            row.addView(k.para(items.optString(i), 13, Kit.SUB, 3), k.lp(0, WRAP, 1f));
            body.addView(row, k.lp(MATCH, WRAP, 4, i > 0 ? 10 : 0, 0, 0));
        }
    }

    // ---------- state ----------

    void apply(JSONObject s, boolean initial) {
        JSONObject vals = s.optJSONObject("vals");
        if (vals != null) {
            Iterator<String> it = vals.keys();
            while (it.hasNext()) {
                String key = it.next();
                Row m = rows.get(key);
                if (m == null) continue;
                int v = vals.optInt(key, m.value);
                if (v == m.value) continue;
                if ("opt".equals(m.type)) paintChips(m, v, !initial && m.value >= 0);
                else paintStep(m, v);
            }
        }
        if (s.has("gfxOn")) {
            boolean on = s.optBoolean("gfxOn", true);
            if (on != gfxOn || initial) {
                gfxOn = on;
                for (Row m : rows.values()) {
                    if (!m.gfx) continue;
                    if (initial) m.view.setAlpha(on ? 1f : 0.4f);
                    else Kit.alphaTo(m.view, on ? 1f : 0.4f, 160, Kit.STD);
                }
            }
        }
        JSONObject ph = s.optJSONObject("phase");
        if (ph != null) {
            setText(phaseText, ph.optString("text"));
            int c = Kit.tone(ph.optString("tone"), Kit.ACCENT);
            if (c != dotColor) {
                dotColor = c;
                dot.setBackground(Kit.oval(c));
            }
        }
        JSONObject pl = s.optJSONObject("play");
        if (pl != null) {
            setText(play, pl.optString("text"));
            String tone = pl.optString("tone", "accent");
            if (!tone.equals(playTone)) {
                playTone = tone;
                boolean red = "red".equals(tone);
                play.setBackground(k.round(red ? Kit.RED : Kit.ACCENT, 10));
                play.setTextColor(red ? 0xFFFFFFFF : Kit.ON_ACCENT);
            }
            play.setAlpha(pl.optBoolean("on", true) ? 1f : 0.4f);
        }
        JSONObject bn = s.optJSONObject("banner");
        if (bn != null) applyBanner(bn, initial);
        JSONObject txt = s.optJSONObject("txt");
        if (txt != null) {
            Iterator<String> it = txt.keys();
            while (it.hasNext()) {
                String id = it.next();
                TextView tv = slots.get(id);
                if (tv != null) setText(tv, txt.optString(id));
            }
        }
        JSONObject b = s.optJSONObject("ball");
        if (b != null && !initial) ball.setLook((float) b.optDouble("idle", ball.idle), b.optBoolean("concealed", ball.concealed));
        String t = s.optString("tab", "");
        if (!t.isEmpty() && !t.equals(tab)) showTab(t, !initial);
        if (s.has("inMatch")) inMatch = s.optBoolean("inMatch");
        if (s.has("optAsk")) optAsk = s.optJSONObject("optAsk");
        if (s.has("keymap")) {
            keymap = s.optJSONObject("keymap");
            if (keymapWait != null) keymapWait.run();
        }
        if (s.has("gun")) {
            gun = s.optJSONObject("gun");
            Runnable r = gunWait;
            gunWait = null;
            if (r != null) r.run();
        }
        JSONObject nt = s.optJSONObject("notice");
        if (nt != null) applyNotice(nt, initial);
        if (s.has("community") && !s.optBoolean("community")) closeCommunity();
        if (s.has("logId") || s.has("logErr")) community.onLog(s.optString("logId", ""), s.optString("logErr", ""));
        String tt = s.optString("toast", "");
        if (!tt.isEmpty()) toast(tt);
        if (s.has("panel")) setPanel(s.optBoolean("panel"));
        if (s.optBoolean("openCommunity")) openCommunity(null);
        if (s.optBoolean("imgs", false)) loadImages();
    }

    private void applyNotice(JSONObject nt, boolean initial) {
        int id = nt.optInt("id", 0);
        if (id <= 0) return;
        noticeId = id;
        noticeTime = nt.optString("time", "");
        noticeText = nt.optString("text", "");
        noticeUnread = nt.optBoolean("unread", false);
        bell.setDot(noticeUnread, !initial);
        if (noticeUnread && nt.optBoolean("popup", false)) notice.show(noticeId, noticeTime, noticeText);
    }

    void noticeRead(int id) {
        if (id != noticeId) return;
        noticeUnread = false;
        bell.setDot(false, true);
    }

    // ---------- community ----------

    boolean inMatch() {
        return inMatch;
    }

    void openCommunity(String section) {
        if (communitySpec == null) return;
        if (inMatch) {
            toast(label("communityInMatch", "Back in the lobby, the community opens."));
            return;
        }
        if (!community.isOpen()) {
            setFocusable(true);
            swapNav(mainNav, commNav);
            for (View pv : pages.values()) {
                pv.animate().cancel();
                pv.setVisibility(View.GONE);
            }
            community.host.setVisibility(View.VISIBLE);
            showFoot(false);
        }
        community.enter(section);
    }

    void closeCommunity() {
        if (!community.isOpen()) return;
        community.exit();
        setFocusable(false);
        swapNav(commNav, mainNav);
        community.host.setVisibility(View.GONE);
        View pv = pages.get(tab);
        if (pv != null) {
            pv.setVisibility(View.VISIBLE);
            if (Kit.motion()) {
                pv.setAlpha(0f);
                pv.animate().alpha(1f).setDuration(200).setInterpolator(Kit.ENTER).withLayer().start();
            }
        }
        showFoot(true);
        mainNav.select(tab, false);
        liftPanel(0);
    }

    void markCommunityNav(String sec) {
        if (commNav != null) commNav.select(sec, true);
    }

    // rail swap: old fades out in 90ms, new fades in over 210ms with a slight scale (MD3 fade through)
    private void swapNav(final NavColumn from, final NavColumn to) {
        if (from == null || to == null) return;
        from.scroll.animate().cancel();
        to.scroll.animate().cancel();
        if (!Kit.motion()) {
            from.scroll.setVisibility(View.GONE);
            to.scroll.setVisibility(View.VISIBLE);
            to.scroll.setAlpha(1f);
            return;
        }
        from.scroll.animate().alpha(0f).setDuration(90).setInterpolator(Kit.EXIT).withEndAction(() -> {
            from.scroll.setVisibility(View.GONE);
            from.scroll.setAlpha(1f);
            to.scroll.setVisibility(View.VISIBLE);
            to.scroll.setAlpha(0f);
            to.scroll.setScaleX(0.96f);
            to.scroll.setScaleY(0.96f);
            to.scroll.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(210).setInterpolator(Kit.ENTER).start();
        }).start();
    }

    // hide the bottom Start bar in the community to give content more height
    private void showFoot(boolean show) {
        if (foot == null) return;
        foot.setVisibility(show ? View.VISIBLE : View.GONE);
        footHair.setVisibility(show ? View.VISIBLE : View.GONE);
    }

    // the panel keeps focus away from the game by default; the community allows it so inputs can open the keyboard
    private void setFocusable(boolean on) {
        int mode = on ? ViewGroup.FOCUS_AFTER_DESCENDANTS : ViewGroup.FOCUS_BLOCK_DESCENDANTS;
        panel.setDescendantFocusability(mode);
        sheet.setDescendantFocusability(mode);
        layerRoot.setDescendantFocusability(mode);
        body.setDescendantFocusability(mode);
        holder.setDescendantFocusability(mode);
    }

    // lift the panel by extra px when the keyboard shows, 0 puts it back; duration and curve follow the system IME animation
    void liftPanel(float extra) {
        liftPanel(extra, 220, Kit.STD);
    }

    void liftPanel(float extra, long ms, android.view.animation.Interpolator ip) {
        float target = offY - Math.max(0, extra);
        if (Math.abs(target - liftY) < 1) return;
        liftY = target;
        panel.animate().cancel();
        if (Kit.motion() && panelShown) panel.animate().translationY(liftY).setDuration(ms).setInterpolator(ip).start();
        else panel.setTranslationY(liftY);
    }

    float restY() {
        return offY;
    }

    void setMailCount(int n) {
        if (mailBadge == null) return;
        mailBadge.setVisibility(n > 0 ? View.VISIBLE : View.GONE);
        mailBadge.setText(n > 99 ? "99+" : String.valueOf(n));
    }

    // current graphics page settings, shared as a config card
    JSONObject configSnapshot() {
        JSONObject cfg = new JSONObject(), names = new JSONObject();
        try {
            for (Row m : rows.values()) {
                if (!"gfx".equals(m.page) || m.value < 0) continue;
                cfg.put(m.key, m.value);
                String val = "opt".equals(m.type) && m.chips != null && m.value < m.chips.length ? m.chips[m.value].getText().toString() : m.fmt(m.value);
                names.put(m.key, m.label + "  " + val);
            }
            JSONObject o = new JSONObject();
            o.put("cfg", cfg);
            o.put("names", names);
            return o;
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    // apply someone's config: only settings this panel has, out-of-range values skipped; the script does the real change
    int applyConfig(JSONObject cfg) {
        JSONObject ok = new JSONObject();
        Iterator<String> it = cfg.keys();
        while (it.hasNext()) {
            String key = it.next();
            Row m = rows.get(key);
            if (m == null || !"gfx".equals(m.page)) continue;
            int v = cfg.optInt(key, -1);
            boolean fits = "opt".equals(m.type) ? v >= 0 && m.chips != null && v < m.chips.length : v >= m.min && v <= m.max;
            if (!fits) continue;
            try {
                ok.put(key, v);
            } catch (Exception ignored) {
            }
        }
        if (ok.length() > 0) Ui.emit("cfg:" + ok);
        return ok.length();
    }

    // keymap files are read and written by the script, the panel only passes them on
    void requestKeymap(Runnable done) {
        keymap = null;
        keymapWait = done;
        Ui.emit("km:snap");
    }

    void applyKeymap(String data) {
        Ui.emit("km:apply:" + data);
    }

    void restoreKeymap() {
        Ui.emit("km:restore");
    }

    // guns are read/written in the save by the script, results come back in state.gun
    void requestGun(String cmd, Runnable done) {
        gun = null;
        gunWait = done;
        Ui.emit("gun:" + cmd);
    }

    void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == Community.PICK_REQUEST) Community.onPicked(resultCode, data);
    }

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (!panelShown || panel == null) return;
            community.tick();
            panel.postDelayed(this, 30000);
        }
    };

    // the panel's own snackbar: one at a time, newer replaces older
    void toast(String text) {
        if (text == null || text.isEmpty()) return;
        if (toastView == null) {
            toastView = k.text("", 13.5f, Kit.TEXT, false);
            toastView.setGravity(Gravity.CENTER);
            toastView.setMaxLines(3);
            toastView.setPadding(k.dp(16), k.dp(11), k.dp(16), k.dp(11));
            toastView.setBackground(k.round(0xF22B3036, 10));
            toastView.setElevation(k.dp(50));
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(WRAP, WRAP, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
            lp.bottomMargin = k.dp(28);
            DisplayMetrics m = act.getResources().getDisplayMetrics();
            toastView.setMaxWidth(Math.min(m.widthPixels - k.dp(48), k.dp(460)));
            decor.addView(toastView, lp);
            toastView.setAlpha(0f);
        }
        toastView.removeCallbacks(toastHide);
        toastView.setText(text);
        toastView.bringToFront();
        toastView.animate().cancel();
        if (Kit.motion()) {
            if (toastView.getAlpha() < 0.5f) toastView.setTranslationY(k.dp(10));
            toastView.animate().alpha(1f).translationY(0).setDuration(220).setInterpolator(Kit.ENTER).start();
        } else {
            toastView.setAlpha(1f);
            toastView.setTranslationY(0);
        }
        toastView.postDelayed(toastHide, Math.min(4200, 1800 + text.length() * 60L));
    }

    private void hideToast() {
        if (toastView == null) return;
        if (Kit.motion()) toastView.animate().alpha(0f).translationY(k.dp(6)).setDuration(160).setInterpolator(Kit.EXIT).start();
        else toastView.setAlpha(0f);
    }

    private void applyBanner(JSONObject bn, boolean initial) {
        boolean show = bn.optBoolean("show", false);
        banner.setVisibility(show ? View.VISIBLE : View.GONE);
        if (!show) return;
        setText(bannerText, bn.optString("text"));
        int c = Kit.tone(bn.optString("tone"), Kit.ACCENT);
        if (c != bannerColor) {
            bannerColor = c;
            bannerFill.setBackground(k.round(c, 2));
        }
        float f = Math.max(0, Math.min(100, bn.optInt("pct", 0))) / 100f;
        if (initial || !Kit.motion()) bannerFill.setScaleX(f);
        else bannerFill.animate().scaleX(f).setDuration(200).setInterpolator(Kit.STD).start();
    }

    private static void setText(TextView tv, String s) {
        if (!TextUtils.equals(tv.getText(), s)) tv.setText(s);
    }

    private void paintChips(Row m, int v, boolean animate) {
        for (int i = 0; i < m.chips.length; i++) {
            boolean on = i == v;
            final Drawable d = m.onLayer[i];
            int target = on ? 255 : 0;
            if (m.anims[i] != null) {
                m.anims[i].cancel();
                m.anims[i] = null;
            }
            if (animate && Kit.motion() && d.getAlpha() != target) {
                ValueAnimator a = ValueAnimator.ofInt(d.getAlpha(), target);
                a.setDuration(160);
                a.setInterpolator(Kit.STD);
                a.addUpdateListener(an -> d.setAlpha((Integer) an.getAnimatedValue()));
                m.anims[i] = a;
                a.start();
            } else {
                d.setAlpha(target);
            }
            m.chips[i].setTextColor(on ? Kit.ON_ACCENT : Kit.SUB);
        }
        m.value = v;
        if (!animate && v >= 0 && v < m.chips.length) {
            final View c = m.chips[v];
            final HorizontalScrollView hs = m.strip;
            hs.post(() -> {
                int w = hs.getWidth();
                if (w > 0 && c.getRight() > hs.getScrollX() + w) hs.scrollTo(c.getRight() - w + k.dp(4), 0);
            });
        }
    }

    private void paintStep(Row m, int v) {
        m.value = v;
        setText(m.val, m.fmt(v));
    }

    void showTab(String id, boolean animate) {
        if (navOrder.isEmpty()) return;
        if (!pages.containsKey(id)) id = navOrder.get(0);
        String prev = tab;
        tab = id;
        for (Map.Entry<String, View> e : pages.entrySet()) {
            View pv = e.getValue();
            if (!e.getKey().equals(id)) {
                pv.animate().cancel();
                pv.setVisibility(View.GONE);
                continue;
            }
            if (pv.getVisibility() == View.VISIBLE) continue;
            pv.setVisibility(View.VISIBLE);
            if (animate && prev != null && Kit.motion()) {
                pv.setAlpha(0f);
                pv.setTranslationY(k.dp(8));
                pv.animate().alpha(1f).translationY(0).setDuration(200).setInterpolator(Kit.ENTER).withLayer().start();
            } else {
                pv.setAlpha(1f);
                pv.setTranslationY(0);
            }
        }
        if (community.isOpen()) {
            for (View pv : pages.values()) pv.setVisibility(View.GONE);
            return;
        }
        mainNav.select(id, animate);
    }

    void togglePanel() {
        setPanel(!panelShown);
    }

    void setPanel(boolean show) {
        if (show == panelShown) return;
        panelShown = show;
        final int token = ++panelToken;
        panel.animate().cancel();
        if (show) {
            panel.setVisibility(View.VISIBLE);
            panel.bringToFront();
            if (Kit.motion()) {
                panel.setAlpha(0f);
                panel.setScaleX(0.96f);
                panel.setScaleY(0.96f);
                panel.setTranslationX(offX);
                panel.setTranslationY(offY + k.dp(10));
                panel.animate().alpha(1f).scaleX(1f).scaleY(1f).translationY(offY)
                        .setDuration(260).setInterpolator(Kit.ENTER).withLayer().start();
            } else {
                panel.setAlpha(1f);
                panel.setScaleX(1f);
                panel.setScaleY(1f);
                panel.setTranslationX(offX);
                panel.setTranslationY(offY);
            }
        } else {
            Runnable done = () -> {
                if (token != panelToken || panelShown) return;
                panel.setVisibility(View.GONE);
            };
            if (Kit.motion()) {
                panel.animate().alpha(0f).scaleX(0.97f).scaleY(0.97f).translationY(offY + k.dp(6))
                        .setDuration(160).setInterpolator(Kit.EXIT).withLayer().withEndAction(done).start();
            } else {
                done.run();
            }
        }
        if (show) {
            ball.bringToFront();
            ball.pin();
            panel.removeCallbacks(tick);
            panel.postDelayed(tick, 1500);
        } else {
            ball.unpin();
            panel.removeCallbacks(tick);
            if (community.isOpen()) community.hideKeyboard();
        }
        Ui.emit(show ? "panel:1" : "panel:0");
    }

    void setOverlayVisible(boolean visible) {
        if (!visible) {
            setPanel(false);
            ball.setVisibility(View.GONE);
        } else {
            ball.setVisibility(View.VISIBLE);
        }
    }

    // ---------- images ----------

    private void loadBall() {
        Bitmap bmp = null;
        String file = spec.optString("ballFile", "");
        try {
            if (!file.isEmpty() && new File(file).isFile()) bmp = BitmapFactory.decodeFile(file);
        } catch (Throwable ignored) {
        }
        if (bmp == null) {
            String b64 = spec.optString("ballB64", "");
            if (!b64.isEmpty()) {
                byte[] raw = Base64.decode(b64, Base64.DEFAULT);
                bmp = BitmapFactory.decodeByteArray(raw, 0, raw.length);
            }
        }
        if (bmp != null) ball.setImageBitmap(bmp);
    }

    private void loadImages() {
        final List<Img> list = new ArrayList<>(images);
        if (list.isEmpty()) return;
        Thread th = new Thread(() -> {
            for (final Img im : list) {
                try {
                    if (im.path.isEmpty() || !new File(im.path).isFile()) continue;
                    final Bitmap b = BitmapFactory.decodeFile(im.path);
                    if (b != null) Ui.MAIN.post(() -> im.view.setImageBitmap(b));
                } catch (Throwable ignored) {
                }
            }
        }, "wzm-ui-img");
        th.setDaemon(true);
        th.start();
    }

    // Dragging the header moves the panel; the offset is kept for the next open.
    private final class PanelDrag implements View.OnTouchListener {
        private float x0, y0, tx0, ty0;

        @SuppressLint("ClickableViewAccessibility")
        @Override
        public boolean onTouch(View v, MotionEvent ev) {
            switch (ev.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    x0 = ev.getRawX();
                    y0 = ev.getRawY();
                    tx0 = panel.getTranslationX();
                    ty0 = panel.getTranslationY();
                    return true;
                case MotionEvent.ACTION_MOVE: {
                    int keep = k.dp(120);
                    offX = Math.max(keep - panel.getLeft() - panel.getWidth(),
                            Math.min(decor.getWidth() - keep - panel.getLeft(), tx0 + ev.getRawX() - x0));
                    offY = Math.max(-panel.getTop(),
                            Math.min(decor.getHeight() - k.dp(54) - panel.getTop(), ty0 + ev.getRawY() - y0));
                    panel.setTranslationX(offX);
                    panel.setTranslationY(offY);
                    return true;
                }
                default:
                    return true;
            }
        }
    }
}
