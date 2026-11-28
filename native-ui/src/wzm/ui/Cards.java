package wzm.ui;

import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Iterator;

import static wzm.ui.Kit.MATCH;
import static wzm.ui.Kit.WRAP;

// Post cards, comments, config cards
final class Cards {
    private final Community c;
    private final Kit k;
    private final W w;

    Cards(Community c) {
        this.c = c;
        this.k = c.k;
        this.w = c.w;
    }

    interface Removed {
        void gone();
    }

    View post(final JSONObject p, final boolean detail, final Removed removed) {
        final LinearLayout card = k.vbox();
        card.setPadding(k.dp(14), k.dp(12), k.dp(10), k.dp(6));
        final JSONObject u = p.optJSONObject("user");

        LinearLayout head = k.hbox();
        View av = w.avatar(u, 34);
        k.tap(av, v -> openUser(u));
        head.addView(av);
        LinearLayout who = k.vbox();
        LinearLayout nameRow = k.hbox();
        TextView name = k.line(u == null ? "" : u.optString("nickname"), 14, Kit.TEXT, true);
        nameRow.addView(name, k.lp(WRAP, WRAP, 0f));
        Grow.addLv(k, nameRow, u);
        if (u != null && u.optBoolean("dev")) nameRow.addView(w.tag(Str.t("开发者", "Dev"), Kit.ACCENT));
        tags(nameRow, p);
        who.addView(nameRow, k.lp(MATCH, WRAP));
        LinearLayout meta = k.hbox();
        long ts = p.optLong("time");
        meta.addView(k.line(detail ? Str.date(ts, true) : Str.ago(ts), 11.5f, Kit.MUTED, false), k.lp(WRAP, WRAP));
        String dev = p.optString("device", "");
        if (!dev.isEmpty()) {
            meta.addView(w.icon("phone", Kit.MUTED, 12), k.lp(k.dp(12), k.dp(12), 10, 0, 3, 0));
            meta.addView(k.line(dev, 11.5f, Kit.MUTED, false), k.lp(0, WRAP, 1f));
        }
        who.addView(meta, k.lp(MATCH, WRAP, 0, 4, 0, 0));
        head.addView(who, k.lp(0, WRAP, 1f, 10, 0, 0, 0));
        head.addView(c.w.iconBtn("more", Kit.MUTED, v -> postMenu(p, removed)), k.lp(k.dp(36), k.dp(36)));
        card.addView(head, k.lp(MATCH, WRAP));

        String text = p.optString("content", "");
        final LinearLayout bodyCol = k.vbox();
        final Tr.Group tr = new Tr.Group();
        if (!text.isEmpty()) {
            final TextView t = k.para(text, 14, Kit.TEXT, 4);
            Grow.set(t, text);
            tr.add(t, text);
            t.setTextIsSelectable(false);
            if (!detail) W.ellipsize(t, 5);
            bodyCol.addView(t, k.lp(MATCH, WRAP, 0, 8, 0, 0));
        }
        if ("config".equals(p.optString("kind"))) bodyCol.addView(configBox(p, p.optJSONObject("meta"), detail, tr), k.lp(MATCH, WRAP, 0, 10, 0, 0));
        if ("keymap".equals(p.optString("kind"))) bodyCol.addView(keymapBox(p, p.optJSONObject("meta"), tr), k.lp(MATCH, WRAP, 0, 10, 0, 0));
        if ("gun".equals(p.optString("kind"))) bodyCol.addView(gunBox(p, p.optJSONObject("meta"), detail, tr), k.lp(MATCH, WRAP, 0, 10, 0, 0));
        JSONArray imgs = p.optJSONArray("images");
        if (imgs != null && imgs.length() > 0) bodyCol.addView(pics(imgs, detail), k.lp(MATCH, WRAP, 0, 10, 0, 0));
        card.addView(bodyCol, k.lp(MATCH, WRAP, 44, 0, 4, 0));

        LinearLayout acts = k.hbox();
        final boolean open = "ok".equals(p.optString("status"));
        acts.addView(toggle(p, "like", "heart", "liked", "likes", Str.t("赞", "Like"), open), k.lp(WRAP, k.dp(36)));
        TextView cm = act("comment", p.optInt("comments") > 0 ? Str.num(p.optInt("comments")) : Str.t("评论", "Reply"), Kit.SUB);
        k.pressable(cm, 8, v -> {
            if (!detail) c.push(new Screens.Detail(c, p.optInt("id"), true));
        });
        acts.addView(cm, k.lp(WRAP, k.dp(36), 6, 0, 0, 0));
        acts.addView(toggle(p, "fav", "star", "faved", "favs", Str.t("收藏", "Save"), open), k.lp(WRAP, k.dp(36), 6, 0, 0, 0));
        acts.addView(new View(c.act), k.lp(0, 1, 1f));
        if (tr.worth()) acts.addView(trButton(tr, true), k.lp(WRAP, k.dp(36), 6, 0, 0, 0));
        if (open) acts.addView(act("eye", Str.num(p.optInt("views")), Kit.MUTED), k.lp(WRAP, k.dp(36), 2, 0, 0, 0));
        card.addView(acts, k.lp(MATCH, WRAP, 38, 4, 0, 0));
        if (!detail) {
            k.pressable(card, 12, v -> c.push(new Screens.Detail(c, p.optInt("id"), false)));
        }
        return card;
    }

