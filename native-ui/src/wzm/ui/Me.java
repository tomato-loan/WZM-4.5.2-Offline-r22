package wzm.ui;

import org.json.JSONObject;

// Signed-in user, unread mail count and drafts; static so a panel rebuild (language switch, back from background) keeps them
final class Me {
    static JSONObject user;
    static int unread;
    static long checkedAt;

    static void set(JSONObject u) {
        user = u;
        if (u != null) unread = u.optInt("unread", unread);
    }

    static void clear() {
        user = null;
        unread = 0;
    }

    static int id() {
        return user == null ? 0 : user.optInt("id");
    }

    static boolean saver() {
        JSONObject p = user == null ? null : user.optJSONObject("prefs");
        if (p != null) return p.optBoolean("saver");
        return Net.prefs() != null && Net.prefs().getBoolean("saver", false);
    }

    static void setSaver(boolean on) {
        if (Net.prefs() != null) Net.prefs().edit().putBoolean("saver", on).apply();
        JSONObject p = user == null ? null : user.optJSONObject("prefs");
        try {
            if (p != null) p.put("saver", on);
        } catch (Exception ignored) {
        }
    }

    // drafts: one per post type, saved on every keystroke
    static String draft(String kind) {
        return Net.prefs() == null ? "" : Net.prefs().getString("draft_" + kind, "");
    }

    static void saveDraft(String kind, String text) {
        if (Net.prefs() != null) Net.prefs().edit().putString("draft_" + kind, text == null ? "" : text).apply();
    }
}
