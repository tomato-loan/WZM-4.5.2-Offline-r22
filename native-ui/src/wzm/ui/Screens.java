package wzm.ui;

import android.net.Uri;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.AbsListView;
import android.widget.BaseAdapter;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import static wzm.ui.Kit.MATCH;
import static wzm.ui.Kit.WRAP;

// Community pages
final class Screens {
    private Screens() {
    }

    static Screen base(Community c, String sec) {
        switch (sec) {
            case "search":
                return new Search(c);
            case "me":
                return Net.signedIn() ? new Mine(c) : new Login(c);
            case "settings":
                return new Settings(c);
            case "letters":
                return new Letters(c);
            default:
                return new Feed(c, sec);
        }
    }

    abstract static class Screen {
        final Community c;
        final Kit k;
        final W w;
        private View root;

        Screen(Community c) {
            this.c = c;
            this.k = c.k;
            this.w = c.w;
        }

        abstract String title();

        abstract View build();

        View view() {
            if (root == null) root = build();
            return root;
        }

        List<View> actions() {
            return Collections.emptyList();
        }

        void shown() {
        }

        void hidden() {
        }

        void destroyed() {
        }

        void reselect() {
        }

        ScrollView scroll(View content) {
            ScrollView sc = new ScrollView(c.act);
            sc.setOverScrollMode(View.OVER_SCROLL_NEVER);
            sc.setVerticalScrollBarEnabled(false);
            sc.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
            sc.addView(content, new FrameLayout.LayoutParams(MATCH, WRAP));
            return sc;
        }

        LinearLayout column() {
            LinearLayout l = k.vbox();
            l.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
            l.setPadding(k.dp(14), k.dp(12), k.dp(14), k.dp(20));
            return l;
        }
    }

    // ---------- paged list ----------

    interface Loader {
        void load(String cursor, Paged.Batch b);
    }

    // ListView lays out only visible rows, long lists stay smooth; loads the next page at the bottom
    static final class Paged {
        final ListView lv;
        final ArrayList<View> rows = new ArrayList<>();
        private final Kit k;
        private final W w;
        private final Loader loader;
        private final LinearLayout foot;
        private final BaseAdapter ad;
        private String cursor = "";
        private boolean busy, end;
        private int gen;
        String empty = "";

        Paged(Community c, Loader loader) {
            this.k = c.k;
            this.w = c.w;
            this.loader = loader;
            lv = new ListView(c.act);
            lv.setDivider(null);
            lv.setSelector(new android.graphics.drawable.ColorDrawable(0));
            lv.setOverScrollMode(View.OVER_SCROLL_NEVER);
            lv.setVerticalScrollBarEnabled(false);
            lv.setCacheColorHint(0);
            lv.setFocusable(false);
            lv.setItemsCanFocus(false);
            foot = k.vbox();
            foot.setGravity(Gravity.CENTER);
            foot.setMinimumHeight(k.dp(64));
            ad = new BaseAdapter() {
                @Override
                public int getCount() {
                    return rows.size();
                }

                @Override
                public Object getItem(int i) {
                    return rows.get(i);
                }

                @Override
                public long getItemId(int i) {
                    return i;
                }

                @Override
                public int getItemViewType(int i) {
                    return AbsListView.ITEM_VIEW_TYPE_IGNORE;
                }

                @Override
                public View getView(int i, View convert, ViewGroup parent) {
                    return rows.get(i);
                }
            };
            lv.setOnScrollListener(new AbsListView.OnScrollListener() {
                @Override
                public void onScrollStateChanged(AbsListView v, int s) {
                }

                @Override
                public void onScroll(AbsListView v, int first, int visible, int total) {
                    if (total > 0 && first + visible >= total - 2) more();
                }
            });
        }

        void header(View v) {
            lv.addHeaderView(v, null, false);
        }

        void start() {
            lv.addFooterView(foot, null, false);
            lv.setAdapter(ad);
            more();
        }

        void reset() {
            gen++;
            cursor = "";
            end = false;
            busy = false;
            rows.clear();
            ad.notifyDataSetChanged();
            more();
        }

        void more() {
            if (busy || end) return;
            busy = true;
            foot.removeAllViews();
            foot.addView(w.spinner(), k.lp(k.dp(24), k.dp(24)));
            loader.load(cursor, new Batch(gen));
        }

        void remove(View row) {
            rows.remove(row);
            ad.notifyDataSetChanged();
        }

        // result of one request; requests from before a list reset are dropped
        final class Batch {
            private final int g;

            Batch(int g) {
                this.g = g;
            }

            void got(List<View> views, String next) {
                if (g != gen) return;
                busy = false;
                rows.addAll(views);
                cursor = next == null ? "" : next;
                end = cursor.isEmpty() || "0".equals(cursor);
                ad.notifyDataSetChanged();
                foot.removeAllViews();
                if (!end) return;
                TextView t;
                if (rows.isEmpty()) {
                    t = k.para(empty, 13, Kit.MUTED, 3);
                    t.setPadding(k.dp(20), k.dp(28), k.dp(20), k.dp(28));
                } else {
                    t = k.line(Str.t("没有更多了", "That's all"), 12, Kit.MUTED, false);
                }
                t.setGravity(Gravity.CENTER);
                foot.addView(t, k.lp(Kit.MATCH, Kit.WRAP));
            }

            void fail(String msg) {
                if (g != gen) return;
                busy = false;
                foot.removeAllViews();
                TextView t = k.line(msg + Str.t("，点这里重试", ". Tap to retry"), 12.5f, Kit.SUB, false);
                t.setGravity(Gravity.CENTER);
                k.tap(t, v -> more());
                foot.addView(t, k.lp(Kit.MATCH, k.dp(48)));
            }

            void remove(View row) {
                Paged.this.remove(row);
            }
        }
    }

    static Net.Done listCb(final Community c, final Paged.Batch pg, final String nextKey, final Conv conv) {
        return new Net.Done() {
            @Override
            public void ok(Object d) {
                JSONObject r = (JSONObject) d;
                List<View> out = new ArrayList<>();
                JSONArray pinned = r.optJSONArray("pinned");
                for (int i = 0; pinned != null && i < pinned.length(); i++) out.add(conv.view(pinned.optJSONObject(i), pg));
                JSONArray items = r.optJSONArray("items");
                for (int i = 0; items != null && i < items.length(); i++) {
                    View v = conv.view(items.optJSONObject(i), pg);
                    if (v != null) out.add(v);
                }
                pg.got(out, String.valueOf(r.opt(nextKey) == null ? "" : r.opt(nextKey)));
            }

            @Override
            public void fail(String msg, String code) {
                pg.fail(msg);
            }
        };
    }

    interface Conv {
        View view(JSONObject o, Paged.Batch pg);
    }

    static Conv postConv(final Community c) {
        return (p, pg) -> {
            final View[] holder = new View[1];
            holder[0] = c.cards.post(p, false, () -> pg.remove(holder[0]));
            return holder[0];
        };
    }

    // ---------- square / following / feedback / configs ----------

    static final class Feed extends Screen {
        final String mode;
        private Paged pg;
        private String sort = "new";
        private final List<View> acts = new ArrayList<>();

        Feed(Community c, String mode) {
            super(c);
            this.mode = mode;
            String label = "bug".equals(mode) ? Str.t("提反馈", "Report a bug") : "config".equals(mode) ? Str.t("分享我的配置", "Share my settings")
                    : "keymap".equals(mode) ? Str.t("分享我的键位", "Share my controls") : "gun".equals(mode) ? Str.t("分享我的枪", "Share a weapon")
                    : "feed".equals(mode) ? Str.t("发帖", "Post") : null;
            if (label != null) acts.add(w.btn(label, true, v -> {
                if (c.needLogin()) c.push(new Compose(c, "feed".equals(mode) ? "post" : mode));
            }));
            if ("keymap".equals(mode)) acts.add(w.btn(Str.t("还原", "Restore"), false, v -> c.confirm(Str.t("还原键位？", "Restore controls?"),
                    Str.t("换回套用前备份的键位，重启游戏后生效。", "Puts back the controls saved before your last apply. Takes effect after a restart."),
                    Str.t("还原", "Restore"), false, () -> c.owner.restoreKeymap())));
            if ("gun".equals(mode)) acts.add(w.btn(Str.t("撤销", "Undo"), false, v -> c.confirm(Str.t("撤销上次套用？", "Undo the last apply?"),
                    Str.t("把上次被换掉的那把枪换回来", "Puts back the weapon your last apply replaced"),
                    Str.t("撤销", "Undo"), false, () -> c.owner.requestGun("undo", null))));
            acts.add(w.iconBtn("refresh", Kit.SUB, v -> refresh()));
        }

        @Override
        String title() {
            switch (mode) {
                case "follow":
                    return Str.t("关注", "Following");
                case "bug":
                    return Str.t("反馈", "Bug reports");
                case "config":
                    return Str.t("配置", "Settings shared");
                case "keymap":
                    return Str.t("键位", "Controls");
                case "gun":
                    return Str.t("枪械", "Weapons");
                default:
                    return Str.t("广场", "Square");
            }
        }

        @Override
        List<View> actions() {
            return acts;
        }

