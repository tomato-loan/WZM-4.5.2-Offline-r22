<?php
declare(strict_types=1);

// Exp, levels, points. Every number changes here only, clients just display
final class Grow
{
    const DEF = [
        'levels' => [0, 30, 100, 250, 500, 1000, 1800, 3000, 5000, 8000],
        'exp' => [
            'sign' => [5, 15], 'post' => 10, 'post_cap' => 3, 'comment' => 2, 'comment_cap' => 10,
            'liked' => 1, 'liked_cap' => 50, 'followed' => 5, 'faved' => 2, 'applied' => 3,
        ],
        'points' => ['sign' => [5, 20], 'lvup' => 10],
    ];

    // events with a daily cap => cap setting key
    const CAPS = ['post' => 'post_cap', 'comment' => 'comment_cap', 'liked' => 'liked_cap'];

    static function conf(): array
    {
        $c = setting('grow', []) ?: [];
        $o = self::DEF;
        if (isset($c['levels']) && is_array($c['levels']) && count($c['levels']) === 10) $o['levels'] = array_map('intval', $c['levels']);
        foreach (['exp', 'points'] as $g) {
            foreach ($o[$g] as $k => $v) if (isset($c[$g][$k])) $o[$g][$k] = is_array($v) ? array_map('intval', (array)$c[$g][$k]) : (int)$c[$g][$k];
        }
        return $o;
    }

    static function levelOf(int $exp, ?array $levels = null): int
    {
        $levels = $levels ?? self::conf()['levels'];
        $lv = 1;
        foreach ($levels as $i => $need) if ($exp >= $need) $lv = $i + 1;
        return $lv;
    }

    static function today(): int
    {
        return (int)date('Ymd');
    }

    // grant exp: once per (user, event, ref); nothing past today's cap
    static function award(int $uid, string $ev, string $ref, ?int $amount = null): int
    {
        if ($uid <= 0) return 0;
        $c = self::conf();
        $amount = $amount ?? (int)($c['exp'][$ev] ?? 0);
        if ($amount <= 0) return 0;
        $u = row('SELECT status FROM users WHERE id = ?', [$uid]);
        if (!$u || (int)$u['status'] === 1) return 0;
        $day = self::today();
        if (isset(self::CAPS[$ev])) {
            $cap = (int)$c['exp'][self::CAPS[$ev]];
            $used = (int)val('SELECT COUNT(*) FROM exp_log WHERE user_id = ? AND ev = ? AND day = ? AND void = 0', [$uid, $ev, $day]);
            if ($cap > 0 && $used >= $cap) return 0;
        }
        if (!q('INSERT IGNORE INTO exp_log (user_id, ev, ref, exp, day, created_at) VALUES (?, ?, ?, ?, ?, ?)', [$uid, $ev, mb_substr($ref, 0, 40), $amount, $day, now()])->rowCount()) return 0;
        self::addExp($uid, $amount);
        return $amount;
    }

    // content removed by an admin takes its exp back
    static function revoke(string $ev, string $refLike): void
    {
        $rows = q('SELECT id, user_id, exp FROM exp_log WHERE ev = ? AND ref LIKE ? AND void = 0', [$ev, $refLike])->fetchAll();
        $sum = [];
        foreach ($rows as $r) $sum[(int)$r['user_id']] = ($sum[(int)$r['user_id']] ?? 0) + (int)$r['exp'];
        if (!$rows) return;
        q('UPDATE exp_log SET void = 1 WHERE id IN (' . implode(',', array_map(fn($r) => (int)$r['id'], $rows)) . ')');
        foreach ($sum as $uid => $n) self::addExp($uid, -$n);
    }

    static function revokePost(int $pid): void
    {
        self::revoke('post', (string)$pid);
        self::revoke('liked', 'p' . $pid . ':%');
        self::revoke('faved', $pid . ':%');
        self::revoke('applied', $pid . ':%');
    }

    static function revokeComment(int $cid): void
    {
        self::revoke('comment', (string)$cid);
        self::revoke('liked', 'c' . $cid . ':%');
    }