    private void tags(LinearLayout row, JSONObject p) {
        if (p.optBoolean("pinned")) row.addView(w.tag(Str.t("置顶", "Pinned"), Kit.ACCENT));
        String kind = p.optString("kind");
        if ("bug".equals(kind)) row.addView(w.tag(Str.t("反馈", "Bug"), Kit.SUB));
        if ("config".equals(kind)) row.addView(w.tag(Str.t("配置", "Config"), Kit.SUB));
        if ("keymap".equals(kind)) row.addView(w.tag(Str.t("键位", "Controls"), Kit.SUB));
        if ("gun".equals(kind)) row.addView(w.tag(Str.t("枪械", "Weapon"), Kit.SUB));
        String st = p.optString("status");
        if ("pending".equals(st)) row.addView(w.tag(Str.t("审核中", "In review"), Kit.SUB));
        if ("rejected".equals(st)) {
            String r = p.optString("reason", "");
            row.addView(w.tag(Str.t("未通过", "Rejected") + (r.isEmpty() ? "" : "\uff1a" + W.clip(r, 14)), Kit.RED));
        }
        if ("bug".equals(kind) && p.optInt("bugState") > 0)
            row.addView(w.tag(p.optInt("bugState") == 2 ? Str.t("已修复", "Fixed") : Str.t("处理中", "In progress"), p.optInt("bugState") == 2 ? Kit.GREEN : Kit.ACCENT));
    }

    private TextView trButton(final Tr.Group tr, boolean withIcon) {
        final String go = Str.t("翻译", "Translate"), back = Str.t("原文", "Original");
        final TextView b = withIcon ? act("translate", go, Kit.SUB) : w.ghost(go, Kit.SUB, null);
        View.OnClickListener click = v -> {
            if (tr.busy) return;
            if (tr.shown) {
                tr.original();
                b.setText(go);
                return;
            }
            b.setText(Str.t("翻译中", "Translating"));
            b.setAlpha(0.6f);
            tr.translate(ok -> {
                b.setAlpha(1f);
                b.setText(ok ? back : go);
                if (!ok) c.owner.toast(Str.t("翻译没成功，稍后再试", "Translation failed, try again later"));
            });
        };
        k.pressable(b, 8, click);
        return b;
    }

    private TextView act(String icon, String text, int color) {
        TextView t = k.line(text, 12.5f, color, false);
        t.setGravity(Gravity.CENTER_VERTICAL);
        t.setPadding(k.dp(8), 0, k.dp(10), 0);
        Icons.Line d = (Icons.Line) Icons.get(icon, color, k.density);
        d.setBounds(0, 0, k.dp(17), k.dp(17));
        t.setCompoundDrawables(d, null, null, null);
        t.setCompoundDrawablePadding(k.dp(5));
        return t;
    }

    // like / save: update the UI first, revert if the request fails
    private View toggle(final JSONObject p, final String kind, String icon, final String flag, final String countKey, final String word, final boolean open) {
        final TextView t = act(icon, "", Kit.SUB);
        final Runnable paint = () -> {
            boolean on = p.optBoolean(flag);
            int n = p.optInt(countKey);
            int col = on ? ("like".equals(kind) ? 0xFFFF6B7A : Kit.ACCENT) : Kit.SUB;
            t.setText(n > 0 ? Str.num(n) : word);
            t.setTextColor(col);
            Icons.Line d = (Icons.Line) t.getCompoundDrawables()[0];
            d.setColor(col);
            d.setFilled(on);
        };
        paint.run();
        k.pressable(t, 8, v -> {
            if (!open) {
                c.owner.toast(Str.t("审核通过后才能互动", "Available after review"));
                return;
            }
            if (!c.needLogin() || t.getTag() != null) return;
            final boolean was = p.optBoolean(flag);
            final int before = p.optInt(countKey);
            put(p, flag, !was);
            put(p, countKey, Math.max(0, before + (was ? -1 : 1)));
            paint.run();
            if (!was && Kit.motion()) {
                t.setScaleX(0.86f);
                t.setScaleY(0.86f);
                t.animate().scaleX(1f).scaleY(1f).setDuration(240).setInterpolator(Kit.ENTER).start();
            }
            t.setTag("busy");
            Net.post("/posts/" + p.optInt("id") + "/" + kind, Net.obj("on", was ? "0" : "1"), new Net.Done() {
                @Override
                public void ok(Object d) {
                    t.setTag(null);
                    JSONObject r = (JSONObject) d;
                    put(p, flag, r.optBoolean("like".equals(kind) ? "liked" : "faved"));
                    put(p, countKey, r.optInt(countKey));
                    paint.run();
                    if ("fav".equals(kind)) c.owner.toast(was ? Str.t("已取消收藏", "Removed from saved") : Str.t("已收藏", "Saved"));
                }

                @Override
                public void fail(String msg, String code) {
                    t.setTag(null);
                    put(p, flag, was);
                    put(p, countKey, before);
                    paint.run();
                    c.owner.toast(msg);
                }
            });
        });
        return t;
    }