        @Override
        View build() {
            if ("follow".equals(mode) && !Net.signedIn()) {
                return w.center(k.para(Str.t("登录后看关注的人", "Sign in to see who you follow"), 13, Kit.MUTED, 3),
                        w.btn(Str.t("去登录", "Sign in"), true, v -> c.show("me", false)));
            }
            pg = new Paged(c, (cur, p) -> {
                String path;
                switch (mode) {
                    case "follow":
                        path = "/posts?feed=follow&before=" + num(cur);
                        Net.get(path, listCb(c, p, "next", postConv(c)));
                        return;
                    case "bug":
                        Net.get("/posts?kind=bug&before=" + num(cur), listCb(c, p, "next", postConv(c)));
                        return;
                    case "keymap":
                    case "gun":
                        path = "hot".equals(sort) ? "/posts?kind=" + mode + "&sort=hot&page=" + num(cur) : "/posts?kind=" + mode + "&before=" + num(cur);
                        Net.get(path, listCb(c, p, "next", postConv(c)));
                        return;
                    case "config":
                        path = "/posts?kind=config&soc=" + Net.q(c.devInfo().optString("soc")) + ("hot".equals(sort) ? "&sort=hot" : "") + "&page=" + num(cur);
                        Net.get(path, listCb(c, p, "next", postConv(c)));
                        return;
                    default:
                        path = "hot".equals(sort) ? "/posts?sort=hot&page=" + num(cur) : "/posts?before=" + num(cur);
                        Net.get(path, listCb(c, p, "next", postConv(c)));
                }
            });
            pg.empty = "follow".equals(mode) ? Str.t("关注的人还没发帖", "Nobody you follow has posted yet")
                    : "bug".equals(mode) ? Str.t("还没有反馈", "No reports yet")
                    : "config".equals(mode) ? Str.t("还没有人分享配置", "No shared settings yet")
                    : "keymap".equals(mode) ? Str.t("还没有人分享键位", "No shared controls yet")
                    : "gun".equals(mode) ? Str.t("还没有人分享枪械", "No shared weapons yet")
                    : Str.t("还没有帖子", "No posts yet");
            // square, configs and keymaps can switch latest / hot, same as the web
            if ("feed".equals(mode) || "config".equals(mode) || "keymap".equals(mode) || "gun".equals(mode)) {
                LinearLayout chips = k.hbox();
                chips.setGravity(Gravity.CENTER_VERTICAL);
                chips.setPadding(k.dp(14), k.dp(10), k.dp(14), k.dp(4));
                final TextView a = w.chip(Str.t("最新", "Latest"), "new".equals(sort), null);
                final TextView b = w.chip(Str.t("热门", "Hot"), "hot".equals(sort), null);
                k.pressable(a, 8, v -> setSort("new", a, b));
                k.pressable(b, 8, v -> setSort("hot", a, b));
                chips.addView(a, k.lp(WRAP, k.dp(30)));
                chips.addView(b, k.lp(WRAP, k.dp(30), 6, 0, 0, 0));
                if ("config".equals(mode) && !c.devInfo().optString("soc").isEmpty()) {
                    TextView t = k.line(Str.t("同款芯片排在前面", "Same chip first"), 12, Kit.MUTED, false);
                    t.setPadding(k.dp(10), 0, 0, 0);
                    chips.addView(t, k.lp(0, WRAP, 1f));
                }
                pg.header(chips);
            }
            pg.start();
            return pg.lv;
        }

        private void setSort(String s, TextView a, TextView b) {
            if (s.equals(sort)) {
                pg.lv.smoothScrollToPosition(0);
                return;
            }
            sort = s;
            w.chipOn(a, "new".equals(s));
            w.chipOn(b, "hot".equals(s));
            pg.reset();
        }

        void refresh() {
            if (pg != null) pg.reset();
        }

        @Override
        void reselect() {
            if (pg == null) return;
            if (pg.lv.getFirstVisiblePosition() > 0) pg.lv.smoothScrollToPosition(0);
            else refresh();
        }
    }

    static String num(String cur) {
        return cur == null || cur.isEmpty() ? "0" : cur;
    }

    // ---------- post detail + comments ----------

    static final class Detail extends Screen {
        private final int id;
        private final boolean focus;
        private JSONObject post;
        private LinearLayout col, list;
        private ScrollView sc;
        private EditText input;
        private TextView replyChip, count, moreBtn;
        private JSONObject replyTo;
        private LinearLayout replyThread;
        private final ArrayList<Uri> picked = new ArrayList<>();
        private LinearLayout pickedRow;
        private Grow.Panel stk;
        private String after = "";
        private boolean sending;

        Detail(Community c, int id, boolean focus) {
            super(c);
            this.id = id;
            this.focus = focus;
        }

        @Override
        String title() {
            return Str.t("帖子", "Post");
        }

        @Override
        View build() {
            col = column();
            col.setPadding(0, 0, 0, k.dp(24));
            col.addView(w.spinner(), k.lp(k.dp(28), k.dp(28), 0, 40, 0, 0));
            ((LinearLayout.LayoutParams) col.getChildAt(0).getLayoutParams()).gravity = Gravity.CENTER_HORIZONTAL;
            sc = scroll(col);
            Net.get("/posts/" + id, new Net.Done() {
                @Override
                public void ok(Object d) {
                    post = (JSONObject) d;
                    fill();
                }

                @Override
                public void fail(String msg, String code) {
                    col.removeAllViews();
                    col.addView(w.empty(msg), k.lp(MATCH, WRAP));
                }
            });
            return sc;
        }

        private void fill() {
            col.removeAllViews();
            col.addView(c.cards.post(post, true, c::pop), k.lp(MATCH, WRAP));
            LinearLayout sec = k.hbox();
            sec.setPadding(k.dp(16), k.dp(12), k.dp(16), k.dp(4));
            sec.addView(k.line(Str.t("评论", "Replies"), 14, Kit.TEXT, true), k.lp(WRAP, WRAP));
            count = k.line(String.valueOf(post.optInt("comments")), 13, Kit.MUTED, false);
            sec.addView(count, k.lp(WRAP, WRAP, 8, 0, 0, 0));
            col.addView(k.hair(), k.lp(MATCH, 1, 14, 6, 14, 0));
            col.addView(sec, k.lp(MATCH, WRAP));
            if ("ok".equals(post.optString("status"))) col.addView(composer(), k.lp(MATCH, WRAP, 14, 6, 14, 4));
            else {
                TextView t = k.line("pending".equals(post.optString("status")) ? Str.t("帖子审核通过后才能评论", "Replies open after review") : Str.t("帖子没有通过审核", "This post was not approved"), 13, Kit.MUTED, false);
                t.setPadding(k.dp(16), k.dp(8), k.dp(16), k.dp(8));
                col.addView(t, k.lp(MATCH, WRAP));
            }
            list = k.vbox();
            list.setPadding(k.dp(14), 0, k.dp(14), 0);
            col.addView(list, k.lp(MATCH, WRAP));
            moreBtn = k.line("", 12.5f, Kit.MUTED, false);
            moreBtn.setGravity(Gravity.CENTER);
            moreBtn.setPadding(0, k.dp(14), 0, k.dp(14));
            col.addView(moreBtn, k.lp(MATCH, WRAP));
            loadComments();
            if (focus) sc.postDelayed(() -> sc.smoothScrollTo(0, Math.max(0, sec.getTop() - k.dp(8))), 260);
        }

        // comment input is the first row of the comments; replying shows "reply @name" above it
        private View composer() {
            LinearLayout box = k.vbox();
            box.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
            replyChip = k.line("", 12, Kit.ACCENT, true);
            replyChip.setPadding(k.dp(4), 0, 0, k.dp(6));
            replyChip.setVisibility(View.GONE);
            k.tap(replyChip, v -> setReply(null, null));
            box.addView(replyChip, k.lp(MATCH, WRAP));
            LinearLayout row = k.hbox();
            row.setGravity(Gravity.BOTTOM);
            row.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
            input = w.input(Str.t("说点什么\u2026", "Write a reply\u2026"), true);
            input.setMaxLines(4);
            input.setMinHeight(k.dp(40));
            c.watchInput(input);
            Grow.watch(input);
            stk = new Grow.Panel(c, input);
            row.addView(input, k.lp(0, WRAP, 1f));
            row.addView(stk.button, k.lp(k.dp(40), k.dp(40), 4, 0, 0, 0));
            row.addView(w.iconBtn("image", Kit.SUB, v -> {
                if (picked.size() >= MAX_IMGS) return;
                c.pick(MAX_IMGS - picked.size(), uris -> {
                    for (Uri u : uris) if (picked.size() < MAX_IMGS) picked.add(u);
                    paintPicked();
                });
            }), k.lp(k.dp(40), k.dp(40)));
            row.addView(w.iconBtn("send", Kit.ACCENT, v -> send()), k.lp(k.dp(40), k.dp(40)));
            box.addView(row, k.lp(MATCH, WRAP));
            box.addView(stk.view, k.lp(MATCH, WRAP, 0, 8, 0, 0));
            pickedRow = k.hbox();
            pickedRow.setVisibility(View.GONE);
            box.addView(pickedRow, k.lp(MATCH, WRAP, 0, 8, 0, 0));
            return box;
        }

        private static final int MAX_IMGS = 6;

        // picked images in one row, x at the top right removes one
        private void paintPicked() {
            pickedRow.removeAllViews();
            pickedRow.setVisibility(picked.isEmpty() ? View.GONE : View.VISIBLE);
            for (final Uri u : new ArrayList<>(picked)) {
                FrameLayout f = new FrameLayout(c.act);
                ImageView iv = new ImageView(c.act);
                iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
                iv.setBackground(k.round(Kit.TRACK, 8));
                iv.setOutlineProvider(android.view.ViewOutlineProvider.BACKGROUND);
                iv.setClipToOutline(true);
                iv.setImageURI(u);
                f.addView(iv, new FrameLayout.LayoutParams(MATCH, MATCH));
                FrameLayout x = w.iconBtn("close", 0xFFFFFFFF, v -> {
                    picked.remove(u);
                    paintPicked();
                });
                x.setBackground(Kit.oval(0x99000000));
                f.addView(x, new FrameLayout.LayoutParams(k.dp(22), k.dp(22), Gravity.TOP | Gravity.END));
                pickedRow.addView(f, k.lp(k.dp(56), k.dp(56), 0, 0, 6, 0));
            }
        }

        private void setReply(JSONObject cm, LinearLayout thread) {
            replyTo = cm;
            replyThread = thread;
            if (cm == null) {
                replyChip.setVisibility(View.GONE);
                return;
            }
            JSONObject u = cm.optJSONObject("user");
            replyChip.setText(Str.t("回复 @", "Replying to @") + (u == null ? "" : u.optString("nickname")) + Str.t("    点这里取消", "    tap to cancel"));
            replyChip.setVisibility(View.VISIBLE);
            input.requestFocus();
            sc.post(() -> sc.smoothScrollTo(0, Math.max(0, ((View) input.getParent().getParent()).getTop() - k.dp(8))));
        }

