<?php
declare(strict_types=1);

final class Feed
{
    const PAGE = 15;

    static function avatarUrl(string $p): string
    {
        return $p === '' ? '' : '/' . $p;
    }

    static function user(array $u, bool $full = false): array
    {
        $o = [
            'id' => (int)$u['id'],
            'nickname' => $u['nickname'],
            'avatar' => self::avatarUrl($u['avatar']),
            'dev' => $u['role'] === 'dev',
            'lv' => (int)($u['lv'] ?? 1),
        ];
        if ($full) {
            $o['bio'] = $u['bio'];
            $o['posts'] = (int)$u['post_count'];
            $o['joined'] = (int)$u['created_at'];
            $o['banned'] = (int)$u['status'] === 1;
            $o['followers'] = (int)($u['follower_count'] ?? 0);
            $o['following'] = (int)($u['following_count'] ?? 0);
        }
        return $o;
    }

    static function users(array $ids): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));
        if (!$ids) return [];
        $in = implode(',', array_fill(0, count($ids), '?'));
        $out = [];
        foreach (q("SELECT id, nickname, avatar, role, lv FROM users WHERE id IN ($in)", $ids)->fetchAll() as $u) $out[(int)$u['id']] = self::user($u);
        return $out;
    }

    static function images(string $json): array
    {
        $a = json_decode($json, true);
        if (!is_array($a)) return [];
        return array_map(fn($x) => ['url' => '/' . $x['u'], 'thumb' => '/' . $x['t'], 'w' => (int)$x['w'], 'h' => (int)$x['h']], $a);
    }

    static function flags(?array $me, int $type, array $ids): array
    {
        if (!$me || !$ids) return [];
        $in = implode(',', array_fill(0, count($ids), '?'));
        $rows = q("SELECT target_id FROM likes WHERE user_id = ? AND target_type = ? AND target_id IN ($in)", array_merge([$me['id'], $type], $ids))->fetchAll(PDO::FETCH_COLUMN);
        return array_flip(array_map('intval', $rows));
    }

    static function posts(array $rows, ?array $me, bool $admin = false): array
    {
        if (!$rows) return [];
        $ids = array_map(fn($r) => (int)$r['id'], $rows);
        $users = self::users(array_column($rows, 'user_id'));
        $liked = self::flags($me, 1, $ids);
        $faved = [];
        if ($me) {
            $in = implode(',', array_fill(0, count($ids), '?'));
            $faved = array_flip(array_map('intval', q("SELECT post_id FROM favorites WHERE user_id = ? AND post_id IN ($in)", array_merge([$me['id']], $ids))->fetchAll(PDO::FETCH_COLUMN)));
        }
        $out = [];
        foreach ($rows as $r) {
            $id = (int)$r['id'];
            $mine = $me && (int)$me['id'] === (int)$r['user_id'];
            $o = [
                'id' => $id,
                'kind' => $r['kind'] ?? 'post',
                'status' => self::STATUS[(int)($r['status'] ?? 1)] ?? 'ok',
                'pinned' => (int)($r['pinned_at'] ?? 0) > 0,
                'user' => $users[(int)$r['user_id']] ?? self::GONE,
                'content' => $r['content'],
                'images' => self::images($r['images']),
                'meta' => self::meta($r['kind'] ?? 'post', $r['meta'] ?? null, $admin),
                'device' => Models::label((string)$r['device_model']),
                'likes' => (int)$r['like_count'],
                'comments' => (int)$r['comment_count'],
                'favs' => (int)$r['fav_count'],
                'views' => (int)($r['view_count'] ?? 0),
                'liked' => isset($liked[$id]),
                'faved' => isset($faved[$id]),
                'mine' => $mine,
                'time' => (int)$r['created_at'],
            ];
            if (in_array($r['kind'] ?? '', ['config', 'keymap', 'gun'], true)) $o['applies'] = (int)($r['apply_count'] ?? 0);
            if (($r['kind'] ?? '') === 'bug') $o['bugState'] = (int)($r['bug_state'] ?? 0);
            if (($mine || $admin) && (int)($r['status'] ?? 1) === 2) $o['reason'] = $r['reject_reason'] ?? '';
            if ($admin) {
                $o['deviceRaw'] = $r['device_model'];
                $o['reports'] = (int)($r['report_count'] ?? 0);
                $o['deleted'] = (int)$r['deleted'];
            }
            $out[] = $o;
        }
        return $out;
    }

    const STATUS = [0 => 'pending', 1 => 'ok', 2 => 'rejected'];
    const GONE = ['id' => 0, 'nickname' => '已注销', 'avatar' => '', 'dev' => false];

    // structured post payload: config card (panel settings) or the feedback's build and log
    static function meta(string $kind, ?string $json, bool $admin): ?array
    {
        if ($json === null || $json === '') return null;
        $m = json_decode($json, true);
        if (!is_array($m)) return null;
        if ($kind === 'config') {
            return ['cfg' => $m['cfg'] ?? [], 'names' => $m['names'] ?? [], 'ver' => $m['ver'] ?? '', 'title' => $m['title'] ?? ''];
        }
        if ($kind === 'keymap') {
            return ['title' => $m['title'] ?? '', 'ver' => $m['ver'] ?? '', 'fmt' => $m['fmt'] ?? '', 'count' => (int)($m['count'] ?? 0), 'screen' => $m['screen'] ?? ['w' => 0, 'h' => 0]];
        }
        if ($kind === 'gun') {
            return ['g' => $m['g'] ?? [], 'names' => $m['names'] ?? [], 'ref' => $m['ref'] ?? '', 'bp' => $m['bp'] ?? '',
                'slot' => (int)($m['slot'] ?? 0), 'ver' => $m['ver'] ?? '', 'title' => $m['title'] ?? ''];
        }
        if ($kind === 'bug') {
            $o = ['ver' => $m['ver'] ?? '', 'log' => ($m['log'] ?? '') !== ''];
            if ($admin) {
                $o['logId'] = $m['log'] ?? '';
                $o['channel'] = $m['channel'] ?? '';
            }
            return $o;
        }
        return null;
    }

    // block list: posts from people I blocked are hidden
    static function blockSql(?array $me, string $col): array
    {
        if (!$me) return ['', []];
        return [" AND $col NOT IN (SELECT target_id FROM blocks WHERE user_id = ?)", [(int)$me['id']]];
    }

    static function comments(array $rows, ?array $me): array
    {
        if (!$rows) return [];
        $ids = array_map(fn($r) => (int)$r['id'], $rows);
        $users = self::users(array_merge(array_column($rows, 'user_id'), array_column($rows, 'reply_to_user')));
        $liked = self::flags($me, 2, $ids);
        $out = [];
        foreach ($rows as $r) {
            $id = (int)$r['id'];
            $img = !empty($r['images']) ? self::images($r['images']) : ($r['image'] !== '' ? self::images('[' . $r['image'] . ']') : []);
            $out[] = [
                'id' => $id,
                'root' => (int)$r['root_id'],
                'user' => $users[(int)$r['user_id']] ?? self::GONE,
                'replyTo' => (int)$r['reply_to_user'] && (int)$r['reply_to_id'] !== (int)$r['root_id'] ? ($users[(int)$r['reply_to_user']] ?? null) : null,
                'content' => $r['content'],
                'image' => $img[0] ?? null,
                'images' => $img,
                'device' => Models::label((string)$r['device_model']),
                'pending' => (int)($r['status'] ?? 1) === 0,
                'likes' => (int)$r['like_count'],
                'replies' => (int)$r['reply_count'],
                'liked' => isset($liked[$id]),
                'mine' => $me && (int)$me['id'] === (int)$r['user_id'],
                'time' => (int)$r['created_at'],
            ];
        }
        return $out;
    }

    // mail: one notice per person, target and kind per day; acting on your own stuff sends nothing
    static function letter(int $to, int $actor, string $type, int $postId, int $commentId, string $excerpt): void
    {
        if ($to === $actor || $to <= 0) return;
        if (!self::wants($to, $type)) return;
        if (in_array($type, ['like_post', 'like_comment', 'fav'], true)) {
            $dup = val('SELECT id FROM letters WHERE user_id = ? AND actor_id = ? AND type = ? AND post_id = ? AND comment_id = ? AND created_at > ?',
                [$to, $actor, $type, $postId, $commentId, now() - 86400]);
            if ($dup) return;
        }
        q('INSERT INTO letters (user_id, actor_id, type, post_id, comment_id, excerpt, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [$to, $actor, $type, $postId, $commentId, mb_substr(preg_replace('/\s+/u', ' ', $excerpt) ?? '', 0, 120), now()]);
    }

    const LETTER_GROUP = [
        'like_post' => 'like', 'like_comment' => 'like', 'fav' => 'like',
        'comment' => 'comment', 'reply' => 'comment', 'follow' => 'follow',
        'review_ok' => 'review', 'review_reject' => 'review', 'bug_state' => 'review', 'level' => 'review', 'grow' => 'review',
    ];

    static function prefs(?string $json): array
    {
        $p = json_decode((string)$json, true);
        $p = is_array($p) ? $p : [];
        $n = is_array($p['notify'] ?? null) ? $p['notify'] : [];
        $out = ['notify' => [], 'saver' => (bool)($p['saver'] ?? false)];
        foreach (['like', 'comment', 'follow', 'review'] as $k) $out['notify'][$k] = (bool)($n[$k] ?? true);
        return $out;
    }

    private static function wants(int $to, string $type): bool
    {
        $g = self::LETTER_GROUP[$type] ?? '';
        if ($g === '') return true;
        $p = self::prefs(val('SELECT prefs FROM users WHERE id = ?', [$to]));
        return $p['notify'][$g];
    }

    static function excerpt(string $s): string
    {
        $s = preg_replace('/\[s:\d{1,9}\]/', '[贴纸]', $s) ?? $s;
        return mb_substr(preg_replace('/\s+/u', ' ', $s) ?? '', 0, 60);
    }

    // images in posts and comments must be fresh unused uploads by the same user
    static function claimImages(int $uid, array $ids, int $max): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));
        if (count($ids) > $max) throw new ApiError("最多 {$max} 张图片", 400, 'too_many_images');
        if (!$ids) return [];
        $in = implode(',', array_fill(0, count($ids), '?'));
        $rows = q("SELECT id, path, thumb, w, h FROM images WHERE user_id = ? AND used = 0 AND id IN ($in)", array_merge([$uid], $ids))->fetchAll();
        if (count($rows) !== count($ids)) throw new ApiError('图片已失效，请重新上传', 400, 'image_invalid');
        $byId = [];
        foreach ($rows as $r) $byId[(int)$r['id']] = $r;
        q("UPDATE images SET used = 1 WHERE id IN ($in)", $ids);
        return array_map(fn($id) => ['u' => $byId[$id]['path'], 't' => $byId[$id]['thumb'], 'w' => (int)$byId[$id]['w'], 'h' => (int)$byId[$id]['h']], $ids);
    }
}