    static void put(JSONObject o, String k, Object v) {
        try {
            o.put(k, v);
        } catch (Exception ignored) {
        }
    }

    // images: one keeps its ratio, several go in a 3-column grid, the third cell shows +N past 3 (detail page shows all)
    private View pics(final JSONArray imgs, boolean detail) {
        int n = imgs.length();
        if (n == 1) {
            JSONObject im = imgs.optJSONObject(0);
            int w0 = Math.max(1, im.optInt("w", 1)), h0 = Math.max(1, im.optInt("h", 1));
            int maxW = k.dp(detail ? 300 : 220), maxH = k.dp(detail ? 260 : 170);
            float s = Math.min(maxW / (float) w0, maxH / (float) h0);
            int vw = Math.max(k.dp(80), Math.round(w0 * s)), vh = Math.max(k.dp(60), Math.round(h0 * s));
            ImageView iv = thumb(imgs, 0);
            LinearLayout box = k.hbox();
            box.addView(iv, k.lp(vw, vh));
            return box;
        }
        LinearLayout grid = k.vbox();
        int show = detail ? n : Math.min(n, 3);
        int size = k.dp(detail ? 96 : 84);
        LinearLayout row = null;
        for (int i = 0; i < show; i++) {
            if (i % 3 == 0) {
                row = k.hbox();
                grid.addView(row, k.lp(WRAP, WRAP, 0, i == 0 ? 0 : 6, 0, 0));
            }
            View cell = thumb(imgs, i);
            if (!detail && i == show - 1 && n > show) {
                FrameLayout f = new FrameLayout(c.act);
                f.addView(cell, new FrameLayout.LayoutParams(MATCH, MATCH));
                TextView more = k.line("+" + (n - show), 15, 0xFFFFFFFF, true);
                more.setGravity(Gravity.CENTER);
                more.setBackground(k.round(0x88000000, 8));
                f.addView(more, new FrameLayout.LayoutParams(MATCH, MATCH));
                final int idx = i;
                k.tap(f, v -> c.viewer(imgs, idx));
                cell = f;
            }
            row.addView(cell, k.lp(size, size, 0, 0, 6, 0));
        }
        return grid;
    }

    private ImageView thumb(final JSONArray imgs, final int i) {
        ImageView iv = new ImageView(c.act);
        iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
        iv.setBackground(k.round(Kit.TRACK, 8));
        iv.setOutlineProvider(android.view.ViewOutlineProvider.BACKGROUND);
        iv.setClipToOutline(true);
        JSONObject im = imgs.optJSONObject(i);
        Pics.load(iv, im == null ? "" : im.optString("thumb"), k.dp(160));
        k.tap(iv, v -> c.viewer(imgs, i));
        return iv;
    }

    // config card: title, item count, source device, one-tap apply
    View configBox(final JSONObject p, final JSONObject meta, boolean detail, Tr.Group tr) {
        LinearLayout box = k.vbox();
        box.setBackground(k.round(Kit.TRACK, 10));
        box.setPadding(k.dp(12), k.dp(10), k.dp(10), k.dp(10));
        if (meta == null) return box;
        final JSONObject cfg = meta.optJSONObject("cfg");
        JSONObject names = meta.optJSONObject("names");
        int n = cfg == null ? 0 : cfg.length();
        LinearLayout head = k.hbox();
        head.addView(w.icon("sliders", Kit.ACCENT, 18), k.lp(k.dp(18), k.dp(18), 0, 0, 8, 0));
        LinearLayout tx = k.vbox();
        String title = meta.optString("title", "");
        TextView tt = k.line(title.isEmpty() ? Str.t("面板配置", "Panel settings") : title, 14, Kit.TEXT, true);
        if (!title.isEmpty()) tr.add(tt, title);
        tx.addView(tt, k.lp(MATCH, WRAP));
        String ver = meta.optString("ver", "");
        final TextView sub = k.line("", 11.5f, Kit.MUTED, false);
        final Runnable paintSub = () -> {
            int a = p == null ? 0 : p.optInt("applies");
            String s = Str.en() ? n + " settings" : n + " \u9879\u8bbe\u7f6e";
            if (a > 0) s += Str.en() ? ", used by " + Str.num(a) : "\uff0c" + Str.num(a) + " \u4eba\u5df2\u5957\u7528";
            if (!ver.isEmpty()) s += Str.t("\uff0c\u811a\u672c ", ", script ") + ver;
            sub.setText(s);
        };
        paintSub.run();
        tx.addView(sub, k.lp(MATCH, WRAP, 0, 3, 0, 0));
        head.addView(tx, k.lp(0, WRAP, 1f));
        head.addView(w.btn(Str.t("套用", "Apply"), true, v -> applyConfig(p, cfg, paintSub)), k.lp(WRAP, k.dp(32)));
        box.addView(head, k.lp(MATCH, WRAP));
        if (names != null && names.length() > 0) {
            StringBuilder sb = new StringBuilder();
            Iterator<String> it = names.keys();
            int shown = 0, limit = detail ? 99 : 6;
            while (it.hasNext() && shown < limit) {
                String v = names.optString(it.next());
                if (v.isEmpty()) continue;
                if (sb.length() > 0) sb.append("\n");
                sb.append(v);
                shown++;
            }
            TextView list = k.para(sb.toString(), 12, Kit.SUB, 3);
            tr.add(list, sb.toString());
            if (!detail) W.ellipsize(list, 4);
            box.addView(list, k.lp(MATCH, WRAP, 26, 8, 0, 0));
        }
        return box;
    }