        private void loadComments() {
            moreBtn.setText(Str.t("加载中\u2026", "Loading\u2026"));
            moreBtn.setOnClickListener(null);
            Net.get("/posts/" + id + "/comments?after=" + num(after), new Net.Done() {
                @Override
                public void ok(Object d) {
                    JSONObject r = (JSONObject) d;
                    JSONArray items = r.optJSONArray("items");
                    for (int i = 0; items != null && i < items.length(); i++)
                        list.addView(c.cards.thread(items.optJSONObject(i), Detail.this::setReply), k.lp(MATCH, WRAP));
                    after = String.valueOf(r.optInt("next"));
                    if (r.optInt("next") > 0) {
                        moreBtn.setText(Str.t("加载更多评论", "More replies"));
                        k.tap(moreBtn, v -> loadComments());
                    } else {
                        moreBtn.setText(list.getChildCount() == 0 ? Str.t("还没有评论", "No replies yet") : "");
                    }
                }

                @Override
                public void fail(String msg, String code) {
                    moreBtn.setText(msg + Str.t("，点这里重试", ". Tap to retry"));
                    k.tap(moreBtn, v -> loadComments());
                }
            });
        }

        private void send() {
            if (sending || !c.needLogin()) return;
            final String text = input.getText().toString().trim();
            if (text.isEmpty() && picked.isEmpty()) {
                c.owner.toast(Str.t("说点什么吧", "Write something first"));
                return;
            }
            sending = true;
            if (picked.isEmpty()) {
                submit(text, new JSONArray());
                return;
            }
            c.owner.toast(Str.t("正在上传图片\u2026", "Uploading images\u2026"));
            uploadAll(new ArrayList<>(picked), new JSONArray(), text);
        }

        // upload one by one, comment only if all succeed; stop and tell the user on the first failure
        private void uploadAll(final ArrayList<Uri> todo, final JSONArray ids, final String text) {
            if (todo.isEmpty()) {
                submit(text, ids);
                return;
            }
            final Uri u = todo.remove(0);
            Net.POOL.execute(() -> {
                final byte[] jpg = c.readImage(u);
                Ui.MAIN.post(() -> {
                    if (jpg == null) {
                        sending = false;
                        c.owner.toast(Str.t("有张图读不出来，换一张试试", "Could not read one of the images"));
                        return;
                    }
                    Net.upload("/uploads", jpg, new Net.Done() {
                        @Override
                        public void ok(Object d) {
                            ids.put(((JSONObject) d).optInt("id"));
                            uploadAll(todo, ids, text);
                        }

                        @Override
                        public void fail(String msg, String code) {
                            sending = false;
                            c.owner.toast(Str.server(msg));
                        }
                    });
                });
            });
        }

        private void submit(String text, JSONArray imgIds) {
            JSONObject b = Net.obj("content", text, "dev", c.devInfo());
            if (imgIds.length() > 0) Cards.put(b, "images", imgIds);
            if (replyTo != null) Cards.put(b, "reply_to", replyTo.optInt("id"));
            final LinearLayout thread = replyThread;
            final boolean isReply = replyTo != null;
            Net.post("/posts/" + id + "/comments", b, new Net.Done() {
                @Override
                public void ok(Object d) {
                    sending = false;
                    JSONObject cm = (JSONObject) d;
                    input.setText("");
                    picked.clear();
                    paintPicked();
                    if (stk.open()) stk.toggle();
                    setReply(null, null);
                    c.hideKeyboard();
                    if (isReply && thread != null) {
                        View rep = thread.findViewWithTag("replies");
                        if (rep instanceof LinearLayout) ((LinearLayout) rep).addView(c.cards.comment(cm, true, Detail.this::setReply, thread), k.lp(MATCH, WRAP));
                    } else {
                        list.addView(c.cards.thread(cm, Detail.this::setReply), 0, k.lp(MATCH, WRAP));
                        if (moreBtn.getText().length() > 0 && after.equals("0")) moreBtn.setText("");
                    }
                    if (!cm.optBoolean("pending")) {
                        Cards.put(post, "comments", post.optInt("comments") + 1);
                        count.setText(String.valueOf(post.optInt("comments")));
                    } else {
                        c.owner.toast(Str.t("已发出，审核通过后其他人能看到", "Sent. Others see it after review"));
                    }
                }

                @Override
                public void fail(String msg, String code) {
                    sending = false;
                    c.owner.toast(msg);
                }
            });
        }

        @Override
        void hidden() {
            c.unlift();
        }
    }

    // ---------- compose ----------

    static final class Compose extends Screen {
        private String kind;
        private EditText text, titleIn;
        private final ArrayList<Uri> imgs = new ArrayList<>();
        private LinearLayout imgRow, extra;
        private Switch withLog;
        private TextView[] kindChips;
        private boolean sending;
        private TextView sendBtn;
        private final List<View> acts = new ArrayList<>();

        private static final String[] KINDS = {"post", "bug", "config", "keymap", "gun"};
        private LinearLayout gunPick;
        private TextView gunState;
        private JSONObject gunShare;
        private TextView kmState;

        Compose(Community c, String kind) {
            super(c);
            this.kind = kind;
            sendBtn = w.btn(Str.t("发布", "Post"), true, v -> send());
            acts.add(sendBtn);
        }

        @Override
        String title() {
            return Str.t("发帖", "New post");
        }

        @Override
        List<View> actions() {
            return acts;
        }

        @Override
        View build() {
            LinearLayout col = column();
            LinearLayout chips = k.hbox();
            final String[] ks = KINDS;
            final String[] ls = {Str.t("帖子", "Post"), Str.t("反馈问题", "Bug report"), Str.t("分享配置", "Share settings"), Str.t("分享键位", "Share controls"), Str.t("分享枪械", "Share weapon")};
            kindChips = new TextView[ks.length];
            for (int i = 0; i < ks.length; i++) {
                final String kk = ks[i];
                kindChips[i] = w.chip(ls[i], kk.equals(kind), v -> setKind(kk));
                chips.addView(kindChips[i], k.lp(WRAP, k.dp(30), 0, 0, 6, 0));
            }
            HorizontalScrollView chipScroll = new HorizontalScrollView(c.act);
            chipScroll.setHorizontalScrollBarEnabled(false);
            chipScroll.setOverScrollMode(View.OVER_SCROLL_NEVER);
            chipScroll.addView(chips);
            col.addView(chipScroll, k.lp(MATCH, WRAP));
            text = w.input("", true);
            text.setMinLines(4);
            text.setMaxLines(10);
            c.watchInput(text);
            text.addTextChangedListener(new TextWatcher() {
                @Override
                public void beforeTextChanged(CharSequence s, int a, int b, int d) {
                }

                @Override
                public void onTextChanged(CharSequence s, int a, int b, int d) {
                }

                @Override
                public void afterTextChanged(Editable s) {
                    Me.saveDraft(kind, s.toString());
                }
            });
            Grow.watch(text);
            col.addView(text, k.lp(MATCH, WRAP, 0, 10, 0, 0));
            Grow.Panel stk = new Grow.Panel(c, text);
            LinearLayout tools = k.hbox();
            tools.addView(stk.button, k.lp(k.dp(40), k.dp(40), -8, 0, 0, 0));
            col.addView(tools, k.lp(MATCH, WRAP, 0, 4, 0, 0));
            col.addView(stk.view, k.lp(MATCH, WRAP, 0, 4, 0, 0));
            extra = k.vbox();
            extra.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
            col.addView(extra, k.lp(MATCH, WRAP));
            imgRow = k.hbox();
            HorizontalImages();
            col.addView(imgRow, k.lp(MATCH, WRAP, 0, 10, 0, 0));
            TextView tip = k.para(Str.t("审核后公开，草稿自动保存", "Reviewed before it goes public. Drafts save automatically."), 12, Kit.MUTED, 3);
            col.addView(tip, k.lp(MATCH, WRAP, 0, 12, 0, 0));
            setKind(kind);
            return scroll(col);
        }

        private void HorizontalImages() {
            imgRow.removeAllViews();
            int size = k.dp(64);
            for (int i = 0; i < imgs.size(); i++) {
                final Uri u = imgs.get(i);
                FrameLayout f = new FrameLayout(c.act);
                ImageView iv = new ImageView(c.act);
                iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
                iv.setBackground(k.round(Kit.TRACK, 8));
                iv.setOutlineProvider(android.view.ViewOutlineProvider.BACKGROUND);
                iv.setClipToOutline(true);
                iv.setImageURI(u);
                f.addView(iv, new FrameLayout.LayoutParams(MATCH, MATCH));
                FrameLayout x = w.iconBtn("close", 0xFFFFFFFF, v -> {
                    imgs.remove(u);
                    HorizontalImages();
                });
                x.setBackground(Kit.oval(0x99000000));
                FrameLayout.LayoutParams xl = new FrameLayout.LayoutParams(k.dp(24), k.dp(24), Gravity.TOP | Gravity.END);
                f.addView(x, xl);
                imgRow.addView(f, k.lp(size, size, 0, 0, 6, 0));
            }
            final int max = maxImgs();
            if (imgs.size() < max) {
                FrameLayout add = new FrameLayout(c.act);
                add.setBackground(k.round(Kit.TRACK, 8, Kit.LINE_STRONG));
                add.addView(w.icon("plus", Kit.SUB, 22), new FrameLayout.LayoutParams(k.dp(22), k.dp(22), Gravity.CENTER));
                k.pressable(add, 8, v -> c.pick(max - imgs.size(), uris -> {
                    for (Uri u : uris) if (imgs.size() < max) imgs.add(u);
                    HorizontalImages();
                }));
                imgRow.addView(add, k.lp(size, size));
            }
        }

        private int maxImgs() {
            return "post".equals(kind) || "keymap".equals(kind) || "gun".equals(kind) ? 9 : 4;
        }

