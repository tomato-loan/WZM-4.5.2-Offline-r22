package wzm.ui;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.text.Editable;
import android.text.Spannable;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.TextWatcher;
import android.text.style.ReplacementSpan;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.widget.AbsListView;
import android.widget.BaseAdapter;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.GridView;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static wzm.ui.Kit.MATCH;
import static wzm.ui.Kit.WRAP;

// Levels, points, check-in, stickers. The server owns every number, this only displays them
final class Grow {
    private Grow() {
    }

    // level colors: gray to amber to red, same as the web
    private static final int[] LV = {0xFF7D848C, 0xFF959CA4, 0xFFB2A57F, 0xFFCBAD62, 0xFFE9B949, 0xFFECA240, 0xFFEE8B3B, 0xFFEC723A, 0xFFE5583D, 0xFFE5484D};

    static TextView lvTag(Kit k, int lv, boolean big) {
        lv = Math.max(1, Math.min(10, lv));
        int col = LV[lv - 1];
        TextView t = k.line("Lv" + lv, big ? 12 : 10, col, true);
        t.setTypeface(android.graphics.Typeface.create(Kit.MEDIUM, android.graphics.Typeface.ITALIC));
        t.setGravity(Gravity.CENTER);
        t.setPadding(k.dp(big ? 7 : 5), 0, k.dp(big ? 7 : 5), 0);
        t.setBackground(k.round((col & 0x00FFFFFF) | 0x1F000000, 4, col));
        t.setLayoutParams(k.lp(WRAP, k.dp(big ? 20 : 16), 6, 0, 0, 0));
        return t;
    }

    static void addLv(Kit k, LinearLayout nameRow, JSONObject u) {
        if (u != null && u.optInt("id") > 0 && u.optInt("lv") > 0) nameRow.addView(lvTag(k, u.optInt("lv"), false));
    }

    // ---------- stickers: [s:id] in text ----------

    static final Pattern CODE = Pattern.compile("\\[s:(\\d{1,9})\\]");

    static final int THUMB_PX = 96, BIG_PX = 320;

    static String url(int id, boolean thumb) {
        return "/uploads/sticker/" + id + (thumb ? "_s" : "") + ".webp";
    }

    static String plain(String s) {
        return s == null ? "" : CODE.matcher(s).replaceAll(Str.t("[贴纸]", "[sticker]"));
    }

    static String strip(String s) {
        return s == null ? "" : CODE.matcher(s).replaceAll("");
    }

    // stickers alone (max 4) are enlarged, inline ones match the text height
    static void set(TextView tv, String text) {
        tv.setText(spanned(tv, text == null ? "" : text));
    }