    // keymap card: name, screen, apply count; data is fetched only on apply
    View keymapBox(final JSONObject p, final JSONObject meta, Tr.Group tr) {
        LinearLayout box = k.vbox();
        box.setBackground(k.round(Kit.TRACK, 10));
        box.setPadding(k.dp(12), k.dp(10), k.dp(10), k.dp(10));
        if (meta == null) return box;
        LinearLayout head = k.hbox();
        head.addView(w.icon("phone", Kit.ACCENT, 18), k.lp(k.dp(18), k.dp(18), 0, 0, 8, 0));
        LinearLayout tx = k.vbox();
        String title = meta.optString("title", "");
        TextView tt = k.line(title.isEmpty() ? Str.t("自定义键位", "Custom controls") : title, 14, Kit.TEXT, true);
        if (!title.isEmpty()) tr.add(tt, title);
        tx.addView(tt, k.lp(MATCH, WRAP));
        JSONObject scr = meta.optJSONObject("screen");
        final String size = scr != null && scr.optInt("w") > 0 ? scr.optInt("w") + "\u00d7" + scr.optInt("h") : "";
        final String ver = meta.optString("ver", "");
        final TextView sub = k.line("", 11.5f, Kit.MUTED, false);
        final Runnable paintSub = () -> {
            StringBuilder s = new StringBuilder(size.isEmpty() ? Str.t("屏幕未知", "Screen unknown") : size);
            int a = p == null ? 0 : p.optInt("applies");
            if (a > 0) s.append(Str.en() ? ", used by " + Str.num(a) : "\uff0c" + Str.num(a) + " \u4eba\u5df2\u5957\u7528");
            if (!ver.isEmpty()) s.append(Str.t("\uff0c\u811a\u672c ", ", script ")).append(ver);
            sub.setText(s.toString());
        };
        paintSub.run();
        tx.addView(sub, k.lp(MATCH, WRAP, 0, 3, 0, 0));
        head.addView(tx, k.lp(0, WRAP, 1f));
        if (p != null) head.addView(w.btn(Str.t("套用", "Apply"), true, v -> applyKeymap(p, paintSub)), k.lp(WRAP, k.dp(32)));
        box.addView(head, k.lp(MATCH, WRAP));
        return box;
    }