        private void setKind(String kk) {
            String cur = text.getText().toString();
            if (!cur.isEmpty() || Me.draft(kind).isEmpty()) Me.saveDraft(kind, cur);
            kind = kk;
            for (int i = 0; i < KINDS.length; i++) w.chipOn(kindChips[i], KINDS[i].equals(kk));
            text.setText(Me.draft(kk));
            text.setSelection(text.getText().length());
            text.setHint("bug".equals(kk) ? Str.t("遇到了什么问题？在哪一步出现的？能稳定复现吗？", "What went wrong, and when?")
                    : "config".equals(kk) ? Str.t("说说这套配置的效果，比如帧率、发热、画质", "How does it play? FPS, heat, looks")
                    : "keymap".equals(kk) ? Str.t("说说这套键位适合什么打法，最好带上截图", "What playstyle is it for? Screenshots help")
                    : "gun".equals(kk) ? Str.t("说说这把枪适合什么距离、怎么打", "What range is it for, how does it play?")
                    : Str.t("分享点什么\u2026", "Share something\u2026"));
            extra.removeAllViews();
            gunPick = null;
            gunState = null;
            gunShare = null;
            if ("bug".equals(kk)) {
                withLog = w.toggle(true);
                extra.addView(w.row("doc", Str.t("附带这次的运行日志", "Attach this session's log"), null, withLog, v -> withLog.toggle()), k.lp(MATCH, WRAP, 0, 10, 0, 0));
                extra.getChildAt(0).setBackground(k.round(Kit.CARD, 10, Kit.LINE));
            } else if ("config".equals(kk)) {
                titleIn = w.input(Str.t("给配置起个名字，比如「满帧不烫」", "Name it, e.g. Smooth and cool"), false);
                c.watchInput(titleIn);
                extra.addView(titleIn, k.lp(MATCH, WRAP, 0, 10, 0, 0));
                JSONObject snap = c.owner.configSnapshot();
                Cards.put(snap, "ver", c.scriptBuild());
                extra.addView(c.cards.configBox(null, snap, false, new Tr.Group()), k.lp(MATCH, WRAP, 0, 10, 0, 0));
            } else if ("keymap".equals(kk)) {
                titleIn = w.input(Str.t("给键位起个名字，比如「四指压枪」", "Name it, e.g. Four-finger claw"), false);
                c.watchInput(titleIn);
                extra.addView(titleIn, k.lp(MATCH, WRAP, 0, 10, 0, 0));
                kmState = k.line(Str.t("正在读取你的键位\u2026", "Reading your controls\u2026"), 12, Kit.MUTED, false);
                extra.addView(kmState, k.lp(MATCH, WRAP, 2, 8, 0, 0));
                c.owner.requestKeymap(() -> {
                    if (kmState == null) return;
                    JSONObject km = c.owner.keymap;
                    String err = km == null ? "" : km.optString("err", "");
                    if (km == null || km.optString("data").isEmpty()) kmState.setText(err.isEmpty() ? Str.t("没读到键位。先在游戏设置里保存一次键位再来。", "No controls found. Save your controls in game settings first.") : err);
                    else kmState.setText(Str.en() ? "Ready: " + km.optInt("files") + " file(s)" : "\u5df2\u8bfb\u5230 " + km.optInt("files") + " \u4e2a\u952e\u4f4d\u6587\u4ef6");
                });
            } else if ("gun".equals(kk)) {
                titleIn = w.input(Str.t("给这把枪起个名字，比如「中距离 M4」", "Name it, e.g. Mid-range M4"), false);
                c.watchInput(titleIn);
                extra.addView(titleIn, k.lp(MATCH, WRAP, 0, 10, 0, 0));
                gunState = k.line(Str.t("正在读取背包\u2026", "Reading loadouts\u2026"), 12, Kit.MUTED, false);
                extra.addView(gunState, k.lp(MATCH, WRAP, 2, 8, 0, 0));
                gunPick = k.vbox();
                extra.addView(gunPick, k.lp(MATCH, WRAP, 0, 6, 0, 0));
                final LinearLayout pick = gunPick;
                c.owner.requestGun("list", () -> showGuns(pick));
            }
            HorizontalImages();
        }

        // one row per weapon in the packs, tap a row to read that weapon
        private void showGuns(final LinearLayout pick) {
            if (pick != gunPick || gunState == null) return;
            JSONObject r = c.owner.gun;
            JSONArray list = r == null ? null : r.optJSONArray("list");
            if (list == null || list.length() == 0) {
                gunState.setText(Str.t("没读到背包里的枪，进一次配装页再来", "No weapons found. Open Gear Up once, then try again"));
                return;
            }
            gunState.setText(Str.t("选一把要分享的枪", "Pick a weapon"));
            final List<View> rows = new ArrayList<>();
            for (int n = 0; n < list.length(); n++) {
                final JSONObject it = list.optJSONObject(n);
                if (it == null) continue;
                final int i = it.optInt("i"), wi = it.optInt("w");
                String where = Str.en() ? "Loadout " + (i + 1) + (wi == 1 ? ", secondary" : ", primary") : "\u80cc\u5305 " + (i + 1) + (wi == 1 ? " \u526f\u6b66\u5668" : " \u4e3b\u6b66\u5668");
                String sub = it.optString("name") + (Str.en() ? ", " + it.optInt("n") + " attachments" : "\uff0c" + it.optInt("n") + " \u4e2a\u914d\u4ef6");
                final View[] self = new View[1];
                self[0] = w.row("gun", where, sub, null, v -> {
                    for (View o : rows) o.setBackground(k.round(Kit.CARD, 10, Kit.LINE));
                    self[0].setBackground(k.round(Kit.TRACK, 10, Kit.ACCENT));
                    gunShare = null;
                    gunState.setText(Str.t("正在读取这把枪\u2026", "Reading this weapon\u2026"));
                    c.owner.requestGun("read:" + i + ":" + wi, () -> {
                        if (pick != gunPick || gunState == null) return;
                        JSONObject g = c.owner.gun;
                        gunShare = g == null ? null : g.optJSONObject("share");
                        gunState.setText(gunShare == null ? Str.t("没读到这把枪", "Could not read this weapon") : Str.t("已选好，可以发布", "Ready to post"));
                    });
                });
                self[0].setBackground(k.round(Kit.CARD, 10, Kit.LINE));
                rows.add(self[0]);
                pick.addView(self[0], k.lp(MATCH, WRAP, 0, 0, 0, 6));
            }
        }

        private void send() {
            if (sending) return;
            final String body = text.getText().toString().trim();
            JSONObject km = "keymap".equals(kind) ? c.owner.keymap : null;
            if ("keymap".equals(kind) && (km == null || km.optString("data").isEmpty())) {
                c.owner.toast(Str.t("还没读到键位", "Controls not loaded yet"));
                return;
            }
            if ("gun".equals(kind) && gunShare == null) {
                c.owner.toast(Str.t("先选一把枪", "Pick a weapon first"));
                return;
            }
            if (body.isEmpty() && imgs.isEmpty() && !"config".equals(kind) && !"keymap".equals(kind) && !"gun".equals(kind)) {
                c.owner.toast(Str.t("说点什么吧", "Write something first"));
                return;
            }
            sending = true;
            sendBtn.setAlpha(0.5f);
            c.hideKeyboard();
            final JSONObject meta = new JSONObject();
            if ("config".equals(kind)) {
                JSONObject snap = c.owner.configSnapshot();
                Cards.put(meta, "cfg", snap.optJSONObject("cfg"));
                Cards.put(meta, "names", snap.optJSONObject("names"));
                Cards.put(meta, "ver", c.scriptBuild());
                Cards.put(meta, "title", titleIn == null ? "" : titleIn.getText().toString().trim());
            }
            if (km != null) {
                Cards.put(meta, "data", km.optString("data"));
                Cards.put(meta, "fmt", km.optString("fmt"));
                Cards.put(meta, "count", km.optInt("files"));
                android.util.DisplayMetrics dm = c.act.getResources().getDisplayMetrics();
                JSONObject scr = new JSONObject();
                Cards.put(scr, "w", Math.max(dm.widthPixels, dm.heightPixels));
                Cards.put(scr, "h", Math.min(dm.widthPixels, dm.heightPixels));
                Cards.put(meta, "screen", scr);
                Cards.put(meta, "ver", c.scriptBuild());
                Cards.put(meta, "title", titleIn == null ? "" : titleIn.getText().toString().trim());
            }
            if ("gun".equals(kind) && gunShare != null) {
                for (String key : new String[]{"g", "names", "ref", "bp", "slot"}) Cards.put(meta, key, gunShare.opt(key));
                Cards.put(meta, "ver", c.scriptBuild());
                Cards.put(meta, "title", titleIn == null ? "" : titleIn.getText().toString().trim());
            }
            if ("bug".equals(kind)) {
                Cards.put(meta, "ver", c.scriptBuild());
                Cards.put(meta, "channel", c.spec.optBoolean("test") ? "test" : "release");
                if (withLog != null && withLog.isChecked()) {
                    c.owner.toast(Str.t("正在打包日志\u2026", "Packing the log\u2026"));
                    c.requestLog(new Net.Done() {
                        @Override
                        public void ok(Object d) {
                            Cards.put(meta, "log", String.valueOf(d));
                            uploadThen(body, meta);
                        }

                        @Override
                        public void fail(String msg, String code) {
                            done(msg);
                        }
                    });
                    return;
                }
            }
            uploadThen(body, meta);
        }

        private void uploadThen(final String body, final JSONObject meta) {
            final ArrayList<Uri> todo = new ArrayList<>(imgs);
            final JSONArray ids = new JSONArray();
            if (!todo.isEmpty()) c.owner.toast(Str.en() ? "Uploading " + todo.size() + " image(s)\u2026" : "\u6b63\u5728\u4e0a\u4f20 " + todo.size() + " \u5f20\u56fe\u7247\u2026");
            uploadNext(todo, ids, () -> {
                JSONObject b = Net.obj("kind", kind, "content", body, "images", ids, "meta", meta, "dev", c.devInfo());
                Net.post("/posts", b, new Net.Done() {
                    @Override
                    public void ok(Object d) {
                        JSONObject p = (JSONObject) d;
                        Me.saveDraft(kind, "");
                        text.setText("");
                        sending = false;
                        c.owner.toast("pending".equals(p.optString("status")) ? Str.t("已发出，审核通过后大家就能看到", "Posted. It goes public after review") : Str.t("已发布", "Posted"));
                        c.pop();
                        Screen base = c.base(c.section());
                        if (base instanceof Feed) ((Feed) base).refresh();
                    }

                    @Override
                    public void fail(String msg, String code) {
                        done(msg);
                    }
                });
            });
        }

        private void uploadNext(final ArrayList<Uri> todo, final JSONArray ids, final Runnable then) {
            if (todo.isEmpty()) {
                then.run();
                return;
            }
            final Uri u = todo.remove(0);
            Net.POOL.execute(() -> {
                final byte[] jpg = c.readImage(u);
                Ui.MAIN.post(() -> {
                    if (jpg == null) {
                        done(Str.t("有张图读不出来，去掉它再试", "One image could not be read"));
                        return;
                    }
                    Net.upload("/uploads", jpg, new Net.Done() {
                        @Override
                        public void ok(Object d) {
                            ids.put(((JSONObject) d).optInt("id"));
                            uploadNext(todo, ids, then);
                        }

                        @Override
                        public void fail(String msg, String code) {
                            done(msg);
                        }
                    });
                });
            });
        }

