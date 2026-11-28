package wzm.ui;

import android.util.LruCache;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

// Translation of posts, comments and config items: the server proxies Google Translate, cached locally
final class Tr {
    private static final Pattern CJK = Pattern.compile("[\\u3040-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uac00-\\ud7af\\uf900-\\ufaff]");
    private static final Pattern WORD = Pattern.compile("\\p{L}{2}");
    private static final LruCache<String, String> MEM = new LruCache<>(400);

    interface Done {
        void done(boolean ok);
    }

    static String to() {
        return Str.en() ? "en" : "zh-CN";
    }

    // only needed when it differs from the panel language
    static boolean foreign(String s) {
        s = Grow.strip(s);
        if (s.trim().isEmpty()) return false;
        boolean han = CJK.matcher(s).find();
        return Str.en() ? han : !han && WORD.matcher(s).find();
    }

    // translate and restore a group of TextViews together; each one is split by line and joined back
    static final class Group {
        private final List<TextView> views = new ArrayList<>();
        private final List<String[]> parts = new ArrayList<>();
        private final List<String> prefix = new ArrayList<>();
        boolean shown, busy;

        void add(TextView v, String text) {
            add(v, "", text);
        }

        void add(TextView v, String head, String text) {
            if (v == null || text == null) return;
            views.add(v);
            prefix.add(head);
            parts.add(text.split("\n", -1));
        }

        boolean worth() {
            for (String[] p : parts) for (String s : p) if (foreign(s)) return true;
            return false;
        }

        void original() {
            for (int i = 0; i < views.size(); i++) Grow.set(views.get(i), prefix.get(i) + String.join("\n", parts.get(i)));
            shown = false;
        }

        void translate(final Done cb) {
            final String lang = to();
            final List<String> need = new ArrayList<>();
            for (String[] p : parts) for (String s : p) if (foreign(s) && MEM.get(lang + "\n" + s) == null && !need.contains(s)) need.add(s);
            if (need.isEmpty()) {
                apply(lang);
                cb.done(true);
                return;
            }
            busy = true;
            JSONArray a = new JSONArray();
            for (String s : need) a.put(s);
            Net.post("/translate", Net.obj("to", lang, "texts", a), new Net.Done() {
                @Override
                public void ok(Object d) {
                    busy = false;
                    JSONArray out = d instanceof JSONObject ? ((JSONObject) d).optJSONArray("out") : null;
                    if (out == null || out.length() != need.size()) {
                        cb.done(false);
                        return;
                    }
                    for (int i = 0; i < need.size(); i++) MEM.put(lang + "\n" + need.get(i), out.optString(i, need.get(i)));
                    apply(lang);
                    cb.done(true);
                }

                @Override
                public void fail(String msg, String code) {
                    busy = false;
                    cb.done(false);
                }
            });
        }

        private void apply(String lang) {
            for (int i = 0; i < views.size(); i++) {
                String[] p = parts.get(i);
                StringBuilder sb = new StringBuilder(prefix.get(i));
                for (int j = 0; j < p.length; j++) {
                    if (j > 0) sb.append('\n');
                    String hit = foreign(p[j]) ? MEM.get(lang + "\n" + p[j]) : null;
                    sb.append(hit != null ? hit : p[j]);
                }
                TextView v = views.get(i);
                Grow.set(v, sb.toString());
                if (Kit.motion()) {
                    v.setAlpha(0.4f);
                    v.animate().alpha(1f).setDuration(160).setInterpolator(Kit.STD).start();
                }
            }
            shown = true;
        }
    }
}