    // gun card: weapon, blueprint, one line per attachment, cosmetics on one line
    View gunBox(final JSONObject p, final JSONObject meta, boolean detail, Tr.Group tr) {
        LinearLayout box = k.vbox();
        box.setBackground(k.round(Kit.TRACK, 10));
        box.setPadding(k.dp(12), k.dp(10), k.dp(10), k.dp(10));
        final JSONObject g = meta == null ? null : meta.optJSONObject("g");
        if (g == null) return box;
        JSONObject nm = meta.optJSONObject("names");
        if (nm == null) nm = new JSONObject();
        StringBuilder att = new StringBuilder();
        int n = 0;
        for (int i = 0; i <= 16; i++) {
            String key = "attachmentSetup." + i + ".attachmentLootID";
            int id = g.optInt(key);
            if (id <= 0) continue;
            n++;
            if (att.length() > 0) att.append("\n");
            att.append(nm.optString(key, "#" + id));
        }
        StringBuilder looks = new StringBuilder();
        String[][] lk = {{"camoLootID", Str.t("迷彩", "Camo")}, {"cosmeticAttachmentLootID", Str.t("挂饰", "Charm")}, {"reticleLootID", Str.t("准星", "Reticle")}};
        for (String[] e : lk) {
            int id = g.optInt(e[0]);
            if (id <= 0) continue;
            if (looks.length() > 0) looks.append("\u3000");
            looks.append(e[1]).append(" ").append(nm.optString(e[0], "#" + id));
        }
        int st = 0;
        for (int i = 0; i <= 4; i++) if (g.optInt("stickerLootIDs." + i) > 0) st++;
        if (st > 0) {
            if (looks.length() > 0) looks.append("\u3000");
            looks.append(Str.en() ? st + " stickers" : st + " \u5f20\u8d34\u7eb8");
        }
        LinearLayout head = k.hbox();
        head.addView(w.icon("gun", Kit.ACCENT, 18), k.lp(k.dp(18), k.dp(18), 0, 0, 8, 0));
        LinearLayout tx = k.vbox();
        final String title = meta.optString("title", ""), gunName = nm.optString("weaponLootID", "");
        TextView tt = k.line(!title.isEmpty() ? title : !gunName.isEmpty() ? gunName : Str.t("枪械", "Weapon"), 14, Kit.TEXT, true);
        if (!title.isEmpty()) tr.add(tt, title);
        tx.addView(tt, k.lp(MATCH, WRAP));
        final String bp = meta.optString("bp", "");
        final int count = n;
        final TextView sub = k.line("", 11.5f, Kit.MUTED, false);
        final Runnable paintSub = () -> {
            StringBuilder s = new StringBuilder();
            if (!title.isEmpty() && !gunName.isEmpty()) s.append(gunName).append(Str.t("\uff0c", ", "));
            if (!bp.isEmpty()) s.append(bp).append(Str.t("\uff0c", ", "));
            s.append(Str.en() ? count + " attachments" : count + " \u4e2a\u914d\u4ef6");
            int a = p == null ? 0 : p.optInt("applies");
            if (a > 0) s.append(Str.en() ? ", used by " + Str.num(a) : "\uff0c" + Str.num(a) + " \u4eba\u5df2\u5957\u7528");
            sub.setText(s.toString());
        };
        paintSub.run();
        tx.addView(sub, k.lp(MATCH, WRAP, 0, 3, 0, 0));
        head.addView(tx, k.lp(0, WRAP, 1f));
        if (p != null && "ok".equals(p.optString("status"))) head.addView(w.btn(Str.t("套用", "Apply"), true, v -> applyGun(p, meta, paintSub)), k.lp(WRAP, k.dp(32)));
        box.addView(head, k.lp(MATCH, WRAP));
        if (att.length() > 0) {
            TextView list = k.para(att.toString(), 12, Kit.SUB, 3);
            if (!detail) W.ellipsize(list, 5);
            box.addView(list, k.lp(MATCH, WRAP, 26, 8, 0, 0));
        }
        if (looks.length() > 0) box.addView(k.para(looks.toString(), 12, Kit.MUTED, 3), k.lp(MATCH, WRAP, 26, 6, 0, 0));
        return box;
    }

    private void applyGun(final JSONObject p, final JSONObject meta, final Runnable repaint) {
        if (c.owner.inMatch()) {
            c.owner.toast(Str.t("对局里先不换枪，回大厅再套用", "Apply it back in the lobby"));
            return;
        }
        if (!c.needLogin()) return;
        final int slot = meta.optInt("slot") == 1 ? 1 : 0;
        String[] labels = new String[5];
        Runnable[] acts = new Runnable[5];
        for (int i = 0; i < 5; i++) {
            final int idx = i;
            labels[i] = Str.en() ? "Loadout " + (i + 1) + (slot == 1 ? ", secondary" : ", primary") : "\u80cc\u5305 " + (i + 1) + (slot == 1 ? " \u526f\u6b66\u5668" : " \u4e3b\u6b66\u5668");
            acts[i] = () -> c.menu(Str.t("套用哪些", "What to apply"), new String[]{Str.t("只要配件", "Attachments only"), Str.t("配件和外观", "Attachments and looks")}, null,
                    new Runnable[]{() -> doApplyGun(p, meta, idx, "a", repaint), () -> doApplyGun(p, meta, idx, "all", repaint)});
        }
        c.menu(Str.t("套用到哪个背包", "Apply to which loadout"), labels, null, acts);
    }

    private void doApplyGun(final JSONObject p, final JSONObject meta, final int idx, final String mode, final Runnable repaint) {
        Net.post("/posts/" + p.optInt("id") + "/apply", null, new Net.Done() {
            @Override
            public void ok(Object d) {
                JSONObject r = (JSONObject) d;
                JSONObject g = r.optJSONObject("g");
                if (g == null || g.optInt("weaponLootID") <= 0) {
                    c.owner.toast(Str.t("这把枪的数据是空的", "This post has no weapon data"));
                    return;
                }
                JSONObject body = new JSONObject();
                put(body, "g", g);
                put(body, "slot", meta.optInt("slot") == 1 ? 1 : 0);
                put(body, "bp", meta.optString("bp", ""));
                c.owner.toast(Str.t("正在套用\u2026", "Applying\u2026"));
                c.owner.requestGun("apply:" + idx + ":" + mode + ":" + body, null);
                put(p, "applies", r.optInt("applies"));
                repaint.run();
            }

            @Override
            public void fail(String msg, String code) {
                c.owner.toast(msg);
            }
        });
    }