        private void done(String msg) {
            sending = false;
            sendBtn.setAlpha(1f);
            c.owner.toast(msg);
        }

        @Override
        void hidden() {
            if (text != null) Me.saveDraft(kind, text.getText().toString());
            c.unlift();
        }
    }

    // ---------- search ----------

    static final class Search extends Screen {
        private EditText q;
        private Paged pg;
        private LinearLayout users;
        private String kw = "";

        Search(Community c) {
            super(c);
        }

        @Override
        String title() {
            return Str.t("搜索", "Search");
        }

        @Override
        View build() {
            LinearLayout col = k.vbox();
            col.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
            LinearLayout top = k.hbox();
            top.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
            top.setPadding(k.dp(14), k.dp(10), k.dp(10), k.dp(6));
            q = w.input(Str.t("搜帖子内容或昵称", "Posts or nicknames"), false);
            q.setImeOptions(EditorInfo.IME_ACTION_SEARCH | EditorInfo.IME_FLAG_NO_EXTRACT_UI | EditorInfo.IME_FLAG_NO_FULLSCREEN);
            q.setOnEditorActionListener((v, id, ev) -> {
                run();
                return true;
            });
            c.watchInput(q);
            top.addView(q, k.lp(0, k.dp(40), 1f));
            top.addView(w.btn(Str.t("搜索", "Search"), true, v -> run()), k.lp(WRAP, k.dp(36), 8, 0, 0, 0));
            col.addView(top, k.lp(MATCH, WRAP));
            pg = new Paged(c, (cur, p) -> {
                if (kw.isEmpty()) {
                    p.got(new ArrayList<>(), "");
                    return;
                }
                Net.get("/search?q=" + Net.q(kw) + "&page=" + num(cur), new Net.Done() {
                    @Override
                    public void ok(Object d) {
                        JSONObject r = (JSONObject) d;
                        JSONArray us = r.optJSONArray("users");
                        if (us != null && cur.isEmpty()) paintUsers(us);
                        List<View> out = new ArrayList<>();
                        JSONArray items = r.optJSONArray("items");
                        for (int i = 0; items != null && i < items.length(); i++) out.add(postConv(c).view(items.optJSONObject(i), p));
                        p.got(out, String.valueOf(r.optInt("next")));
                    }

                    @Override
                    public void fail(String msg, String code) {
                        p.fail(msg);
                    }
                });
            });
            pg.empty = Str.t("输入关键词后点搜索", "Type something and search");
            users = k.vbox();
            pg.header(users);
            pg.start();
            col.addView(pg.lv, k.lp(MATCH, 0, 1f));
            return col;
        }

        private void run() {
            String s = q.getText().toString().trim();
            if (s.isEmpty()) return;
            kw = s;
            c.hideKeyboard();
            users.removeAllViews();
            pg.empty = Str.t("没有找到相关帖子", "No matching posts");
            pg.reset();
        }

        private void paintUsers(JSONArray us) {
            users.removeAllViews();
            for (int i = 0; i < us.length(); i++) {
                final JSONObject u = us.optJSONObject(i);
                LinearLayout r = k.hbox();
                r.setPadding(k.dp(14), k.dp(8), k.dp(14), k.dp(8));
                r.addView(w.avatar(u, 36));
                LinearLayout tx = k.vbox();
                tx.addView(k.line(u.optString("nickname"), 14, Kit.TEXT, true), k.lp(MATCH, WRAP));
                tx.addView(k.line(Str.en() ? u.optInt("followers") + " followers, " + u.optInt("posts") + " posts" : u.optInt("followers") + " \u7c89\u4e1d\uff0c" + u.optInt("posts") + " \u5e16\u5b50", 12, Kit.MUTED, false), k.lp(MATCH, WRAP, 0, 3, 0, 0));
                r.addView(tx, k.lp(0, WRAP, 1f, 10, 0, 0, 0));
                k.pressable(r, 10, v -> c.cards.openUser(u));
                users.addView(r, k.lp(MATCH, WRAP));
            }
            if (us.length() > 0) users.addView(k.hair(), k.lp(MATCH, 1, 14, 4, 14, 4));
        }

        @Override
        void hidden() {
            c.unlift();
        }
    }

    // ---------- profile (self / others) ----------

    static View profileHead(final Community c, final JSONObject u, View tail) {
        Kit k = c.k;
        W w = c.w;
        LinearLayout box = k.vbox();
        box.setPadding(k.dp(16), k.dp(14), k.dp(16), k.dp(10));
        LinearLayout top = k.hbox();
        top.addView(w.avatar(u, 56));
        LinearLayout tx = k.vbox();
        LinearLayout nr = k.hbox();
        nr.addView(k.line(u.optString("nickname"), 17, Kit.TEXT, true), k.lp(WRAP, WRAP));
        Grow.addLv(k, nr, u);
        if (u.optBoolean("dev")) nr.addView(w.tag(Str.t("开发者", "Dev"), Kit.ACCENT));
        tx.addView(nr, k.lp(MATCH, WRAP));
        String bio = u.optBoolean("banned") ? Str.t("该账号已被封禁", "This account is banned") : u.optString("bio", "");
        TextView b = k.para(bio.isEmpty() ? Str.t("这个人很低调，什么都没写", "No bio yet") : bio, 12.5f, Kit.SUB, 2);
        W.ellipsize(b, 2);
        tx.addView(b, k.lp(MATCH, WRAP, 0, 5, 0, 0));
        top.addView(tx, k.lp(0, WRAP, 1f, 14, 0, 0, 0));
        if (tail != null) top.addView(tail, k.lp(WRAP, k.dp(34), 8, 0, 0, 0));
        box.addView(top, k.lp(MATCH, WRAP));
        LinearLayout stats = k.hbox();
        stats.addView(stat(k, u.optInt("posts"), Str.t("帖子", "Posts")));
        stats.addView(stat(k, u.optInt("following"), Str.t("关注", "Following")));
        stats.addView(stat(k, u.optInt("followers"), Str.t("粉丝", "Followers")));
        box.addView(stats, k.lp(MATCH, WRAP, 70, 10, 0, 0));
        return box;
    }

    private static View stat(Kit k, int n, String label) {
        LinearLayout l = k.hbox();
        l.addView(k.line(Str.num(n), 14, Kit.TEXT, true), k.lp(WRAP, WRAP));
        l.addView(k.line(label, 12, Kit.MUTED, false), k.lp(WRAP, WRAP, 4, 0, 18, 0));
        return l;
    }

    static final class Mine extends Screen {
        private Paged pg;
        private String tab = "posts";
        private LinearLayout head;

        Mine(Community c) {
            super(c);
        }

        @Override
        String title() {
            return Str.t("我的", "Me");
        }

        @Override
        View build() {
            head = k.vbox();
            pg = new Paged(c, (cur, p) -> {
                if (Me.user == null) {
                    p.got(new ArrayList<>(), "");
                    return;
                }
                switch (tab) {
                    case "favs":
                        Net.get("/me/favorites?before=" + num(cur), listCb(c, p, "next", postConv(c)));
                        return;
                    case "follow":
                        Net.get("/me/following", new Net.Done() {
                            @Override
                            public void ok(Object d) {
                                JSONArray a = Net.arr(d);
                                List<View> out = new ArrayList<>();
                                for (int i = 0; i < a.length(); i++) out.add(userRow(c, a.optJSONObject(i)));
                                p.got(out, "");
                            }

                            @Override
                            public void fail(String msg, String code) {
                                p.fail(msg);
                            }
                        });
                        return;
                    default:
                        Net.get("/users/" + Me.id() + "/posts?before=" + num(cur), listCb(c, p, "next", postConv(c)));
                }
            });
            pg.empty = Str.t("还没有发过帖子", "No posts yet");
            pg.header(head);
            paintHead();
            if (Me.user == null) {
                Net.get("/me", new Net.Done() {
                    @Override
                    public void ok(Object d) {
                        Me.set((JSONObject) d);
                        paintHead();
                        pg.reset();
                    }

                    @Override
                    public void fail(String msg, String code) {
                        if ("unauthorized".equals(code)) c.signedChanged();
                        else c.owner.toast(msg);
                    }
                });
            }
            pg.start();
            return pg.lv;
        }

        private void paintHead() {
            head.removeAllViews();
            if (Me.user == null) return;
            TextView edit = w.btn(Str.t("编辑资料", "Edit"), false, v -> c.push(new EditProfile(c, this)));
            head.addView(profileHead(c, Me.user, edit), k.lp(MATCH, WRAP));
            head.addView(Grow.card(c, null), k.lp(MATCH, WRAP, 16, 0, 16, 10));
            LinearLayout tabs = k.hbox();
            tabs.setPadding(k.dp(14), 0, k.dp(14), k.dp(6));
            final String[] ks = {"posts", "favs", "follow"};
            final String[] ls = {Str.t("我的帖子", "Posts"), Str.t("收藏", "Saved"), Str.t("关注的人", "Following")};
            final TextView[] cs = new TextView[3];
            for (int i = 0; i < 3; i++) {
                final String kk = ks[i];
                cs[i] = w.chip(ls[i], kk.equals(tab), null);
                k.pressable(cs[i], 8, v -> {
                    if (kk.equals(tab)) return;
                    tab = kk;
                    for (int j = 0; j < 3; j++) w.chipOn(cs[j], ks[j].equals(kk));
                    pg.empty = "favs".equals(kk) ? Str.t("还没有收藏", "Nothing saved yet") : "follow".equals(kk) ? Str.t("还没有关注任何人", "Not following anyone") : Str.t("还没有发过帖子", "No posts yet");
                    pg.reset();
                });
                tabs.addView(cs[i], k.lp(WRAP, k.dp(30), 0, 0, 6, 0));
            }
            head.addView(tabs, k.lp(MATCH, WRAP));
        }

        void refresh() {
            paintHead();
            if (pg != null) pg.reset();
        }

        @Override
        void reselect() {
            if (pg != null) pg.lv.smoothScrollToPosition(0);
        }
    }

