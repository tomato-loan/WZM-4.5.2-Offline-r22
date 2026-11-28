<?php
declare(strict_types=1);

final class Auth
{
    const TTL = 90 * 86400;
    private static $user = false;

    static function issue(int $uid): string
    {
        $token = bin2hex(random_bytes(32));
        q('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, ip) VALUES (?, ?, ?, ?, ?)',
            [hash('sha256', $token), $uid, now(), now() + self::TTL, client_ip()]);
        q('DELETE FROM sessions WHERE user_id = ? AND expires_at < ?', [$uid, now()]);
        return $token;
    }

    static function user(): ?array
    {
        if (self::$user !== false) return self::$user;
        self::$user = null;
        $t = Http::bearer();
        if (strlen($t) !== 64 || !ctype_xdigit($t)) return null;
        $u = row('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?', [hash('sha256', $t), now()]);
        if (!$u) return null;
        if ((int)$u['status'] === 1) {
            q('DELETE FROM sessions WHERE user_id = ?', [$u['id']]);
            throw new ApiError('账号已被封禁' . ($u['ban_reason'] !== '' ? '：' . $u['ban_reason'] : ''), 403, 'banned');
        }
        if ($u['last_ip'] !== client_ip()) q('UPDATE users SET last_ip = ? WHERE id = ?', [client_ip(), $u['id']]);
        self::$user = $u;
        return $u;
    }

    static function need(): array
    {
        $u = self::user();
        if (!$u) throw new ApiError('请先登录', 401, 'unauthorized');
        return $u;
    }

    static function logout(): void
    {
        $t = Http::bearer();
        if ($t !== '') q('DELETE FROM sessions WHERE token_hash = ?', [hash('sha256', $t)]);
    }

    static function revokeAll(int $uid): void
    {
        q('DELETE FROM sessions WHERE user_id = ?', [$uid]);
    }

    // device credentials from the game: did|model|ts signed by the script with the shared secret
    static function device(array $d): array
    {
        $did = (string)($d['did'] ?? '');
        $model = mb_substr(trim((string)($d['model'] ?? '')), 0, 80);
        $ts = (int)($d['ts'] ?? 0);
        $sig = (string)($d['sig'] ?? '');
        if (!preg_match('/^[0-9a-f]{16}$/', $did) || $did === '0000000000000000') {
            throw new ApiError('注册需要在游戏内的社区里进行', 400, 'device_required');
        }
        $expect = hash_hmac('sha256', $did . '|' . $model . '|' . $ts, cfg('device_secret'));
        if (!hash_equals($expect, $sig) || abs(now() - $ts) > 7 * 86400) {
            throw new ApiError('设备校验失败，请重启游戏后再试', 400, 'device_invalid');
        }
        return ['did' => $did, 'model' => $model];
    }
}

final class AdminAuth
{
    const TTL = 7 * 86400;

    static function need(): array
    {
        $t = Http::bearer();
        if (strlen($t) !== 64 || !ctype_xdigit($t)) throw new ApiError('请先登录', 401, 'unauthorized');
        $a = row('SELECT a.id, a.username FROM admin_sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token_hash = ? AND s.expires_at > ?', [hash('sha256', $t), now()]);
        if (!$a) throw new ApiError('登录已过期', 401, 'unauthorized');
        return $a;
    }

    static function log(array $a, string $action, string $detail = ''): void
    {
        q('INSERT INTO admin_log (admin_id, action, detail, ip, created_at) VALUES (?, ?, ?, ?, ?)',
            [$a['id'], $action, mb_substr($detail, 0, 300), client_ip(), now()]);
    }
}