    private void applyKeymap(final JSONObject p, final Runnable repaint) {
        if (c.owner.inMatch()) {
            c.owner.toast(Str.t("对局里先不改键位，回大厅再套用", "Apply it back in the lobby"));
            return;
        }
        if (!c.needLogin()) return;
        c.confirm(Str.t("套用这套键位？", "Apply these controls?"),
                Str.t("会替换你当前账号的键位，原来的先自动备份，可在键位页右上角还原。重启游戏后生效。", "Your current controls are backed up first and can be restored from the Controls page. Takes effect after a restart."),
                Str.t("套用", "Apply"), false, () -> Net.post("/posts/" + p.optInt("id") + "/apply", null, new Net.Done() {
                    @Override
                    public void ok(Object d) {
                        JSONObject r = (JSONObject) d;
                        String data = r.optString("data", "");
                        if (data.isEmpty()) {
                            c.owner.toast(Str.t("这份键位的数据是空的", "This post has no controls data"));
                            return;
                        }
                        c.owner.applyKeymap(data);
                        put(p, "applies", r.optInt("applies"));
                        repaint.run();
                    }

                    @Override
                    public void fail(String msg, String code) {
                        c.owner.toast(msg);
                    }
                }));
    }

    private void applyConfig(final JSONObject p, final JSONObject cfg, final Runnable repaint) {
        if (cfg == null || cfg.length() == 0) return;
        if (c.owner.inMatch()) {
            c.owner.toast(Str.t("对局里先不改设置，回大厅再套用", "Apply it back in the lobby"));
            return;
        }
        c.confirm(Str.t("套用这份配置？", "Apply these settings?"),
                Str.t("会覆盖你面板里对应的设置，之后随时可以自己改回来。", "Your matching panel settings will be replaced. You can change them back any time."),
                Str.t("套用", "Apply"), false, () -> {
                    int n = c.owner.applyConfig(cfg);
                    c.owner.toast(n > 0 ? (Str.en() ? "Applied " + n + " settings" : "\u5df2\u5957\u7528 " + n + " \u9879") : Str.t("这份配置和你的版本对不上", "These settings don't match your version"));
                    if (n > 0) countApply(p, repaint);
                });
    }

    // count one apply on success; the server dedupes per account, guests aren't counted
    private void countApply(final JSONObject p, final Runnable repaint) {
        if (p == null || p.optInt("id") <= 0 || Me.id() <= 0) return;
        Net.post("/posts/" + p.optInt("id") + "/apply", null, new Net.Done() {
            @Override
            public void ok(Object d) {
                put(p, "applies", ((JSONObject) d).optInt("applies"));
                repaint.run();
            }

            @Override
            public void fail(String msg, String code) {
            }
        });
    }

    private void postMenu(final JSONObject p, final Removed removed) {
        final JSONObject u = p.optJSONObject("user");
        final int id = p.optInt("id");
        if (p.optBoolean("mine")) {
            c.menu(null, new String[]{Str.t("删除帖子", "Delete post")}, new int[]{Kit.RED}, new Runnable[]{() ->
                    c.confirm(Str.t("删除这条帖子？", "Delete this post?"), Str.t("评论会一起消失，没法恢复。", "Comments go with it. This can't be undone."), Str.t("删除", "Delete"), true, () ->
                            Net.delete("/posts/" + id, new Net.Done() {
                                @Override
                                public void ok(Object d) {
                                    c.owner.toast(Str.t("已删除", "Deleted"));
                                    if (removed != null) removed.gone();
                                }

                                @Override
                                public void fail(String msg, String code) {
                                    c.owner.toast(msg);
                                }
                            }))});
            return;
        }
        c.menu(null, new String[]{Str.t("举报", "Report"), Str.t("屏蔽这个人", "Block this person")}, new int[]{0, Kit.RED}, new Runnable[]{
                () -> report("post", id),
                () -> block(u, removed)});
    }

    void report(final String type, final int id) {
        if (!c.needLogin()) return;
        final String[] keys = {"spam", "abuse", "porn", "cheat", "other"};
        final String[] labels = {Str.t("广告刷屏", "Spam"), Str.t("辱骂引战", "Abuse"), Str.t("色情低俗", "Sexual content"), Str.t("外挂诈骗", "Cheats or scams"), Str.t("其他", "Other")};
        Runnable[] acts = new Runnable[keys.length];
        for (int i = 0; i < keys.length; i++) {
            final String key = keys[i];
            acts[i] = () -> Net.post("/reports", Net.obj("type", type, "id", id, "reason", key), new Net.Done() {
                @Override
                public void ok(Object d) {
                    c.owner.toast(Str.t("收到，开发者会尽快处理", "Thanks, we'll take a look"));
                }

                @Override
                public void fail(String msg, String code) {
                    c.owner.toast(msg);
                }
            });
        }
        c.menu(Str.t("举报原因", "Why are you reporting this?"), labels, null, acts);
    }