    static View userRow(final Community c, final JSONObject u) {
        LinearLayout r = c.k.hbox();
        r.setPadding(c.k.dp(16), c.k.dp(8), c.k.dp(16), c.k.dp(8));
        r.addView(c.w.avatar(u, 36));
        r.addView(c.k.line(u.optString("nickname"), 14, Kit.TEXT, true), c.k.lp(0, WRAP, 1f, 12, 0, 0, 0));
        c.k.pressable(r, 10, v -> c.cards.openUser(u));
        return r;
    }

    static final class Profile extends Screen {
        private final int uid;
        private Paged pg;
        private LinearLayout head;
        private JSONObject user;

        Profile(Community c, int uid) {
            super(c);
            this.uid = uid;
        }

        @Override
        String title() {
            return Str.t("主页", "Profile");
        }

        @Override
        View build() {
            head = k.vbox();
            pg = new Paged(c, (cur, p) -> Net.get("/users/" + uid + "/posts?before=" + num(cur), listCb(c, p, "next", postConv(c))));
            pg.empty = Str.t("还没有发过帖子", "No posts yet");
            pg.header(head);
            Net.get("/users/" + uid, new Net.Done() {
                @Override
                public void ok(Object d) {
                    user = (JSONObject) d;
                    paint();
                }

                @Override
                public void fail(String msg, String code) {
                    c.owner.toast(msg);
                }
            });
            pg.start();
            return pg.lv;
        }

        private void paint() {
            head.removeAllViews();
            View tail = null;
            if (!user.optBoolean("isMe")) {
                LinearLayout t = k.hbox();
                final boolean following = user.optBoolean("isFollowing");
                t.addView(w.btn(following ? Str.t("已关注", "Following") : Str.t("关注", "Follow"), !following, v -> follow(!following)), k.lp(WRAP, k.dp(34)));
                t.addView(w.iconBtn("more", Kit.SUB, v -> more()), k.lp(k.dp(34), k.dp(34), 4, 0, 0, 0));
                tail = t;
            }
            head.addView(profileHead(c, user, tail), k.lp(MATCH, WRAP));
            head.addView(k.hair(), k.lp(MATCH, 1, 14, 0, 14, 0));
        }

        private void follow(final boolean on) {
            if (!c.needLogin()) return;
            Net.post("/users/" + uid + "/follow", Net.obj("on", on ? "1" : "0"), new Net.Done() {
                @Override
                public void ok(Object d) {
                    Cards.put(user, "isFollowing", on);
                    Cards.put(user, "followers", ((JSONObject) d).optInt("followers"));
                    paint();
                    c.owner.toast(on ? Str.t("已关注，他发帖会出现在「关注」里", "Following") : Str.t("已取消关注", "Unfollowed"));
                }

                @Override
                public void fail(String msg, String code) {
                    c.owner.toast(msg);
                }
            });
        }

        private void more() {
            final boolean blocked = user.optBoolean("isBlocked");
            c.menu(null, new String[]{blocked ? Str.t("解除屏蔽", "Unblock") : Str.t("屏蔽这个人", "Block")}, new int[]{blocked ? 0 : Kit.RED}, new Runnable[]{() -> {
                if (blocked) {
                    Net.post("/users/" + uid + "/block", Net.obj("on", "0"), new Net.Done() {
                        @Override
                        public void ok(Object d) {
                            Cards.put(user, "isBlocked", false);
                            c.owner.toast(Str.t("已解除屏蔽", "Unblocked"));
                        }

                        @Override
                        public void fail(String msg, String code) {
                            c.owner.toast(msg);
                        }
                    });
                } else {
                    c.cards.block(user, () -> {
                        Cards.put(user, "isBlocked", true);
                        Cards.put(user, "isFollowing", false);
                        paint();
                    });
                }
            }});
        }
    }

    static final class EditProfile extends Screen {
        private final Mine back;
        private EditText nick, bio;
        private FrameLayout avHolder;
        private final List<View> acts = new ArrayList<>();

        EditProfile(Community c, Mine back) {
            super(c);
            this.back = back;
            acts.add(w.btn(Str.t("保存", "Save"), true, v -> save()));
        }

        @Override
        String title() {
            return Str.t("编辑资料", "Edit profile");
        }

        @Override
        List<View> actions() {
            return acts;
        }

        @Override
        View build() {
            LinearLayout col = column();
            LinearLayout avRow = k.hbox();
            avHolder = new FrameLayout(c.act);
            avHolder.addView(w.avatar(Me.user, 60));
            avRow.addView(avHolder, k.lp(k.dp(60), k.dp(60)));
            avRow.addView(w.btn(Str.t("更换头像", "Change photo"), false, v -> c.pick(1, uris -> avatar(uris.get(0)))), k.lp(WRAP, k.dp(34), 14, 0, 0, 0));
            col.addView(avRow, k.lp(MATCH, WRAP));
            col.addView(w.label(Str.t("昵称", "Nickname")), k.lp(MATCH, WRAP, 0, 16, 0, 6));
            nick = w.input("", false);
            nick.setText(Me.user == null ? "" : Me.user.optString("nickname"));
            c.watchInput(nick);
            col.addView(nick, k.lp(MATCH, WRAP));
            col.addView(w.label(Str.t("简介", "Bio")), k.lp(MATCH, WRAP, 0, 14, 0, 6));
            bio = w.input(Str.t("一句话介绍自己", "A line about you"), true);
            bio.setText(Me.user == null ? "" : Me.user.optString("bio"));
            bio.setMinLines(2);
            c.watchInput(bio);
            col.addView(bio, k.lp(MATCH, WRAP));
            return scroll(col);
        }

        private void avatar(final Uri u) {
            c.owner.toast(Str.t("正在上传头像\u2026", "Uploading\u2026"));
            Net.POOL.execute(() -> {
                final byte[] jpg = c.readImage(u);
                Ui.MAIN.post(() -> {
                    if (jpg == null) {
                        c.owner.toast(Str.t("这张图读不出来，换一张试试", "Could not read that image"));
                        return;
                    }
                    Net.upload("/me/avatar", jpg, new Net.Done() {
                        @Override
                        public void ok(Object d) {
                            Cards.put(Me.user, "avatar", ((JSONObject) d).optString("avatar"));
                            avHolder.removeAllViews();
                            avHolder.addView(w.avatar(Me.user, 60));
                            c.owner.toast(Str.t("头像已更新", "Photo updated"));
                            back.refresh();
                        }

                        @Override
                        public void fail(String msg, String code) {
                            c.owner.toast(msg);
                        }
                    });
                });
            });
        }

        private void save() {
            c.hideKeyboard();
            Net.post("/me/profile", Net.obj("nickname", nick.getText().toString(), "bio", bio.getText().toString()), new Net.Done() {
                @Override
                public void ok(Object d) {
                    Me.set((JSONObject) d);
                    c.owner.toast(Str.t("已保存", "Saved"));
                    back.refresh();
                    c.pop();
                }

                @Override
                public void fail(String msg, String code) {
                    c.owner.toast(msg);
                }
            });
        }

        @Override
        void hidden() {
            c.unlift();
        }
    }

    // ---------- login / register / reset password ----------

    static final class Login extends Screen {
        private EditText user, pass;
        private String ticket = "";

        Login(Community c) {
            super(c);
        }

        @Override
        String title() {
            return Str.t("登录", "Sign in");
        }

        @Override
        View build() {
            LinearLayout col = column();
            col.setPadding(k.dp(20), k.dp(16), k.dp(20), k.dp(20));
            col.addView(k.para(Str.t("和网页版社区同一个账号", "Same account as the website"), 13, Kit.SUB, 3), k.lp(MATCH, WRAP));
            user = w.input(Str.t("账号或邮箱", "Account or email"), false);
            pass = w.password(Str.t("密码", "Password"));
            c.watchInput(user);
            c.watchInput(pass);
            col.addView(user, k.lp(MATCH, k.dp(42), 0, 14, 0, 0));
            col.addView(pass, k.lp(MATCH, k.dp(42), 0, 10, 0, 0));
            col.addView(w.btn(Str.t("登录", "Sign in"), true, v -> go()), k.lp(MATCH, k.dp(42), 0, 14, 0, 0));
            LinearLayout links = k.hbox();
            links.addView(w.ghost(Str.t("注册新账号", "Create account"), Kit.ACCENT, v -> c.push(new Register(c))), k.lp(WRAP, k.dp(36)));
            links.addView(new View(c.act), k.lp(0, 1, 1f));
            links.addView(w.ghost(Str.t("忘记密码", "Forgot password"), Kit.SUB, v -> c.push(new Reset(c))), k.lp(WRAP, k.dp(36)));
            col.addView(links, k.lp(MATCH, WRAP, 0, 8, 0, 0));
            return scroll(col);
        }

        private void go() {
            final String u = user.getText().toString().trim(), p = pass.getText().toString();
            if (u.isEmpty() || p.isEmpty()) {
                c.owner.toast(Str.t("账号和密码都要填", "Fill in both fields"));
                return;
            }
            c.hideKeyboard();
            Net.post("/auth/login", Net.obj("login", u, "password", p, "ticket", ticket), new Net.Done() {
                @Override
                public void ok(Object d) {
                    JSONObject r = (JSONObject) d;
                    Net.setToken(r.optString("token"));
                    Me.set(r.optJSONObject("user"));
                    c.owner.toast(Str.t("欢迎回来", "Welcome back"));
                    c.signedChanged();
                }

                @Override
                public void fail(String msg, String code) {
                    ticket = "";
                    if ("need_captcha".equals(code) || "captcha_required".equals(code)) {
                        c.owner.toast(msg);
                        c.captcha(t -> {
                            ticket = t;
                            go();
                        });
                    } else c.owner.toast(msg);
                }
            });
        }

        @Override
        void hidden() {
            c.unlift();
        }
    }

