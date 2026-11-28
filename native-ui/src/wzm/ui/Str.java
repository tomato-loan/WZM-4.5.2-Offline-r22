package wzm.ui;

import java.util.Calendar;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

// Community strings: follow the panel language, Chinese and English only
final class Str {
    private static final Map<String, String> SERVER = new HashMap<>();

    static {
        String[] m = {
                "请先登录", "Sign in first",
                "账号或密码不对", "Wrong account or password",
                "帖子不存在或已删除", "This post is gone",
                "帖子还在审核中", "This post is still under review",
                "说点什么吧", "Write something first",
                "发帖太频繁了，歇一会儿", "Posting too fast, take a break",
                "评论太快了，歇一会儿", "Commenting too fast, take a break",
                "验证码不对", "Wrong code",
                "验证码已过期，请重新获取", "Code expired, get a new one",
                "请先完成拼图验证", "Finish the puzzle first",
                "没对上，再试一次", "Not quite, try again",
                "验证已失效，请重试", "Puzzle expired, try again",
                "这台设备已经注册过账号了，一台设备只能注册一个", "This device already has an account",
                "这个网络已经注册过账号了，一个 IP 只能注册一个", "This network already has an account",
                "账号已被占用", "Account name taken",
                "这个邮箱已经注册过了", "Email already registered",
                "这个邮箱还没有注册", "Email not registered",
                "密码需要 8 到 64 位", "Password needs 8 to 64 characters",
                "密码要同时包含字母和数字", "Password needs letters and numbers",
                "当前密码不对", "Current password is wrong",
                "操作太频繁，稍后再试", "Too many requests, try later",
                "图片已失效，请重新上传", "Image expired, add it again",
                "服务器空间不足，暂时不能上传", "Server storage is full",
                "邮箱格式不对", "Invalid email",
                "积分不够", "Not enough points",
                "今天已经签到过了", "Already checked in today",
                "还没有获取这个贴纸包", "You do not own this sticker pack",
                "有贴纸已下架", "A sticker was removed",
                "一次最多用 20 个贴纸", "Up to 20 stickers at a time",
                "贴纸包已下架", "This pack is no longer available",
                "最多 6 张图片", "Up to 6 images",
        };
        for (int i = 0; i + 1 < m.length; i += 2) SERVER.put(m[i], m[i + 1]);
    }

    static boolean en() {
        return "en".equals(Net.lang);
    }

    static String t(String zh, String en) {
        return en() ? en : zh;
    }

    static String server(String msg) {
        if (!en()) return msg;
        String hit = SERVER.get(msg);
        return hit != null ? hit : msg;
    }

    static String num(int n) {
        if (n < 1000) return String.valueOf(n);
        if (n < 10000) return trim(n / 1000f) + "k";
        return en() ? trim(n / 1000f) + "k" : trim(n / 10000f) + "\u4e07";
    }

    private static String trim(float f) {
        String s = String.format(Locale.US, "%.1f", f);
        return s.endsWith(".0") ? s.substring(0, s.length() - 2) : s;
    }

    static String ago(long ts) {
        long d = System.currentTimeMillis() / 1000 - ts;
        if (d < 60) return t("\u521a\u521a", "just now");
        if (d < 3600) return en() ? d / 60 + " min ago" : d / 60 + " \u5206\u949f\u524d";
        if (d < 86400) return en() ? d / 3600 + " h ago" : d / 3600 + " \u5c0f\u65f6\u524d";
        if (d < 86400 * 7) return en() ? d / 86400 + " d ago" : d / 86400 + " \u5929\u524d";
        return date(ts, false);
    }

    static String date(long ts, boolean withTime) {
        Calendar c = Calendar.getInstance();
        int year = c.get(Calendar.YEAR);
        c.setTimeInMillis(ts * 1000);
        String s = (c.get(Calendar.YEAR) == year ? "" : c.get(Calendar.YEAR) + "-")
                + two(c.get(Calendar.MONTH) + 1) + "-" + two(c.get(Calendar.DAY_OF_MONTH));
        return withTime ? s + " " + two(c.get(Calendar.HOUR_OF_DAY)) + ":" + two(c.get(Calendar.MINUTE)) : s;
    }

    private static String two(int v) {
        return v < 10 ? "0" + v : String.valueOf(v);
    }
}