    void block(final JSONObject u, final Removed removed) {
        if (u == null || !c.needLogin()) return;
        c.confirm(Str.t("屏蔽 ", "Block ") + u.optString("nickname") + Str.t("？", "?"),
                Str.t("之后看不到他的帖子，也会取消关注。可以在设置里解除。", "You won't see their posts. Undo it in settings."),
                Str.t("屏蔽", "Block"), true, () -> Net.post("/users/" + u.optInt("id") + "/block", Net.obj("on", "1"), new Net.Done() {
                    @Override
                    public void ok(Object d) {
                        c.owner.toast(Str.t("已屏蔽", "Blocked"));
                        if (removed != null) removed.gone();
                    }

                    @Override
                    public void fail(String msg, String code) {
                        c.owner.toast(msg);
                    }
                }));
    }

    void openUser(JSONObject u) {
        if (u == null || u.optInt("id") <= 0) return;
        c.push(new Screens.Profile(c, u.optInt("id")));
    }

    // ---------- comments ----------

    interface ReplyTo {
        void reply(JSONObject comment, LinearLayout thread);
    }

    View comment(final JSONObject cm, final boolean isReply, final ReplyTo onReply, final LinearLayout thread) {
        final LinearLayout row = k.hbox();
        row.setGravity(Gravity.TOP);
        row.setPadding(0, k.dp(10), 0, k.dp(4));
        final JSONObject u = cm.optJSONObject("user");
        View av = w.avatar(u, isReply ? 24 : 30);
        k.tap(av, v -> openUser(u));
        row.addView(av);
        LinearLayout main = k.vbox();
        LinearLayout nameRow = k.hbox();
        nameRow.addView(k.line(u == null ? "" : u.optString("nickname"), 13, Kit.SUB, true), k.lp(WRAP, WRAP));
        Grow.addLv(k, nameRow, u);
        if (u != null && u.optBoolean("dev")) nameRow.addView(w.tag(Str.t("开发者", "Dev"), Kit.ACCENT));
        if (cm.optBoolean("pending")) nameRow.addView(w.tag(Str.t("审核中", "In review"), Kit.SUB));
        main.addView(nameRow, k.lp(MATCH, WRAP));
        StringBuilder sb = new StringBuilder();
        JSONObject to = cm.optJSONObject("replyTo");
        if (to != null) sb.append(Str.t("回复 @", "@")).append(to.optString("nickname")).append(Str.t("\uff1a", ": "));
        final String head = sb.toString();
        sb.append(cm.optString("content"));
        final Tr.Group tr = new Tr.Group();
        if (sb.length() > 0) {
            TextView body = k.para(sb.toString(), 13.5f, Kit.TEXT, 3);
            Grow.set(body, sb.toString());
            tr.add(body, head, cm.optString("content"));
            main.addView(body, k.lp(MATCH, WRAP, 0, 5, 0, 0));
        }
        JSONArray imgs = cm.optJSONArray("images");
        if ((imgs == null || imgs.length() == 0) && cm.optJSONObject("image") != null) imgs = new JSONArray().put(cm.optJSONObject("image"));
        if (imgs != null && imgs.length() > 0) main.addView(pics(imgs, false), k.lp(MATCH, WRAP, 0, 6, 0, 0));
        LinearLayout foot = k.hbox();
        StringBuilder metaS = new StringBuilder(Str.ago(cm.optLong("time")));
        foot.addView(k.line(metaS.toString(), 11.5f, Kit.MUTED, false), k.lp(WRAP, WRAP));
        String dev = cm.optString("device", "");
        if (!dev.isEmpty()) {
            foot.addView(w.icon("phone", Kit.MUTED, 11), k.lp(k.dp(11), k.dp(11), 10, 0, 3, 0));
            TextView dv = k.line(dev, 11.5f, Kit.MUTED, false);
            foot.addView(dv, k.lp(0, WRAP, 1f));
        } else {
            foot.addView(new View(c.act), k.lp(0, 1, 1f));
        }
        if (tr.worth()) foot.addView(trButton(tr, false), k.lp(WRAP, k.dp(30)));
        TextView re = w.ghost(Str.t("回复", "Reply"), Kit.SUB, v -> onReply.reply(cm, thread));
        foot.addView(re, k.lp(WRAP, k.dp(30)));
        foot.addView(commentLike(cm), k.lp(WRAP, k.dp(30)));
        foot.addView(w.iconBtn("more", Kit.MUTED, v -> commentMenu(cm, row)), k.lp(k.dp(30), k.dp(30)));
        main.addView(foot, k.lp(MATCH, WRAP, 0, 2, 0, 0));
        row.addView(main, k.lp(0, WRAP, 1f, 10, 0, 0, 0));
        return row;
    }