    // send code: captcha first, then the email, button counts down 60 s
    static void sendCode(final Community c, final EditText email, final String purpose, final TextView btn) {
        final String e = email.getText().toString().trim();
        if (!e.contains("@")) {
            c.owner.toast(Str.t("先填邮箱", "Enter your email first"));
            return;
        }
        if (btn.getTag() != null) return;
        c.captcha(ticket -> Net.post("/auth/email-code", Net.obj("email", e, "purpose", purpose, "ticket", ticket), new Net.Done() {
            @Override
            public void ok(Object d) {
                c.owner.toast(Str.t("验证码已发送，去邮箱看看（也看看垃圾箱）", "Code sent. Check your inbox and spam"));
                final int[] left = {60};
                btn.setTag("cool");
                btn.setAlpha(0.5f);
                final Runnable[] tick = new Runnable[1];
                tick[0] = () -> {
                    if (left[0] <= 0) {
                        btn.setTag(null);
                        btn.setAlpha(1f);
                        btn.setText(Str.t("重新发送", "Resend"));
                        return;
                    }
                    btn.setText(left[0] + "s");
                    left[0]--;
                    btn.postDelayed(tick[0], 1000);
                };
                tick[0].run();
            }

            @Override
            public void fail(String msg, String code) {
                c.owner.toast(msg);
            }
        }));
    }

    static final class Register extends Screen {
        private EditText account, nick, email, code, pass;

        Register(Community c) {
            super(c);
        }

        @Override
        String title() {
            return Str.t("注册", "Create account");
        }

        @Override
        View build() {
            LinearLayout col = column();
            col.setPadding(k.dp(20), k.dp(14), k.dp(20), k.dp(20));
            col.addView(k.para(Str.t("一台设备只能注册一个账号", "One account per device"), 12.5f, Kit.SUB, 3), k.lp(MATCH, WRAP));
            account = field(col, Str.t("账号（4 到 20 位字母、数字、下划线）", "Account (4-20 letters, digits, _)"));
            nick = field(col, Str.t("昵称", "Nickname"));
            email = field(col, Str.t("邮箱", "Email"));
            LinearLayout cr = k.hbox();
            cr.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
            code = w.input(Str.t("邮箱验证码", "Email code"), false);
            code.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
            c.watchInput(code);
            cr.addView(code, k.lp(0, k.dp(42), 1f));
            final TextView[] sb = new TextView[1];
            sb[0] = w.btn(Str.t("发验证码", "Send code"), false, v -> sendCode(c, email, "register", sb[0]));
            cr.addView(sb[0], k.lp(WRAP, k.dp(42), 8, 0, 0, 0));
            col.addView(cr, k.lp(MATCH, WRAP, 0, 10, 0, 0));
            pass = w.password(Str.t("密码（8 位以上，字母加数字）", "Password (8+, letters and digits)"));
            c.watchInput(pass);
            col.addView(pass, k.lp(MATCH, k.dp(42), 0, 10, 0, 0));
            col.addView(w.btn(Str.t("注册并登录", "Create and sign in"), true, v -> go()), k.lp(MATCH, k.dp(42), 0, 16, 0, 0));
            return scroll(col);
        }

        private EditText field(LinearLayout col, String hint) {
            EditText e = w.input(hint, false);
            c.watchInput(e);
            col.addView(e, k.lp(MATCH, k.dp(42), 0, 10, 0, 0));
            return e;
        }

        private void go() {
            JSONObject dev = c.deviceSigned();
            if (dev == null) {
                c.owner.toast(Str.t("拿不到设备信息，重启游戏再试", "Device info missing, restart the game"));
                return;
            }
            c.hideKeyboard();
            Net.post("/auth/register", Net.obj("account", account.getText().toString().trim(), "nickname", nick.getText().toString().trim(),
                    "email", email.getText().toString().trim(), "code", code.getText().toString().trim(), "password", pass.getText().toString(),
                    "device", dev, "dev", c.devInfo()), new Net.Done() {
                @Override
                public void ok(Object d) {
                    JSONObject r = (JSONObject) d;
                    Net.setToken(r.optString("token"));
                    Me.set(r.optJSONObject("user"));
                    c.owner.toast(Str.t("注册成功", "Welcome"));
                    c.signedChanged();
                }

                @Override
                public void fail(String msg, String code) {
                    c.owner.toast(msg);
                }
            });
        }

        @Override
        void hidden() {
            c.unlift();
        }
    }

    static final class Reset extends Screen {
        private EditText email, code, pass;

        Reset(Community c) {
            super(c);
        }

        @Override
        String title() {
            return Str.t("找回密码", "Reset password");
        }

        @Override
        View build() {
            LinearLayout col = column();
            col.setPadding(k.dp(20), k.dp(14), k.dp(20), k.dp(20));
            col.addView(k.para(Str.t("验证码会发到你注册时用的邮箱。", "We'll send a code to your email."), 12.5f, Kit.SUB, 3), k.lp(MATCH, WRAP));
            email = w.input(Str.t("注册邮箱", "Email"), false);
            c.watchInput(email);
            col.addView(email, k.lp(MATCH, k.dp(42), 0, 12, 0, 0));
            LinearLayout cr = k.hbox();
            cr.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
            code = w.input(Str.t("邮箱验证码", "Email code"), false);
            code.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
            c.watchInput(code);
            cr.addView(code, k.lp(0, k.dp(42), 1f));
            final TextView[] sb = new TextView[1];
            sb[0] = w.btn(Str.t("发验证码", "Send code"), false, v -> sendCode(c, email, "reset", sb[0]));
            cr.addView(sb[0], k.lp(WRAP, k.dp(42), 8, 0, 0, 0));
            col.addView(cr, k.lp(MATCH, WRAP, 0, 10, 0, 0));
            pass = w.password(Str.t("新密码", "New password"));
            c.watchInput(pass);
            col.addView(pass, k.lp(MATCH, k.dp(42), 0, 10, 0, 0));
            col.addView(w.btn(Str.t("重设密码", "Reset"), true, v -> go()), k.lp(MATCH, k.dp(42), 0, 16, 0, 0));
            return scroll(col);
        }

        private void go() {
            c.hideKeyboard();
            Net.post("/auth/reset", Net.obj("email", email.getText().toString().trim(), "code", code.getText().toString().trim(), "password", pass.getText().toString()), new Net.Done() {
                @Override
                public void ok(Object d) {
                    c.owner.toast(Str.t("密码已重设，用新密码登录", "Done. Sign in with the new password"));
                    c.pop();
                }

                @Override
                public void fail(String msg, String code) {
                    c.owner.toast(msg);
                }
            });
        }

        @Override
        void hidden() {
            c.unlift();
        }
    }

    // ---------- settings ----------

    static final class Settings extends Screen {
        private LinearLayout col;

        Settings(Community c) {
            super(c);
        }

        @Override
        String title() {
            return Str.t("设置", "Settings");
        }

        @Override
        View build() {
            col = column();
            paint();
            return scroll(col);
        }

        @Override
        void shown() {
            if (col != null) paint();
        }

        private void paint() {
            col.removeAllViews();
            if (Net.signedIn() && Me.user != null) {
                col.addView(w.label(Str.t("账号与安全", "Account")), k.lp(MATCH, WRAP, 0, 4, 0, 8));
                LinearLayout acc = w.card();
                acc.addView(w.row("user", Str.t("账号", "Account"), Me.user.optString("account"), null, null));
                acc.addView(k.hair(), k.lp(MATCH, 1, 12, 0, 12, 0));
                acc.addView(w.row("mail", Str.t("邮箱", "Email"), Me.user.optString("email"), null, null));
                acc.addView(k.hair(), k.lp(MATCH, 1, 12, 0, 12, 0));
                acc.addView(w.row("edit", Str.t("修改密码", "Change password"), null, w.icon("next", Kit.MUTED, 16), v -> c.push(new Password(c))));
                acc.addView(k.hair(), k.lp(MATCH, 1, 12, 0, 12, 0));
                acc.addView(w.row("block", Str.t("屏蔽名单", "Blocked people"), null, w.icon("next", Kit.MUTED, 16), v -> c.push(new Blocks(c))));
                col.addView(acc, k.lp(MATCH, WRAP));

                col.addView(w.label(Str.t("信件提醒", "Letters")), k.lp(MATCH, WRAP, 0, 18, 0, 8));
                LinearLayout nt = w.card();
                JSONObject prefs = Me.user.optJSONObject("prefs");
                JSONObject n = prefs == null ? null : prefs.optJSONObject("notify");
                String[][] items = {{"like", "heart", Str.t("点赞和收藏", "Likes and saves")}, {"comment", "comment", Str.t("评论和回复", "Replies")},
                        {"follow", "users", Str.t("有人关注我", "New followers")}, {"review", "check", Str.t("审核结果和反馈进度", "Reviews and bug updates")}};
                for (int i = 0; i < items.length; i++) {
                    final String key = items[i][0];
                    final Switch s = w.toggle(n == null || n.optBoolean(key, true));
                    s.setOnCheckedChangeListener((b, on) -> savePref(key, on, s));
                    if (i > 0) nt.addView(k.hair(), k.lp(MATCH, 1, 12, 0, 12, 0));
                    nt.addView(w.row(items[i][1], items[i][2], null, s, v -> s.toggle()));
                }
                col.addView(nt, k.lp(MATCH, WRAP));
            } else {
                LinearLayout acc = w.card();
                acc.addView(w.row("user", Str.t("还没登录", "Not signed in"), null, w.btn(Str.t("登录", "Sign in"), true, v -> c.show("me", false)), null));
                col.addView(acc, k.lp(MATCH, WRAP));
            }

            col.addView(w.label(Str.t("流量与存储", "Data")), k.lp(MATCH, WRAP, 0, 18, 0, 8));
            LinearLayout dt = w.card();
            final Switch saver = w.toggle(Me.saver());
            saver.setOnCheckedChangeListener((b, on) -> {
                Me.setSaver(on);
                if (Net.signedIn()) Net.post("/me/prefs", Net.obj("saver", on ? "1" : "0"), new Net.Done() {
                    @Override
                    public void ok(Object d) {
                    }
                });
            });
            dt.addView(w.row("wifi", Str.t("省流量", "Data saver"), Str.t("用流量时只加载小图，点开才看大图", "On mobile data, only small images load"), saver, v -> saver.toggle()));
            dt.addView(k.hair(), k.lp(MATCH, 1, 12, 0, 12, 0));
            final TextView size = k.line("", 12.5f, Kit.SUB, false);
            dt.addView(w.row("trash", Str.t("清理图片缓存", "Clear image cache"), null, size, v -> {
                Net.POOL.execute(() -> {
                    Pics.clearCache();
                    Ui.MAIN.post(() -> {
                        size.setText(mb(0));
                        c.owner.toast(Str.t("已清理", "Cleared"));
                    });
                });
            }));
            Net.POOL.execute(() -> {
                final long b = Pics.cacheBytes();
                Ui.MAIN.post(() -> size.setText(mb(b)));
            });
            col.addView(dt, k.lp(MATCH, WRAP));

            col.addView(w.label(Str.t("关于", "About")), k.lp(MATCH, WRAP, 0, 18, 0, 8));
            LinearLayout ab = w.card();
            ab.addView(w.row("phone", Str.t("手机名称", "Phone names"), Str.t("来自 MobileModels 开源对照表（KHwang9883，CC BY-NC-SA 4.0）", "From the MobileModels list (KHwang9883, CC BY-NC-SA 4.0)"), null, null));
            ab.addView(k.hair(), k.lp(MATCH, 1, 12, 0, 12, 0));
            ab.addView(w.row("translate", Str.t("界面语言", "Language"), Str.t("跟着面板走，点面板右上角的「EN / 中」切换", "Follows the panel. Use EN / 中 at the top right"), null, null));
            col.addView(ab, k.lp(MATCH, WRAP));

            if (Net.signedIn()) {
                LinearLayout out = w.card();
                TextView lo = k.line(Str.t("退出登录", "Sign out"), 14, Kit.RED, true);
                lo.setGravity(Gravity.CENTER);
                k.pressable(lo, 12, v -> c.confirm(Str.t("退出登录？", "Sign out?"), null, Str.t("退出", "Sign out"), true, () -> {
                    Net.post("/auth/logout", null, new Net.Done() {
                        @Override
                        public void ok(Object d) {
                        }
                    });
                    Net.setToken("");
                    Me.clear();
                    c.owner.toast(Str.t("已退出", "Signed out"));
                    c.signedChanged();
                }));
                out.addView(lo, k.lp(MATCH, k.dp(48)));
                col.addView(out, k.lp(MATCH, WRAP, 0, 18, 0, 0));
            }
        }