    // set total exp and recompute level; level-ups give points and mail. Level follows exp only, losing exp can drop a level but points stay
    static function addExp(int $uid, int $delta): void
    {
        $c = self::conf();
        $own = !db()->inTransaction();
        if ($own) db()->beginTransaction();
        $u = row('SELECT exp, lv FROM users WHERE id = ? FOR UPDATE', [$uid]);
        if (!$u) { if ($own) db()->rollBack(); return; }
        $exp = max(0, (int)$u['exp'] + $delta);
        $old = (int)$u['lv'];
        $lv = self::levelOf($exp, $c['levels']);
        q('UPDATE users SET exp = ?, lv = ? WHERE id = ?', [$exp, $lv, $uid]);
        $gift = 0;
        // only the first time a level is reached pays, drop and climb back gives nothing
        $best = (int)val("SELECT COALESCE(MAX(CAST(ref AS UNSIGNED)), 1) FROM exp_log WHERE user_id = ? AND ev = 'lvup'", [$uid]);
        for ($i = max($old, $best) + 1; $i <= $lv; $i++) {
            q("INSERT IGNORE INTO exp_log (user_id, ev, ref, exp, day, created_at) VALUES (?, 'lvup', ?, 0, ?, ?)", [$uid, (string)$i, self::today(), now()]);
            $gift += $i * (int)$c['points']['lvup'];
        }
        if ($gift > 0) self::addPoints($uid, $gift, 'lvup', 'Lv' . $lv);
        if ($own) db()->commit();
        if ($lv > $old && $lv > $best) Feed::letter($uid, 0, 'level', 0, 0, '升到 Lv' . $lv . ($gift > 0 ? '，获得 ' . $gift . ' 积分' : ''));
    }

    // all point changes go through here; throws on low balance, never goes negative
    static function addPoints(int $uid, int $delta, string $reason, string $note = ''): int
    {
        $own = !db()->inTransaction();
        if ($own) db()->beginTransaction();
        $bal = val('SELECT points FROM users WHERE id = ? FOR UPDATE', [$uid]);
        if ($bal === null) { if ($own) db()->rollBack(); throw new ApiError('用户不存在', 404, 'user_gone'); }
        $new = (int)$bal + $delta;
        if ($new < 0) { if ($own) db()->rollBack(); throw new ApiError('积分不够', 400, 'points_short'); }
        q('UPDATE users SET points = ? WHERE id = ?', [$new, $uid]);
        q('INSERT INTO point_log (user_id, delta, bal, reason, note, created_at) VALUES (?, ?, ?, ?, ?, ?)', [$uid, $delta, $new, $reason, mb_substr($note, 0, 100), now()]);
        if ($own) db()->commit();
        return $new;
    }

    static function card(array $u): array
    {
        $c = self::conf();
        $exp = (int)($u['exp'] ?? 0);
        $lv = self::levelOf($exp, $c['levels']);
        $today = self::today();
        $yest = (int)date('Ymd', strtotime('yesterday'));
        $sd = (int)($u['sign_day'] ?? 0);
        return [
            'exp' => $exp, 'lv' => $lv, 'points' => (int)($u['points'] ?? 0),
            'floor' => $c['levels'][$lv - 1], 'next' => $lv < 10 ? $c['levels'][$lv] : 0,
            'signed' => $sd === $today,
            'streak' => $sd === $today || $sd === $yest ? (int)($u['sign_streak'] ?? 0) : 0,
        ];
    }

    static function sign(int $uid): array
    {
        $c = self::conf();
        $today = self::today();
        $yest = (int)date('Ymd', strtotime('yesterday'));
        db()->beginTransaction();
        $u = row('SELECT sign_day, sign_streak, status FROM users WHERE id = ? FOR UPDATE', [$uid]);
        if ((int)$u['sign_day'] === $today) { db()->rollBack(); throw new ApiError('今天已经签到过了', 400, 'signed'); }
        $streak = (int)$u['sign_day'] === $yest ? (int)$u['sign_streak'] + 1 : 1;
        q('UPDATE users SET sign_day = ?, sign_streak = ? WHERE id = ?', [$today, min(65535, $streak), $uid]);
        [$e0, $e1] = $c['exp']['sign'] + [0, 0];
        [$p0, $p1] = $c['points']['sign'] + [0, 0];
        $exp = random_int(min($e0, $e1), max($e0, $e1));
        $pts = random_int(min($p0, $p1), max($p0, $p1));
        if ($pts > 0) self::addPoints($uid, $pts, 'sign', (string)$streak);
        db()->commit();
        $before = (int)val('SELECT lv FROM users WHERE id = ?', [$uid]);
        $exp = self::award($uid, 'sign', (string)$today, $exp);
        $me = row('SELECT * FROM users WHERE id = ?', [$uid]);
        return ['exp' => $exp, 'points' => $pts, 'lvUp' => (int)$me['lv'] > $before, 'grow' => self::card($me)];
    }
}