    private View commentLike(final JSONObject cm) {
        final TextView t = act("heart", "", Kit.MUTED);
        final Runnable paint = () -> {
            boolean on = cm.optBoolean("liked");
            int col = on ? 0xFFFF6B7A : Kit.MUTED;
            t.setText(cm.optInt("likes") > 0 ? Str.num(cm.optInt("likes")) : "");
            t.setTextColor(col);
            Icons.Line d = (Icons.Line) t.getCompoundDrawables()[0];
            d.setColor(col);
            d.setFilled(on);
        };
        paint.run();
        k.pressable(t, 8, v -> {
            if (!c.needLogin() || t.getTag() != null) return;
            final boolean was = cm.optBoolean("liked");
            final int before = cm.optInt("likes");
            put(cm, "liked", !was);
            put(cm, "likes", Math.max(0, before + (was ? -1 : 1)));
            paint.run();
            t.setTag("busy");
            Net.post("/comments/" + cm.optInt("id") + "/like", Net.obj("on", was ? "0" : "1"), new Net.Done() {
                @Override
                public void ok(Object d) {
                    t.setTag(null);
                    put(cm, "liked", ((JSONObject) d).optBoolean("liked"));
                    put(cm, "likes", ((JSONObject) d).optInt("likes"));
                    paint.run();
                }

                @Override
                public void fail(String msg, String code) {
                    t.setTag(null);
                    put(cm, "liked", was);
                    put(cm, "likes", before);
                    paint.run();
                    c.owner.toast(msg);
                }
            });
        });
        return t;
    }

    private void commentMenu(final JSONObject cm, final View row) {
        if (cm.optBoolean("mine")) {
            c.menu(null, new String[]{Str.t("删除评论", "Delete reply")}, new int[]{Kit.RED}, new Runnable[]{() ->
                    Net.delete("/comments/" + cm.optInt("id"), new Net.Done() {
                        @Override
                        public void ok(Object d) {
                            c.owner.toast(Str.t("已删除", "Deleted"));
                            View target = row.getParent() instanceof LinearLayout && "thread".equals(((View) row.getParent()).getTag()) ? (View) row.getParent() : row;
                            if (cm.optInt("root") == 0) W.detach(target);
                            else W.detach(row);
                        }

                        @Override
                        public void fail(String msg, String code) {
                            c.owner.toast(msg);
                        }
                    })});
            return;
        }
        c.menu(null, new String[]{Str.t("复制", "Copy"), Str.t("举报", "Report")}, null, new Runnable[]{
                () -> {
                    try {
                        android.content.ClipboardManager cb = (android.content.ClipboardManager) c.act.getSystemService(android.content.Context.CLIPBOARD_SERVICE);
                        cb.setPrimaryClip(android.content.ClipData.newPlainText("comment", cm.optString("content")));
                        c.owner.toast(Str.t("已复制", "Copied"));
                    } catch (Throwable ignored) {
                    }
                },
                () -> report("comment", cm.optInt("id"))});
    }

    // one thread: top comment + preview replies + expand
    LinearLayout thread(final JSONObject cm, final ReplyTo onReply) {
        final LinearLayout t = k.vbox();
        t.setTag("thread");
        t.addView(comment(cm, false, onReply, t), k.lp(MATCH, WRAP));
        final LinearLayout replies = k.vbox();
        replies.setTag("replies");
        JSONArray pv = cm.optJSONArray("preview");
        int shown = 0;
        for (int i = 0; pv != null && i < pv.length(); i++) {
            replies.addView(comment(pv.optJSONObject(i), true, onReply, t), k.lp(MATCH, WRAP));
            shown++;
        }
        final int total = cm.optInt("replies");
        if (total > shown) {
            final TextView more = k.line(Str.en() ? "Show " + (total - shown) + " more" : "\u5c55\u5f00 " + (total - shown) + " \u6761\u56de\u590d", 12.5f, Kit.ACCENT, true);
            more.setPadding(0, k.dp(8), 0, k.dp(8));
            k.tap(more, v -> {
                more.setText(Str.t("加载中\u2026", "Loading\u2026"));
                Net.get("/comments/" + cm.optInt("id") + "/replies", new Net.Done() {
                    @Override
                    public void ok(Object d) {
                        replies.removeAllViews();
                        JSONArray items = ((JSONObject) d).optJSONArray("items");
                        for (int i = 0; items != null && i < items.length(); i++)
                            replies.addView(comment(items.optJSONObject(i), true, onReply, t), k.lp(MATCH, WRAP));
                        W.detach(more);
                    }

                    @Override
                    public void fail(String msg, String code) {
                        more.setText(Str.t("没加载出来，点一下重试", "Failed, tap to retry"));
                    }
                });
            });
            replies.addView(more, k.lp(WRAP, WRAP));
        }
        t.addView(replies, k.lp(MATCH, WRAP, 40, 0, 0, 0));
        t.addView(k.hair(), k.lp(MATCH, 1, 0, 8, 0, 0));
        return t;
    }

    static String text(TextView t) {
        return t == null || TextUtils.isEmpty(t.getText()) ? "" : t.getText().toString();
    }
}