    static CharSequence spanned(TextView tv, String s) {
        Matcher m = CODE.matcher(s);
        int n = 0;
        while (m.find()) n++;
        if (n == 0) return s;
        boolean only = n <= 4 && strip(s).trim().isEmpty();
        float d = tv.getResources().getDisplayMetrics().density;
        int px = only ? Math.round(72 * d) : Math.round(tv.getTextSize() * 1.8f);
        SpannableStringBuilder sb = new SpannableStringBuilder(s);
        m.reset();
        while (m.find()) sb.setSpan(new Sticker(tv, Integer.parseInt(m.group(1)), px, only ? Math.round(6 * d) : Math.round(d)), m.start(), m.end(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return sb;
    }

    static final class Sticker extends ReplacementSpan {
        private final WeakReference<TextView> owner;
        private final int size, gap;
        private Bitmap bmp;
        private final RectF box = new RectF();
        private static final Paint PH = new Paint(Paint.ANTI_ALIAS_FLAG);
        private static final Paint IMG = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);

        static {
            PH.setColor(Kit.TRACK);
        }

        Sticker(TextView tv, int id, int size, int gap) {
            this.owner = new WeakReference<>(tv);
            this.size = size;
            this.gap = gap;
            final boolean thumb = size <= 120;
            Pics.bitmap(url(id, thumb), thumb ? THUMB_PX : BIG_PX, b -> {
                bmp = b;
                TextView v = owner.get();
                if (v == null) return;
                // EditText caches layout per paragraph, invalidate alone won't redraw; re-set the span to dirty that paragraph
                CharSequence t = v.getText();
                if (t instanceof Spannable) {
                    Spannable sp = (Spannable) t;
                    int a = sp.getSpanStart(this), e = sp.getSpanEnd(this);
                    if (a >= 0) {
                        sp.removeSpan(this);
                        sp.setSpan(this, a, e, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                        return;
                    }
                }
                v.invalidate();
            });
        }

        @Override
        public int getSize(Paint p, CharSequence t, int start, int end, Paint.FontMetricsInt fm) {
            if (fm != null) {
                Paint.FontMetricsInt pf = p.getFontMetricsInt();
                int mid = (pf.ascent + pf.descent) / 2;
                fm.ascent = fm.top = Math.min(pf.ascent, mid - size / 2);
                fm.descent = fm.bottom = Math.max(pf.descent, mid + size - size / 2);
            }
            return size + gap * 2;
        }

        @Override
        public void draw(Canvas c, CharSequence t, int start, int end, float x, int top, int y, int bottom, Paint p) {
            Paint.FontMetricsInt pf = p.getFontMetricsInt();
            float mid = y + (pf.ascent + pf.descent) / 2f;
            box.set(x + gap, mid - size / 2f, x + gap + size, mid + size / 2f);
            if (bmp == null) {
                c.drawRoundRect(box, size / 6f, size / 6f, PH);
                return;
            }
            float s = Math.min(box.width() / bmp.getWidth(), box.height() / bmp.getHeight());
            float w = bmp.getWidth() * s, h = bmp.getHeight() * s;
            RectF dst = new RectF(box.centerX() - w / 2, box.centerY() - h / 2, box.centerX() + w / 2, box.centerY() + h / 2);
            c.drawBitmap(bmp, null, dst, IMG);
        }
    }

    // short codes in the input render as small images, recolored on edit
    static void watch(final EditText e) {
        e.addTextChangedListener(new TextWatcher() {
            private boolean busy;

            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {
            }

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {
            }

            @Override
            public void afterTextChanged(Editable s) {
                if (busy) return;
                busy = true;
                for (Sticker sp : s.getSpans(0, s.length(), Sticker.class)) {
                    int a = s.getSpanStart(sp), b = s.getSpanEnd(sp);
                    if (a < 0 || !CODE.matcher(s.subSequence(a, b)).matches()) s.removeSpan(sp);
                }
                Matcher m = CODE.matcher(s);
                int px = Math.round(e.getTextSize() * 1.6f);
                while (m.find()) {
                    if (s.getSpans(m.start(), m.end(), Sticker.class).length > 0) continue;
                    s.setSpan(new Sticker(e, Integer.parseInt(m.group(1)), px, 1), m.start(), m.end(), Spannable.SPAN_EXCLUSIVE_EXCLUSIVE);
                }
                busy = false;
            }
        });
    }

    // ---------- sticker panel (Bilibili style: grid on top, pack switcher at the bottom, store on the far right) ----------

    static JSONArray mine;

    static List<Integer> recent() {
        List<Integer> out = new ArrayList<>();
        String s = Net.prefs() == null ? "" : Net.prefs().getString("stk_recent", "");
        for (String p : s.split(",")) {
            try {
                if (!p.isEmpty()) out.add(Integer.parseInt(p));
            } catch (Exception ignored) {
            }
        }
        return out;
    }

    static void pushRecent(int id) {
        List<Integer> r = recent();
        r.remove(Integer.valueOf(id));
        r.add(0, id);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < r.size() && i < 16; i++) sb.append(i > 0 ? "," : "").append(r.get(i));
        if (Net.prefs() != null) Net.prefs().edit().putString("stk_recent", sb.toString()).apply();
    }

    static final class Panel {
        final LinearLayout view;
        final FrameLayout button;
        private final Community c;
        private final EditText et;
        private final GridView grid;
        private final LinearLayout tabs;
        private final TextView hint;
        private final List<Integer> ids = new ArrayList<>();
        private int cur = -1;
        private boolean loaded;
        private final FrameLayout area;
        private static final int GRID_H = 128;

        Panel(final Community c, final EditText et) {
            this.c = c;
            this.et = et;
            Kit k = c.k;
            view = k.vbox();
            view.setBackground(k.round(Kit.CARD, 10, Kit.LINE));
            view.setVisibility(View.GONE);
            FrameLayout area = new FrameLayout(c.act);
            grid = new GridView(c.act);
            grid.setColumnWidth(k.dp(52));
            grid.setNumColumns(GridView.AUTO_FIT);
            grid.setStretchMode(GridView.STRETCH_COLUMN_WIDTH);
            grid.setVerticalSpacing(k.dp(4));
            grid.setHorizontalSpacing(k.dp(4));
            grid.setPadding(k.dp(8), k.dp(8), k.dp(8), k.dp(8));
            grid.setClipToPadding(false);
            grid.setSelector(new android.graphics.drawable.ColorDrawable(0));
            grid.setVerticalScrollBarEnabled(false);
            grid.setOverScrollMode(View.OVER_SCROLL_NEVER);
            grid.setNestedScrollingEnabled(true);
            Kit.noFocus(grid);
            // parent is a ScrollView, keep it from stealing drags on the grid
            grid.setOnTouchListener((v, ev) -> {
                int a = ev.getActionMasked();
                v.getParent().requestDisallowInterceptTouchEvent(a != android.view.MotionEvent.ACTION_UP && a != android.view.MotionEvent.ACTION_CANCEL);
                return false;
            });
            grid.setAdapter(new Adapter());
            area.addView(grid, new FrameLayout.LayoutParams(MATCH, MATCH));
            hint = k.line("", 13, Kit.MUTED, false);
            hint.setGravity(Gravity.CENTER);
            area.addView(hint, new FrameLayout.LayoutParams(MATCH, MATCH));
            this.area = area;
            view.addView(area, k.lp(MATCH, k.dp(GRID_H)));
            view.addView(k.hair(), k.lp(MATCH, 1));
            HorizontalScrollView hs = new HorizontalScrollView(c.act);
            hs.setHorizontalScrollBarEnabled(false);
            hs.setOverScrollMode(View.OVER_SCROLL_NEVER);
            Kit.noFocus(hs);
            tabs = k.hbox();
            tabs.setPadding(k.dp(6), k.dp(4), k.dp(6), k.dp(4));
            hs.addView(tabs, new FrameLayout.LayoutParams(WRAP, WRAP));
            view.addView(hs, k.lp(MATCH, WRAP));
            button = c.w.iconBtn("smile", Kit.SUB, v -> toggle());
        }

        boolean open() {
            return view.getVisibility() == View.VISIBLE;
        }

        void toggle() {
            if (open()) {
                view.setVisibility(View.GONE);
                tint(Kit.SUB);
                return;
            }
            c.hideKeyboard();
            view.setVisibility(View.VISIBLE);
            tint(Kit.ACCENT);
            if (Kit.motion()) {
                view.setAlpha(0f);
                view.setTranslationY(c.k.dp(8));
                view.animate().alpha(1f).translationY(0).setDuration(200).setInterpolator(Kit.ENTER).start();
            }
            if (!loaded || mine == null) load();
        }

        private void tint(int col) {
            ImageView iv = (ImageView) button.getChildAt(0);
            iv.setImageDrawable(Icons.get("smile", col, c.k.density));
        }

        private void load() {
            hint.setText(Str.t("加载中\u2026", "Loading\u2026"));
            hint.setVisibility(View.VISIBLE);
            Net.get("/stickers/mine", new Net.Done() {
                @Override
                public void ok(Object d) {
                    mine = Net.arr(d);
                    loaded = true;
                    if (cur == -1 && recentOwned().isEmpty() && mine.length() > 0) cur = mine.optJSONObject(0).optInt("id");
                    paintTabs();
                    paintGrid();
                }

                @Override
                public void fail(String msg, String code) {
                    hint.setText(msg);
                }
            });
        }

        private List<Integer> recentOwned() {
            List<Integer> own = new ArrayList<>();
            for (int i = 0; mine != null && i < mine.length(); i++) {
                JSONArray it = mine.optJSONObject(i).optJSONArray("items");
                for (int j = 0; it != null && j < it.length(); j++) own.add(it.optJSONObject(j).optInt("id"));
            }
            List<Integer> out = new ArrayList<>();
            for (Integer id : recent()) if (own.contains(id)) out.add(id);
            return out;
        }

        private void paintTabs() {
            Kit k = c.k;
            tabs.removeAllViews();
            tabs.addView(tab(-1, null), k.lp(k.dp(44), k.dp(34)));
            for (int i = 0; mine != null && i < mine.length(); i++) {
                JSONObject p = mine.optJSONObject(i);
                tabs.addView(tab(p.optInt("id"), p.optString("cover")), k.lp(k.dp(44), k.dp(34), 4, 0, 0, 0));
            }
            FrameLayout shop = new FrameLayout(c.act);
            shop.addView(c.w.icon("plus", Kit.SUB, 18), new FrameLayout.LayoutParams(k.dp(18), k.dp(18), Gravity.CENTER));
            k.pressable(shop, 8, v -> c.push(new Shop(c)));
            tabs.addView(shop, k.lp(k.dp(44), k.dp(34), 4, 0, 0, 0));
        }

        private View tab(final int id, String cover) {
            Kit k = c.k;
            FrameLayout f = new FrameLayout(c.act);
            if (id == cur) f.setBackground(k.round(Kit.TRACK, 8));
            if (cover == null) {
                f.addView(c.w.icon("clock", id == cur ? Kit.TEXT : Kit.SUB, 18), new FrameLayout.LayoutParams(k.dp(18), k.dp(18), Gravity.CENTER));
            } else {
                final ImageView iv = new ImageView(c.act);
                iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
                Kit.noFocus(iv);
                f.addView(iv, new FrameLayout.LayoutParams(k.dp(26), k.dp(26), Gravity.CENTER));
                if (!cover.isEmpty()) Pics.bitmap(cover, k.dp(26), iv::setImageBitmap);
            }
            k.pressable(f, 8, v -> {
                if (cur == id) return;
                cur = id;
                paintTabs();
                paintGrid();
            });
            return f;
        }

        private void paintGrid() {
            ids.clear();
            if (cur == -1) ids.addAll(recentOwned());
            else for (int i = 0; mine != null && i < mine.length(); i++) {
                JSONObject p = mine.optJSONObject(i);
                if (p.optInt("id") != cur) continue;
                JSONArray it = p.optJSONArray("items");
                for (int j = 0; it != null && j < it.length(); j++) ids.add(it.optJSONObject(j).optInt("id"));
            }
            ((BaseAdapter) grid.getAdapter()).notifyDataSetChanged();
            grid.setSelection(0);
            boolean none = mine == null || mine.length() == 0;
            hint.setText(none ? Str.t("还没有贴纸包", "No sticker packs yet") : Str.t("还没用过贴纸", "No recent stickers"));
            hint.setVisibility(ids.isEmpty() ? View.VISIBLE : View.GONE);
            area.getLayoutParams().height = c.k.dp(ids.isEmpty() ? 44 : GRID_H);
            area.requestLayout();
        }

        private void insert(int id) {
            String code = "[s:" + id + "]";
            Editable e = et.getText();
            int s = Math.max(0, et.getSelectionStart()), end = Math.max(s, et.getSelectionEnd());
            e.replace(s, end, code);
            pushRecent(id);
        }

        private final class Adapter extends BaseAdapter {
            @Override
            public int getCount() {
                return ids.size();
            }

            @Override
            public Object getItem(int i) {
                return ids.get(i);
            }

            @Override
            public long getItemId(int i) {
                return ids.get(i);
            }

            @Override
            public View getView(int i, View convert, ViewGroup parent) {
                Kit k = c.k;
                FrameLayout f;
                ImageView iv;
                if (convert instanceof FrameLayout) {
                    f = (FrameLayout) convert;
                    iv = (ImageView) f.getChildAt(0);
                } else {
                    f = new FrameLayout(c.act);
                    f.setLayoutParams(new AbsListView.LayoutParams(MATCH, k.dp(52)));
                    iv = new ImageView(c.act);
                    iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
                    Kit.noFocus(iv);
                    f.addView(iv, new FrameLayout.LayoutParams(k.dp(42), k.dp(42), Gravity.CENTER));
                }
                final int id = ids.get(i);
                final ImageView target = iv;
                iv.setTag(id);
                iv.setImageDrawable(null);
                Pics.bitmap(url(id, true), THUMB_PX, b -> {
                    if (Integer.valueOf(id).equals(target.getTag())) target.setImageBitmap(b);
                });
                if (f.getForeground() == null) {
                    android.graphics.drawable.StateListDrawable fg = new android.graphics.drawable.StateListDrawable();
                    fg.addState(new int[]{android.R.attr.state_pressed}, k.round(Kit.STATE_LAYER, 8));
                    f.setForeground(fg);
                    f.setClickable(true);
                    f.setSoundEffectsEnabled(false);
                }
                f.setOnClickListener(v -> insert(id));
                return f;
            }
        }
    }

    // ---------- profile: level card and check-in ----------

    static View card(final Community c, final Runnable changed) {
        final LinearLayout row = c.k.hbox();
        paintCard(c, row, changed, null);
        return row;
    }

    // one row: level, progress, points, sticker store, check-in. No big card, it joins the profile block above
    private static void paintCard(final Community c, final LinearLayout row, final Runnable changed, final JSONObject prev) {
        final Kit k = c.k;
        final W w = c.w;
        row.removeAllViews();
        JSONObject g = Me.user == null ? null : Me.user.optJSONObject("grow");
        if (g == null) g = Net.obj("exp", 0, "lv", 1, "points", 0, "floor", 0, "next", 30, "signed", false, "streak", 0);
        final JSONObject gg = g;
        int lv = g.optInt("lv", 1), exp = g.optInt("exp"), floor = g.optInt("floor"), next = g.optInt("next");
        boolean max = lv >= 10;

        LinearLayout lvBox = k.hbox();
        TextView tag = lvTag(k, lv, false);
        ((LinearLayout.LayoutParams) tag.getLayoutParams()).leftMargin = 0;
        lvBox.addView(tag);
        final FrameLayout track = new FrameLayout(c.act);
        track.setBackground(k.round(Kit.TRACK, 2));
        track.setOutlineProvider(ViewOutlineProvider.BACKGROUND);
        track.setClipToOutline(true);
        final View fill = new View(c.act);
        fill.setBackground(k.round(Kit.ACCENT, 2));
        track.addView(fill, new FrameLayout.LayoutParams(MATCH, MATCH));
        lvBox.addView(track, k.lp(0, k.dp(4), 1f, 10, 0, 10, 0));
        final TextView frac = k.line(max ? Str.t("已满级", "Max") : exp + " / " + next, 12, Kit.MUTED, false);
        lvBox.addView(frac, k.lp(WRAP, WRAP));
        k.pressable(lvBox, 8, v -> c.push(new Ledger(c, false)));
        lvBox.setPadding(0, k.dp(6), k.dp(4), k.dp(6));
        row.addView(lvBox, k.lp(0, WRAP, 1f));
        final float pct = max ? 1f : Math.max(0f, Math.min(1f, (exp - floor) / (float) Math.max(1, next - floor)));
        track.post(() -> {
            float to = -(1f - pct) * track.getWidth();
            if (prev != null && Kit.motion()) {
                fill.setTranslationX(-track.getWidth());
                fill.animate().translationX(to).setDuration(500).setInterpolator(Kit.ENTER).start();
            } else fill.setTranslationX(to);
        });

        final TextView pts = chip(c, "coin", String.valueOf(g.optInt("points")), v -> c.push(new Ledger(c, true)));
        row.addView(pts, k.lp(WRAP, k.dp(30), 12, 0, 0, 0));
        row.addView(chip(c, "smile", Str.t("贴纸", "Stickers"), v -> c.push(new Shop(c))), k.lp(WRAP, k.dp(30), 6, 0, 0, 0));
        if (prev != null) roll(pts, prev.optInt("points"), g.optInt("points"));

        if (g.optBoolean("signed")) {
            int st = g.optInt("streak");
            TextView done = k.line(st > 1 ? Str.t("已连签 " + st + " 天", st + "-day streak") : Str.t("已签到", "Checked in"), 12.5f, Kit.MUTED, false);
            done.setGravity(Gravity.CENTER);
            row.addView(done, k.lp(WRAP, k.dp(30), 12, 0, 0, 0));
            return;
        }
        final TextView sign = w.btn(Str.t("签到", "Check in"), true, null);
        k.pressable(sign, 8, 0x1F000000, v -> {
            if (sign.getTag() != null) return;
            sign.setTag(Boolean.TRUE);
            sign.setAlpha(0.5f);
            Net.post("/grow/sign", null, new Net.Done() {
                @Override
                public void ok(Object d) {
                    JSONObject r = (JSONObject) d;
                    Cards.put(Me.user, "grow", r.optJSONObject("grow"));
                    paintCard(c, row, changed, gg);
                    String msg = Str.t("签到成功，经验 +" + r.optInt("exp") + "，积分 +" + r.optInt("points"), "Checked in. XP +" + r.optInt("exp") + ", points +" + r.optInt("points"));
                    if (r.optBoolean("lvUp")) msg += Str.t("，升到 Lv" + r.optJSONObject("grow").optInt("lv"), ". Now Lv" + r.optJSONObject("grow").optInt("lv"));
                    c.owner.toast(msg);
                    if (changed != null) changed.run();
                }

                @Override
                public void fail(String msg, String code) {
                    sign.setTag(null);
                    sign.setAlpha(1f);
                    c.owner.toast(Str.server(msg));
                    if ("signed".equals(code)) c.refreshMe();
                }
            });
        });
        row.addView(sign, k.lp(WRAP, k.dp(30), 12, 0, 0, 0));
    }

    private static TextView chip(Community c, String icon, String text, View.OnClickListener click) {
        Kit k = c.k;
        TextView t = k.line(text, 12.5f, Kit.TEXT, true);
        t.setGravity(Gravity.CENTER_VERTICAL);
        t.setPadding(k.dp(10), 0, k.dp(12), 0);
        t.setBackground(k.round(Kit.TRACK, 8));
        android.graphics.drawable.Drawable d = Icons.get(icon, Kit.ACCENT, k.density);
        d.setBounds(0, 0, k.dp(14), k.dp(14));
        t.setCompoundDrawables(d, null, null, null);
        t.setCompoundDrawablePadding(k.dp(5));
        k.pressable(t, 8, click);
        return t;
    }

    // after check-in the number rolls to the new value, text only, no scaling
    private static void roll(final TextView t, final int from, final int to) {
        if (from == to || !Kit.motion()) {
            t.setText(String.valueOf(to));
            return;
        }
        android.animation.ValueAnimator a = android.animation.ValueAnimator.ofInt(from, to);
        a.setDuration(520);
        a.setInterpolator(Kit.ENTER);
        a.addUpdateListener(an -> t.setText(String.valueOf((int) an.getAnimatedValue())));
        a.start();
    }

    // ---------- exp / points history ----------

    static final class Ledger extends Screens.Screen {
        private final boolean points;
        private Screens.Paged pg;

        Ledger(Community c, boolean points) {
            super(c);
            this.points = points;
        }

        @Override
        String title() {
            return points ? Str.t("积分明细", "Points") : Str.t("经验明细", "XP");
        }

        @Override
        View build() {
            pg = new Screens.Paged(c, (cur, p) -> Net.get((points ? "/grow/points" : "/grow/exp") + "?before=" + Screens.num(cur), Screens.listCb(c, p, "next", (o, b) -> row(o))));
            pg.empty = Str.t("还没有记录", "Nothing yet");
            if (!points) pg.header(rules());
            pg.start();
            return pg.lv;
        }

        private View row(JSONObject o) {
            LinearLayout r = k.hbox();
            r.setPadding(k.dp(16), k.dp(10), k.dp(16), k.dp(10));
            LinearLayout tx = k.vbox();
            String label = points ? reason(o.optString("reason")) : ev(o.optString("ev"));
            tx.addView(k.line(label, 14, Kit.TEXT, false), k.lp(MATCH, WRAP));
            String sub = Str.date(o.optLong("time"), true);
            if (points && "sign".equals(o.optString("reason"))) sub = Str.t("连签 " + o.optString("note") + " 天", o.optString("note") + "-day streak") + "  " + sub;
            else if (points && !o.optString("note").isEmpty()) sub = o.optString("note") + "  " + sub;
            if (!points && o.optBoolean("void")) sub = Str.t("内容被删除，已扣回", "Content removed, XP taken back") + "  " + sub;
            tx.addView(k.line(sub, 11.5f, Kit.MUTED, false), k.lp(MATCH, WRAP, 0, 4, 0, 0));
            r.addView(tx, k.lp(0, WRAP, 1f));
            int dlt = points ? o.optInt("delta") : o.optInt("exp");
            TextView n = k.line((dlt > 0 ? "+" : "") + dlt, 14, dlt > 0 ? Kit.ACCENT : Kit.SUB, true);
            if (!points && o.optBoolean("void")) {
                n.setPaintFlags(n.getPaintFlags() | Paint.STRIKE_THRU_TEXT_FLAG);
                r.setAlpha(0.55f);
            }
            r.addView(n, k.lp(WRAP, WRAP, 12, 0, 0, 0));
            return r;
        }

        private View rules() {
            final LinearLayout box = k.vbox();
            box.setPadding(k.dp(16), k.dp(12), k.dp(16), k.dp(4));
            Net.get("/grow/levels", new Net.Done() {
                @Override
                public void ok(Object d) {
                    JSONObject r = (JSONObject) d;
                    JSONObject e = r.optJSONObject("exp");
                    if (e == null) return;
                    box.addView(w.label(Str.t("怎么涨经验", "How to earn XP")), k.lp(MATCH, WRAP, 0, 0, 0, 6));
                    JSONArray sg = e.optJSONArray("sign");
                    if (sg != null) line(box, Str.t("签到", "Check in") + "  +" + sg.optInt(0) + "~" + sg.optInt(1));
                    String[][] ks = {{"post", "post_cap"}, {"comment", "comment_cap"}, {"liked", "liked_cap"}, {"followed", null}, {"faved", null}, {"applied", null}};
                    for (String[] kk : ks) {
                        int v = e.optInt(kk[0]);
                        if (v <= 0) continue;
                        String cap = kk[1] != null && e.optInt(kk[1]) > 0 ? Str.t("，每天前 " + e.optInt(kk[1]) + " 次", ", first " + e.optInt(kk[1]) + " a day") : "";
                        line(box, ev(kk[0]) + "  +" + v + cap);
                    }
                    box.addView(w.label(Str.t("等级门槛", "Levels")), k.lp(MATCH, WRAP, 0, 14, 0, 6));
                    JSONArray lv = r.optJSONArray("levels");
                    LinearLayout row = null;
                    for (int i = 0; lv != null && i < lv.length(); i++) {
                        if (i % 5 == 0) {
                            row = k.hbox();
                            box.addView(row, k.lp(MATCH, WRAP, 0, i == 0 ? 0 : 6, 0, 0));
                        }
                        LinearLayout cell = k.vbox();
                        cell.setGravity(Gravity.CENTER);
                        cell.setBackground(k.round(Kit.CARD, 8));
                        cell.setPadding(0, k.dp(8), 0, k.dp(8));
                        TextView t = lvTag(k, i + 1, false);
                        ((LinearLayout.LayoutParams) t.getLayoutParams()).leftMargin = 0;
                        cell.addView(t);
                        cell.addView(k.line(Str.num(lv.optInt(i)), 11.5f, Kit.MUTED, false), k.lp(WRAP, WRAP, 0, 4, 0, 0));
                        row.addView(cell, k.lp(0, WRAP, 1f, i % 5 == 0 ? 0 : 6, 0, 0, 0));
                    }
                    box.addView(w.label(Str.t("记录", "History")), k.lp(MATCH, WRAP, 0, 16, 0, 0));
                }
            });
            return box;
        }

        private void line(LinearLayout box, String s) {
            box.addView(k.line(s, 12.5f, Kit.SUB, false), k.lp(MATCH, WRAP, 0, 0, 0, 6));
        }

        static String reason(String r) {
            switch (r) {
                case "sign":
                    return Str.t("签到", "Check in");
                case "lvup":
                    return Str.t("升级奖励", "Level-up reward");
                case "sticker":
                    return Str.t("获取贴纸", "Sticker pack");
                case "admin":
                    return Str.t("后台调整", "Adjusted by admin");
                default:
                    return r;
            }
        }

        static String ev(String e) {
            switch (e) {
                case "sign":
                    return Str.t("签到", "Check in");
                case "post":
                    return Str.t("发帖", "Post");
                case "comment":
                    return Str.t("评论", "Reply");
                case "liked":
                    return Str.t("被点赞", "Got a like");
                case "followed":
                    return Str.t("被关注", "Got a follower");
                case "faved":
                    return Str.t("被收藏", "Got saved");
                case "applied":
                    return Str.t("配置或键位被使用", "Setup used by others");
                case "admin":
                    return Str.t("后台调整", "Adjusted by admin");
                default:
                    return e;
            }
        }
    }

    // ---------- sticker store ----------

    static final class Shop extends Screens.Screen {
        private LinearLayout col;
        private TextView pts;
        private int points;
        private final List<View> acts = new ArrayList<>();

        Shop(Community c) {
            super(c);
            pts = k.line("0", 13, Kit.ACCENT, true);
            pts.setGravity(Gravity.CENTER_VERTICAL);
            pts.setPadding(0, 0, k.dp(8), 0);
            android.graphics.drawable.Drawable coin = Icons.get("coin", Kit.ACCENT, k.density);
            coin.setBounds(0, 0, k.dp(15), k.dp(15));
            pts.setCompoundDrawables(coin, null, null, null);
            pts.setCompoundDrawablePadding(k.dp(5));
            acts.add(pts);
        }

        @Override
        String title() {
            return Str.t("贴纸商店", "Sticker shop");
        }

        @Override
        List<View> actions() {
            return acts;
        }

        @Override
        View build() {
            col = column();
            load();
            return scroll(col);
        }

        private void load() {
            col.removeAllViews();
            col.addView(w.spinner(), k.lp(k.dp(28), k.dp(28), 0, 40, 0, 0));
            ((LinearLayout.LayoutParams) col.getChildAt(0).getLayoutParams()).gravity = Gravity.CENTER_HORIZONTAL;
            Net.get("/stickers/shop", new Net.Done() {
                @Override
                public void ok(Object d) {
                    JSONObject r = (JSONObject) d;
                    points = r.optInt("points");
                    pts.setText(String.valueOf(points));
                    paint(r.optJSONArray("items"));
                }

                @Override
                public void fail(String msg, String code) {
                    col.removeAllViews();
                    col.addView(w.empty(msg), k.lp(MATCH, WRAP));
                }
            });
        }

        private void paint(JSONArray items) {
            col.removeAllViews();
            List<JSONObject> own = new ArrayList<>(), more = new ArrayList<>();
            for (int i = 0; items != null && i < items.length(); i++) {
                JSONObject p = items.optJSONObject(i);
                (p.optBoolean("owned") ? own : more).add(p);
            }
            if (own.isEmpty() && more.isEmpty()) {
                col.addView(w.empty(Str.t("商店还没有上架贴纸", "No sticker packs yet")), k.lp(MATCH, WRAP));
                return;
            }
            section(Str.t("我的贴纸", "My stickers"), own);
            section(Str.t("更多贴纸", "More stickers"), more);
        }

        private void section(String title, List<JSONObject> list) {
            if (list.isEmpty()) return;
            col.addView(w.label(title), k.lp(MATCH, WRAP, 0, col.getChildCount() == 0 ? 0 : 16, 0, 8));
            int per = 5;
            LinearLayout row = null;
            for (int i = 0; i < list.size(); i++) {
                if (i % per == 0) {
                    row = k.hbox();
                    row.setGravity(Gravity.TOP);
                    col.addView(row, k.lp(MATCH, WRAP, 0, i == 0 ? 0 : 8, 0, 0));
                }
                row.addView(tile(list.get(i)), k.lp(0, WRAP, 1f, i % per == 0 ? 0 : 8, 0, 0, 0));
            }
            int rest = list.size() % per;
            if (rest != 0) for (int i = rest; i < per; i++) row.addView(new View(c.act), k.lp(0, 1, 1f, 8, 0, 0, 0));
        }

        private View tile(final JSONObject p) {
            LinearLayout t = k.vbox();
            t.setGravity(Gravity.CENTER_HORIZONTAL);
            t.setPadding(k.dp(8), k.dp(8), k.dp(8), k.dp(10));
            t.setBackground(k.round(Kit.CARD, 12, Kit.LINE));
            // cover is a full-width square from the large image, so the overview stays readable
            FrameLayout cv = new FrameLayout(c.act) {
                @Override
                protected void onMeasure(int w, int h) {
                    super.onMeasure(w, w);
                }
            };
            cv.setBackground(k.round(Kit.TRACK, 10));
            cv.setOutlineProvider(ViewOutlineProvider.BACKGROUND);
            cv.setClipToOutline(true);
            ImageView iv = new ImageView(c.act);
            iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
            Kit.noFocus(iv);
            cv.addView(iv, new FrameLayout.LayoutParams(MATCH, MATCH));
            String cover = p.optString("cover");
            if (!cover.isEmpty()) Pics.bitmap(cover.replace("_s.webp", ".webp"), BIG_PX, iv::setImageBitmap);
            t.addView(cv, k.lp(MATCH, WRAP));
            t.addView(k.line(name(p), 13, Kit.TEXT, true), k.lp(WRAP, WRAP, 0, 8, 0, 0));
            t.addView(k.line(Str.t(p.optInt("count") + " 张", p.optInt("count") + " stickers"), 11, Kit.MUTED, false), k.lp(WRAP, WRAP, 0, 3, 0, 0));
            String tag = p.optBoolean("owned") ? (p.optBoolean("preinstall") ? Str.t("预装", "Built in") : Str.t("已拥有", "Owned"))
                    : p.optInt("price") > 0 ? Str.t(p.optInt("price") + " 积分", p.optInt("price") + " pts") : Str.t("免费", "Free");
            t.addView(k.line(tag, 11.5f, p.optBoolean("owned") ? Kit.MUTED : Kit.ACCENT, true), k.lp(WRAP, WRAP, 0, 4, 0, 0));
            for (int i = 0; i < t.getChildCount(); i++) if (t.getChildAt(i) instanceof TextView) ((TextView) t.getChildAt(i)).setGravity(Gravity.CENTER);
            k.pressable(t, 12, v -> open(p));
            return t;
        }

        private static String name(JSONObject p) {
            String en = p.optString("nameEn", "");
            return Str.en() && !en.isEmpty() ? en : p.optString("name");
        }

        // preview: grid of all stickers, button changes with state
        private void open(final JSONObject p) {
            final LinearLayout extra = k.vbox();
            extra.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
            extra.addView(k.line(Str.t(p.optInt("count") + " 张", p.optInt("count") + " stickers"), 12.5f, Kit.MUTED, false), k.lp(MATCH, WRAP, 0, -6, 0, 10));
            final LinearLayout grid = k.vbox();
            extra.addView(grid, k.lp(MATCH, WRAP));
            grid.addView(w.spinner(), k.lp(k.dp(24), k.dp(24)));
            Net.get("/stickers/packs/" + p.optInt("id"), new Net.Done() {
                @Override
                public void ok(Object d) {
                    grid.removeAllViews();
                    JSONArray it = ((JSONObject) d).optJSONArray("items");
                    LinearLayout row = null;
                    int per = 5;
                    for (int i = 0; it != null && i < it.length(); i++) {
                        if (i % per == 0) {
                            row = k.hbox();
                            grid.addView(row, k.lp(MATCH, WRAP, 0, i == 0 ? 0 : 6, 0, 0));
                        }
                        FrameLayout cell = new FrameLayout(c.act);
                        cell.setBackground(k.round(Kit.TRACK, 8));
                        ImageView iv = new ImageView(c.act);
                        iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
                        Kit.noFocus(iv);
                        cell.addView(iv, new FrameLayout.LayoutParams(k.dp(40), k.dp(40), Gravity.CENTER));
                        Pics.bitmap(url(it.optJSONObject(i).optInt("id"), true), THUMB_PX, iv::setImageBitmap);
                        row.addView(cell, k.lp(0, k.dp(50), 1f, i % per == 0 ? 0 : 6, 0, 0, 0));
                    }
                    int rest = it == null ? 0 : it.length() % per;
                    if (rest != 0) for (int i = rest; i < per; i++) row.addView(new View(c.act), k.lp(0, 1, 1f, 6, 0, 0, 0));
                }

                @Override
                public void fail(String msg, String code) {
                    grid.removeAllViews();
                    grid.addView(k.line(msg, 13, Kit.MUTED, false), k.lp(MATCH, WRAP));
                }
            });
            String ok = null;
            boolean danger = false;
            Runnable act = null;
            final int price = p.optInt("price");
            if (p.optBoolean("preinstall")) {
                ok = null;
            } else if (p.optBoolean("owned")) {
                ok = Str.t("移除", "Remove");
                danger = true;
                act = () -> c.confirm(Str.t("移除这个贴纸包？", "Remove this pack?"),
                        price > 0 ? Str.t("不退积分，再次获取要重新花 " + price + " 积分。", "Points are not refunded. Getting it again costs " + price + " points.") : null,
                        Str.t("移除", "Remove"), true, () -> run(p, "remove"));
            } else if (!Net.signedIn()) {
                ok = Str.t("登录", "Sign in");
                act = () -> c.show("me", false);
            } else if (price > points) {
                extra.addView(k.line(Str.t("积分不够，还差 " + (price - points), "Need " + (price - points) + " more points"), 12.5f, Kit.SUB, false), k.lp(MATCH, WRAP, 0, 12, 0, 0));
            } else {
                ok = price > 0 ? Str.t("用 " + price + " 积分获取", "Get for " + price + " pts") : Str.t("免费获取", "Get for free");
                act = () -> run(p, "get");
            }
            c.dialog(name(p), null, extra, Str.t("关闭", "Close"), ok, danger, act);
        }

        private void run(final JSONObject p, final String what) {
            Net.post("/stickers/packs/" + p.optInt("id") + "/" + what, null, new Net.Done() {
                @Override
                public void ok(Object d) {
                    mine = null;
                    c.owner.toast("get".equals(what) ? Str.t("已获取，发帖和评论里可以用了", "Added. Use it in posts and replies") : Str.t("已移除", "Removed"));
                    c.refreshMe();
                    load();
                }

                @Override
                public void fail(String msg, String code) {
                    c.owner.toast(Str.server(msg));
                }
            });
        }
    }
}
