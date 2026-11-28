<?php
declare(strict_types=1);

// Review mail: the first new post mails at once, later ones in the same window are batched and sent by cron
final class ReviewMail
{
    static function conf(): array
    {
        $c = setting('review', []) ?: [];
        return [
            'posts' => (bool)($c['posts'] ?? true),
            'comments' => (bool)($c['comments'] ?? false),
            'mailOn' => (bool)($c['mailOn'] ?? true),
            'mailTo' => (string)($c['mailTo'] ?? '3758208070@qq.com'),
            'gap' => max(1, min(720, (int)($c['gap'] ?? 10))),
        ];
    }

    // called after posting: connect to SMTP after the response went out, so posting isn't slowed down
    static function kick(): void
    {
        register_shutdown_function(function () {
            if (function_exists('fastcgi_finish_request')) @fastcgi_finish_request();
            try {
                self::flush();
            } catch (Throwable $e) {
                app_log('mail', 'review kick: ' . $e->getMessage());
            }
        });
    }

    // inside the interval since the last mail: skip, cron picks it up next round
    static function flush(): int
    {
        $c = self::conf();
        if (!$c['mailOn'] || !filter_var($c['mailTo'], FILTER_VALIDATE_EMAIL)) return 0;
        $r = redis();
        if ($r && $r->exists('rvm:last')) return 0;
        $posts = q('SELECT * FROM posts WHERE status = 0 AND deleted = 0 AND notified = 0 ORDER BY id ASC LIMIT 50')->fetchAll();
        $mark = self::reportMark();
        $seen = (int)setting('review_report_mailed', 0);
        $reports = $mark > $seen ? (int)val('SELECT COUNT(*) FROM reports WHERE status = 0 AND id > ?', [$seen]) : 0;
        if (!$posts && !$reports) return 0;
        if ($r && !$r->set('rvm:last', (string)now(), ['nx', 'ex' => $c['gap'] * 60])) return 0;

        $total = (int)val('SELECT COUNT(*) FROM posts WHERE status = 0 AND deleted = 0');
        $subject = $posts ? '新增 ' . count($posts) . ' 条待审帖子' : '有新的举报待处理';
        try {
            Mailer::send($c['mailTo'], 'WZM 社区：' . $subject, self::html($posts, $total, $reports));
        } catch (Throwable $e) {
            if ($r) $r->del('rvm:last');
            app_log('mail', 'review mail failed: ' . $e->getMessage());
            return 0;
        }
        if ($posts) {
            $ids = array_map(fn($p) => (int)$p['id'], $posts);
            q('UPDATE posts SET notified = 1 WHERE id IN (' . implode(',', $ids) . ')');
        }
        if ($reports) set_setting('review_report_mailed', $mark);
        return count($posts);
    }

    private static function reportMark(): int
    {
        return (int)val('SELECT COALESCE(MAX(id), 0) FROM reports WHERE status = 0');
    }

    private static function html(array $posts, int $total, int $reports): string
    {
        $users = Feed::users(array_column($posts, 'user_id'));
        $kinds = ['post' => '帖子', 'bug' => '反馈', 'config' => '配置'];
        $e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES);
        $list = '';
        foreach (array_slice($posts, 0, 6) as $p) {
            $u = $users[(int)$p['user_id']]['nickname'] ?? '';
            $imgs = count(json_decode($p['images'], true) ?: []);
            $text = mb_substr(preg_replace('/\s+/u', ' ', $p['content']) ?? '', 0, 120);
            $list .= '<div style="border-top:1px solid #2a2e33;padding:12px 0">'
                . '<div style="font-size:12px;color:#9AA1A8">' . $e($kinds[$p['kind']] ?? '帖子') . '　' . $e($u) . '　' . date('m-d H:i', (int)$p['created_at']) . '</div>'
                . '<div style="font-size:14px;color:#ECEEF0;margin-top:6px;line-height:1.6">' . ($text !== '' ? $e($text) : '（只有图片）') . '</div>'
                . ($imgs ? '<div style="font-size:12px;color:#6B7279;margin-top:4px">' . $imgs . ' 张图片</div>' : '')
                . '</div>';
        }
        if (count($posts) > 6) $list .= '<div style="font-size:12px;color:#6B7279;padding-top:8px">还有 ' . (count($posts) - 6) . ' 条</div>';
        $head = $posts ? '新增 ' . count($posts) . ' 条，审核列表里一共 ' . $total . ' 条在等你' : '';
        if ($reports) $head .= ($head ? '，' : '') . '另有 ' . $reports . ' 条举报';
        return '<div style="font-family:-apple-system,Segoe UI,PingFang SC,Microsoft YaHei,sans-serif;background:#121417;padding:28px 0">'
            . '<div style="max-width:480px;margin:0 auto;background:#181B1F;border:1px solid #2a2e33;border-radius:14px;padding:24px">'
            . '<div style="font-size:15px;font-weight:600;color:#ECEEF0">WZM 社区待审核</div>'
            . '<div style="font-size:13px;color:#9AA1A8;margin:8px 0 12px">' . $e($head) . '</div>'
            . $list
            . '<a href="https://wzm.tomato.loan/admin/#review" style="display:inline-block;margin-top:16px;background:#E9B949;color:#16181B;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:10px">去审核</a>'
            . '</div></div>';
    }
}