        private void savePref(final String key, final boolean on, final Switch s) {
            Net.post("/me/prefs", Net.obj("notify", Net.obj(key, on)), new Net.Done() {
                @Override
                public void ok(Object d) {
                    if (Me.user != null) Cards.put(Me.user, "prefs", d);
                }

                @Override
                public void fail(String msg, String code) {
                    c.owner.toast(msg);
                    s.setOnCheckedChangeListener(null);
                    s.setChecked(!on);
                    s.setOnCheckedChangeListener((b, v2) -> savePref(key, v2, s));
                }
            });
        }

        private static String mb(long b) {
            return String.format(java.util.Locale.US, "%.1f MB", b / 1048576f);
        }
    }

    static final class Password extends Screen {
        private EditText old, neu;

        Password(Community c) {
            super(c);
        }

        @Override
        String title() {
            return Str.t("修改密码", "Change password");
        }

        @Override
        View build() {
            LinearLayout col = column();
            old = w.password(Str.t("当前密码", "Current password"));
            neu = w.password(Str.t("新密码（8 位以上，字母加数字）", "New password"));
            c.watchInput(old);
            c.watchInput(neu);
            col.addView(old, k.lp(MATCH, k.dp(42)));
            col.addView(neu, k.lp(MATCH, k.dp(42), 0, 10, 0, 0));
            col.addView(k.para(Str.t("改完后，其他设备上的登录会失效。", "Other devices will be signed out."), 12, Kit.MUTED, 3), k.lp(MATCH, WRAP, 0, 10, 0, 0));
            col.addView(w.btn(Str.t("保存", "Save"), true, v -> {
                c.hideKeyboard();
                Net.post("/me/password", Net.obj("old", old.getText().toString(), "new", neu.getText().toString()), new Net.Done() {
                    @Override
                    public void ok(Object d) {
                        c.owner.toast(Str.t("密码已修改", "Password changed"));
                        c.pop();
                    }

                    @Override
                    public void fail(String msg, String code) {
                        c.owner.toast(msg);
                    }
                });
            }), k.lp(MATCH, k.dp(42), 0, 16, 0, 0));
            return scroll(col);
        }

        @Override
        void hidden() {
            c.unlift();
        }
    }

    static final class Blocks extends Screen {
        private LinearLayout col;

        Blocks(Community c) {
            super(c);
        }

        @Override
        String title() {
            return Str.t("屏蔽名单", "Blocked people");
        }

        @Override
        View build() {
            col = column();
            col.addView(w.spinner(), k.lp(k.dp(24), k.dp(24)));
            Net.get("/me/blocks", new Net.Done() {
                @Override
                public void ok(Object d) {
                    col.removeAllViews();
                    JSONArray a = Net.arr(d);
                    if (a.length() == 0) col.addView(w.empty(Str.t("没有屏蔽任何人", "Nobody blocked")), k.lp(MATCH, WRAP));
                    for (int i = 0; i < a.length(); i++) {
                        final JSONObject u = a.optJSONObject(i);
                        final LinearLayout r = k.hbox();
                        r.setPadding(0, k.dp(6), 0, k.dp(6));
                        r.addView(w.avatar(u, 34));
                        r.addView(k.line(u.optString("nickname"), 14, Kit.TEXT, false), k.lp(0, WRAP, 1f, 12, 0, 0, 0));
                        r.addView(w.btn(Str.t("解除", "Unblock"), false, v -> Net.post("/users/" + u.optInt("id") + "/block", Net.obj("on", "0"), new Net.Done() {
                            @Override
                            public void ok(Object d2) {
                                W.detach(r);
                            }

                            @Override
                            public void fail(String msg, String code) {
                                c.owner.toast(msg);
                            }
                        })), k.lp(WRAP, k.dp(32)));
                        col.addView(r, k.lp(MATCH, WRAP));
                    }
                }

                @Override
                public void fail(String msg, String code) {
                    col.removeAllViews();
                    col.addView(w.empty(msg), k.lp(MATCH, WRAP));
                }
            });
            return scroll(col);
        }
    }

    // ---------- mail ----------

    static final class Letters extends Screen {
        private Paged pg;

        Letters(Community c) {
            super(c);
        }

        @Override
        String title() {
            return Str.t("信件", "Letters");
        }

        @Override
        View build() {
            if (!Net.signedIn()) {
                return w.center(k.para(Str.t("登录后收信件", "Sign in to get letters"), 13, Kit.MUTED, 3),
                        w.btn(Str.t("去登录", "Sign in"), true, v -> c.show("me", false)));
            }
            pg = new Paged(c, (cur, p) -> Net.get("/me/letters?before=" + num(cur), listCb(c, p, "next", (l, pp) -> letter(l))));
            pg.empty = Str.t("还没有信件", "No letters yet");
            pg.start();
            return pg.lv;
        }

        @Override
        void shown() {
            if (!Net.signedIn() || Me.unread == 0) return;
            Net.post("/me/letters/read", null, new Net.Done() {
                @Override
                public void ok(Object d) {
                    Me.unread = 0;
                    c.owner.setMailCount(0);
                }
            });
        }

        @Override
        void reselect() {
            if (pg != null) pg.reset();
        }

        private View letter(final JSONObject l) {
            LinearLayout r = k.hbox();
            r.setGravity(Gravity.TOP);
            r.setPadding(k.dp(14), k.dp(10), k.dp(14), k.dp(10));
            JSONObject a = l.optJSONObject("actor");
            if (a == null) {
                FrameLayout sys = new FrameLayout(c.act);
                sys.setBackground(Kit.oval(0x24E9B949));
                sys.addView(w.icon("bell", Kit.ACCENT, 18), new FrameLayout.LayoutParams(k.dp(18), k.dp(18), Gravity.CENTER));
                r.addView(sys, k.lp(k.dp(36), k.dp(36)));
            } else r.addView(w.avatar(a, 36));
            LinearLayout tx = k.vbox();
            String who = a == null ? Str.t("社区通知", "Community") : a.optString("nickname");
            TextView l1 = k.para(who + "  " + what(l.optString("type")), 13.5f, l.optBoolean("read") ? Kit.SUB : Kit.TEXT, 2);
            tx.addView(l1, k.lp(MATCH, WRAP));
            String ex = l.optString("excerpt", "");
            if (!ex.isEmpty()) {
                TextView e = k.para(ex, 12.5f, Kit.MUTED, 2);
                W.ellipsize(e, 2);
                tx.addView(e, k.lp(MATCH, WRAP, 0, 4, 0, 0));
            }
            tx.addView(k.line(Str.ago(l.optLong("time")), 11.5f, Kit.MUTED, false), k.lp(MATCH, WRAP, 0, 4, 0, 0));
            r.addView(tx, k.lp(0, WRAP, 1f, 12, 0, 0, 0));
            if (!l.optBoolean("read")) {
                View dot = new View(c.act);
                dot.setBackground(Kit.oval(Kit.RED));
                r.addView(dot, k.lp(k.dp(7), k.dp(7), 6, 6, 0, 0));
            }
            final int post = l.optInt("post");
            final String type = l.optString("type");
            k.pressable(r, 10, v -> {
                if ("follow".equals(type) && a != null) c.cards.openUser(a);
                else if (post > 0) c.push(new Detail(c, post, l.optInt("comment") > 0));
                else if ("level".equals(type) || "grow".equals(type)) c.push(new Grow.Ledger(c, "grow".equals(type)));
            });
            return r;
        }

        private static String what(String t) {
            switch (t) {
                case "like_post":
                    return Str.t("赞了你的帖子", "liked your post");
                case "like_comment":
                    return Str.t("赞了你的评论", "liked your reply");
                case "fav":
                    return Str.t("收藏了你的帖子", "saved your post");
                case "comment":
                    return Str.t("评论了你的帖子", "replied to your post");
                case "reply":
                    return Str.t("回复了你", "replied to you");
                case "follow":
                    return Str.t("关注了你", "followed you");
                case "review_ok":
                    return Str.t("你的帖子通过了审核", "your post was approved");
                case "review_reject":
                    return Str.t("你的帖子没有通过审核", "your post was not approved");
                case "bug_state":
                    return Str.t("你的反馈有进展了", "your bug report was updated");
                case "level":
                    return Str.t("等级提升", "level up");
                case "grow":
                    return Str.t("调整了你的经验或积分", "adjusted your XP or points");
                default:
                    return Str.t("提醒了你", "sent you a note");
            }
        }
    }
}
