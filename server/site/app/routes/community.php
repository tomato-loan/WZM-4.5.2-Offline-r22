<?php
declare(strict_types=1);

/** @var Router $r */

const ACCOUNT_RE = '/^[A-Za-z0-9_]{4,20}$/';

function norm_email(string $e): string
{
    $e = strtolower(trim($e));
    if (!filter_var($e, FILTER_VALIDATE_EMAIL) || strlen($e) > 120) throw new ApiError('邮箱格式不对', 400, 'bad_email');
    [$local, $host] = explode('@', $e, 2);
    $local = explode('+', $local, 2)[0];
    if (in_array($host, ['gmail.com', 'googlemail.com'], true)) $local = str_replace('.', '', $local);
    return $local . '@' . $host;
}

function check_password(string $p): void
{
    if (strlen($p) < 8 || strlen($p) > 64) throw new ApiError('密码需要 8 到 64 位', 400, 'bad_password');
    if (!preg_match('/[A-Za-z]/', $p) || !preg_match('/\d/', $p)) throw new ApiError('密码要同时包含字母和数字', 400, 'weak_password');
}

function check_nickname(string $n): string
{
    $n = clean_text($n, 16, false);
    if (strlen_u($n) < 2) throw new ApiError('昵称至少 2 个字', 400, 'bad_nickname');
    if (preg_match('/(官方|管理员|开发者|admin|developer)/iu', $n)) throw new ApiError('昵称里不能带官方、管理员、开发者等字样', 400, 'reserved_nickname');
    return $n;
}

function use_code(string $email, string $purpose, string $code): void
{
    $c = row('SELECT * FROM email_codes WHERE email = ? AND purpose = ? AND used = 0 ORDER BY id DESC LIMIT 1', [$email, $purpose]);
    if (!$c || $c['expires_at'] < now()) throw new ApiError('验证码已过期，请重新获取', 400, 'code_expired');
    if ($c['tries'] >= 5) throw new ApiError('验证码错误次数太多，请重新获取', 400, 'code_locked');
    if (!hash_equals($c['code_hash'], hash('sha256', $email . '|' . trim($code)))) {
        q('UPDATE email_codes SET tries = tries + 1 WHERE id = ?', [$c['id']]);
        throw new ApiError('验证码不对', 400, 'code_wrong');
    }
    q('UPDATE email_codes SET used = 1 WHERE id = ?', [$c['id']]);
}

// pending and rejected posts are visible to the author only; $open = true requires approved (like, comment, save)
function post_or_404(int $id, bool $open = false): array
{
    $p = row('SELECT * FROM posts WHERE id = ? AND deleted = 0', [$id]);
    if (!$p) throw new ApiError('帖子不存在或已删除', 404, 'post_gone');
    if ((int)$p['status'] !== 1) {
        $me = Auth::user();
        if (!$me || (int)$me['id'] !== (int)$p['user_id']) throw new ApiError('帖子不存在或已删除', 404, 'post_gone');
        if ($open) throw new ApiError('帖子还在审核中', 400, 'post_pending');
    }
    return $p;
}

function need_review(array $u, string $what): bool
{
    if ($u['role'] === 'dev') return false;
    return ReviewMail::conf()[$what];
}

// device info from the game (vendor, model, soc); the web falls back to what was saved at sign-up
function device_raw(array $u): string
{
    $d = Http::arr('dev');
    $raw = $d ? Models::raw($d) : '';
    if ($raw === '') $raw = mb_substr(trim(Http::str('device')), 0, 80);
    return $raw !== '' ? $raw : $u['device_model'];
}

const KINDS = ['post', 'bug', 'config', 'keymap', 'gun'];
const APPLY_KINDS = ['config', 'keymap', 'gun'];
const GUN_FIELD = '/^(weaponLootID|weaponVariantID|hasModifiedBlueprint|camoLootID|cosmeticAttachmentLootID|reticleLootID|paintJobID|stickerLootIDs\\.[0-4]|attachmentSetup\\.(\\d|1[0-6])\\.(attachmentLootID|attachmentVariantID|attachmentBlueprintLootID|attachmentOverrideChildIndex|hasBPTune|customTune\\.[01]))$/';

// visible comments: approved, plus your own pending ones
function comment_vis(?array $me, string $p = ''): array
{
    if (!$me) return [" AND {$p}status = 1", []];
    return [" AND ({$p}status = 1 OR {$p}user_id = ?)", [(int)$me['id']]];
}

// comments count toward post and thread replies; $d = 1 adds, -1 removes
function comment_counted(array $c, int $d): void
{
    $op = $d > 0 ? 'comment_count + 1' : 'GREATEST(comment_count, 1) - 1';
    q("UPDATE posts SET comment_count = $op WHERE id = ?", [$c['post_id']]);
    if ((int)$c['root_id']) {
        $op = $d > 0 ? 'reply_count + 1' : 'GREATEST(reply_count, 1) - 1';
        q("UPDATE comments SET reply_count = $op WHERE id = ?", [$c['root_id']]);
    }
}

function comment_letters(array $c): void
{
    $p = row('SELECT id, user_id FROM posts WHERE id = ?', [$c['post_id']]);
    if (!$p) return;
    $ex = Feed::excerpt($c['content'] !== '' ? $c['content'] : '[图片]');
    $replyTo = (int)$c['reply_to_id'] ? row('SELECT user_id FROM comments WHERE id = ?', [$c['reply_to_id']]) : null;
    if ($replyTo) Feed::letter((int)$replyTo['user_id'], (int)$c['user_id'], 'reply', (int)$p['id'], (int)$c['id'], $ex);
    if (!$replyTo || (int)$replyTo['user_id'] !== (int)$p['user_id']) Feed::letter((int)$p['user_id'], (int)$c['user_id'], 'comment', (int)$p['id'], (int)$c['id'], $ex);
}

// delete a comment (a top comment takes its replies), only counted ones reduce the post count
function comment_remove(array $c, int $flag): int
{
    $rows = (int)$c['root_id'] === 0
        ? q('SELECT * FROM comments WHERE (id = ? OR root_id = ?) AND deleted = 0', [$c['id'], $c['id']])->fetchAll()
        : [$c];
    $ids = array_map(fn($x) => (int)$x['id'], $rows);
    if (!$ids) return 0;
    q('UPDATE comments SET deleted = ? WHERE id IN (' . implode(',', $ids) . ')', [$flag]);
    $live = count(array_filter($rows, fn($x) => (int)$x['status'] === 1));
    if ($live) q('UPDATE posts SET comment_count = GREATEST(comment_count, ?) - ? WHERE id = ?', [$live, $live, $c['post_id']]);
    if ((int)$c['root_id'] && (int)$c['status'] === 1) q('UPDATE comments SET reply_count = GREATEST(reply_count, 1) - 1 WHERE id = ?', [$c['root_id']]);
    return count($ids);
}

function kind_meta(string $kind): ?string
{
    $m = Http::arr('meta');
    if ($kind === 'config') {
        $cfg = [];
        foreach (is_array($m['cfg'] ?? null) ? $m['cfg'] : [] as $k => $v) {
            if (count($cfg) >= 160) break;
            if (!preg_match('/^[A-Za-z0-9_.]{1,40}$/', (string)$k) || !is_numeric($v)) continue;
            $cfg[(string)$k] = (int)$v;
        }
        if (!$cfg) throw new ApiError('配置是空的', 400, 'empty_config');
        $names = [];
        foreach (is_array($m['names'] ?? null) ? $m['names'] : [] as $k => $v) {
            if (!isset($cfg[$k]) || !is_scalar($v)) continue;
            $names[$k] = mb_substr(clean_text((string)$v, 200, false), 0, 60);
        }
        return json_encode(['cfg' => $cfg, 'names' => $names, 'ver' => mb_substr((string)($m['ver'] ?? ''), 0, 24),
            'title' => clean_text((string)($m['title'] ?? ''), 30, false)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    if ($kind === 'keymap') {
        $data = preg_replace('/\s+/', '', (string)($m['data'] ?? ''));
        if ($data === '' || strlen($data) > 262144 || !preg_match('#^[A-Za-z0-9+/=]+$#', $data)) throw new ApiError('键位数据是空的', 400, 'empty_keymap');
        $scr = is_array($m['screen'] ?? null) ? $m['screen'] : [];
        return json_encode(['data' => $data, 'fmt' => mb_substr(preg_replace('/[^A-Za-z0-9_.-]/', '', (string)($m['fmt'] ?? '')), 0, 24),
            'count' => max(0, min(999, (int)($m['count'] ?? 0))),
            'screen' => ['w' => max(0, min(9999, (int)($scr['w'] ?? 0))), 'h' => max(0, min(9999, (int)($scr['h'] ?? 0)))],
            'ver' => mb_substr((string)($m['ver'] ?? ''), 0, 24), 'title' => clean_text((string)($m['title'] ?? ''), 30, false)],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    if ($kind === 'gun') {
        $g = [];
        foreach (is_array($m['g'] ?? null) ? $m['g'] : [] as $k => $v) {
            if (count($g) >= 120) break;
            if (!preg_match(GUN_FIELD, (string)$k) || !is_numeric($v) || abs((float)$v) > 2147483647) continue;
            $g[(string)$k] = (int)$v;
        }
        if (($g['weaponLootID'] ?? 0) <= 0) throw new ApiError('没读到枪械数据', 400, 'empty_gun');
        $names = [];
        foreach (is_array($m['names'] ?? null) ? $m['names'] : [] as $k => $v) {
            if (count($names) >= 40 || !is_scalar($v) || !preg_match('/^[A-Za-z0-9_.]{1,48}$/', (string)$k)) continue;
            $t = mb_substr(clean_text((string)$v, 200, false), 0, 40);
            if ($t !== '') $names[(string)$k] = $t;
        }
        return json_encode(['g' => $g, 'names' => $names,
            'ref' => mb_substr(preg_replace('/[^a-z0-9_]/', '', (string)($m['ref'] ?? '')), 0, 48),
            'bp' => mb_substr(clean_text((string)($m['bp'] ?? ''), 80, false), 0, 40),
            'slot' => (int)($m['slot'] ?? 0) === 1 ? 1 : 0,
            'ver' => mb_substr((string)($m['ver'] ?? ''), 0, 24), 'title' => clean_text((string)($m['title'] ?? ''), 30, false)],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    if ($kind === 'bug') {
        $log = (string)($m['log'] ?? '');
        if ($log !== '' && !preg_match('#^[A-Za-z0-9_-]{1,80}/[A-Za-z0-9_.-]{1,80}$#', $log)) $log = '';
        return json_encode(['ver' => mb_substr((string)($m['ver'] ?? ''), 0, 24), 'log' => $log,
            'channel' => ($m['channel'] ?? '') === 'test' ? 'test' : 'release'], JSON_UNESCAPED_SLASHES);
    }
    return null;
}

function me_card(array $u): array
{
    $o = Feed::user($u, true);
    $o['account'] = $u['account'];
    $o['email'] = preg_replace('/^(.).*(@.*)$/u', '$1***$2', $u['email']);
    $o['unread'] = (int)val('SELECT COUNT(*) FROM letters WHERE user_id = ? AND is_read = 0', [$u['id']]);
    $o['prefs'] = Feed::prefs($u['prefs'] ?? null);
    $o['grow'] = Grow::card($u);
    return $o;
}

// ---------- notices / site ----------

$r->add('GET', '/notice/latest', function () {
    $n = row('SELECT id, content, created_at, updated_at FROM notices WHERE published = 1 ORDER BY id DESC LIMIT 1');
    return $n ? ['id' => (int)$n['id'], 'content' => $n['content'], 'time' => (int)$n['created_at'], 'updated' => (int)$n['updated_at']] : null;
});

$r->add('GET', '/notices', function () {
    $rows = q('SELECT id, content, created_at FROM notices WHERE published = 1 ORDER BY id DESC LIMIT 20')->fetchAll();
    return array_map(fn($n) => ['id' => (int)$n['id'], 'content' => $n['content'], 'time' => (int)$n['created_at']], $rows);
});

// ---------- codes / account ----------

$r->add('POST', '/captcha', fn() => Captcha::create());

$r->add('POST', '/captcha/verify', function () {
    return ['ticket' => Captcha::verify(Http::str('id'), (float)Http::str('x'), Http::arr('track'))];
});

$r->add('POST', '/auth/email-code', function () {
    $purpose = Http::str('purpose') === 'reset' ? 'reset' : 'register';
    $email = norm_email(Http::str('email'));
    Captcha::consume(Http::str('ticket'));
    $exists = (bool)val('SELECT id FROM users WHERE email = ?', [$email]);
    if ($purpose === 'register' && $exists) throw new ApiError('这个邮箱已经注册过了', 400, 'email_taken');
    if ($purpose === 'reset' && !$exists) throw new ApiError('这个邮箱还没有注册', 400, 'email_unknown');
    limit('mail:' . $email, 1, 60, '发得太快了，60 秒后再试');
    limit('mailip:' . client_ip(), 10, 3600, '这个网络发送的验证码太多了，一小时后再试');
    limit('mailday:' . $email, 8, 86400, '今天给这个邮箱发的验证码太多了');
    $code = (string)random_int(100000, 999999);
    q('INSERT INTO email_codes (email, purpose, code_hash, ip, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
        [$email, $purpose, hash('sha256', $email . '|' . $code), client_ip(), now(), now() + 600]);
    Mailer::send($email, ($purpose === 'reset' ? '重置密码' : '注册') . '验证码 ' . $code, Mailer::codeMail($code, $purpose));
    return ['sent' => true, 'cooldown' => 60];
});

$r->add('POST', '/auth/register', function () {
    limit('reg:' . client_ip(), 10, 3600);
    $dev = Auth::device(Http::arr('device'));
    $devRaw = Models::raw(Http::arr('dev')) ?: $dev['model'];
    $account = trim(Http::str('account'));
    if (!preg_match(ACCOUNT_RE, $account)) throw new ApiError('账号只能用 4 到 20 位字母、数字或下划线', 400, 'bad_account');
    $email = norm_email(Http::str('email'));
    $pass = Http::str('password');
    check_password($pass);
    $nick = check_nickname(Http::str('nickname'));

    if (val('SELECT 1 FROM banned_devices WHERE device_id = ?', [$dev['did']])) throw new ApiError('这台设备已被限制注册', 403, 'device_banned');
    if (val('SELECT id FROM users WHERE device_id = ?', [$dev['did']])) throw new ApiError('这台设备已经注册过账号了，一台设备只能注册一个', 400, 'device_taken');
    $ipDays = (int)setting('reg_ip_days', 0);
    $ipSql = $ipDays > 0 ? ' AND created_at > ' . (now() - $ipDays * 86400) : '';
    if (setting('reg_ip_limit', true) && val('SELECT id FROM users WHERE reg_ip = ?' . $ipSql . ' LIMIT 1', [client_ip()])) {
        throw new ApiError('这个网络已经注册过账号了，一个 IP 只能注册一个', 400, 'ip_taken');
    }
    if (val('SELECT id FROM users WHERE account = ?', [$account])) throw new ApiError('账号已被占用', 400, 'account_taken');
    if (val('SELECT id FROM users WHERE email = ?', [$email])) throw new ApiError('这个邮箱已经注册过了', 400, 'email_taken');
    use_code($email, 'register', Http::str('code'));

    try {
        q('INSERT INTO users (account, email, pass_hash, nickname, device_id, device_model, reg_ip, last_ip, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$account, $email, password_hash($pass, PASSWORD_DEFAULT), $nick, $dev['did'], $devRaw, client_ip(), client_ip(), now(), now()]);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') throw new ApiError('账号、邮箱或设备已被注册', 400, 'duplicate');
        throw $e;
    }
    $uid = (int)db()->lastInsertId();
    return ['token' => Auth::issue($uid), 'user' => me_card(row('SELECT * FROM users WHERE id = ?', [$uid]))];
});

$r->add('POST', '/auth/login', function () {
    $login = trim(Http::str('login'));
    $pass = Http::str('password');
    $redis = redis();
    $failKey = 'lf:' . client_ip();
    $fails = $redis ? (int)$redis->get($failKey) : 0;
    if ($fails >= 3) Captcha::consume(Http::str('ticket'));
    limit('login:' . client_ip(), 30, 900);
    $u = str_contains($login, '@')
        ? row('SELECT * FROM users WHERE email = ?', [norm_email($login)])
        : row('SELECT * FROM users WHERE account = ?', [$login]);
    if (!$u || !password_verify($pass, $u['pass_hash'])) {
        if ($redis) { $redis->incr($failKey); $redis->expire($failKey, 1800); }
        throw new ApiError('账号或密码不对', 400, $fails + 1 >= 3 ? 'need_captcha' : 'bad_login');
    }
    if ((int)$u['status'] === 1) throw new ApiError('账号已被封禁' . ($u['ban_reason'] !== '' ? '：' . $u['ban_reason'] : ''), 403, 'banned');
    if ($redis) $redis->del($failKey);
    if (password_needs_rehash($u['pass_hash'], PASSWORD_DEFAULT)) q('UPDATE users SET pass_hash = ? WHERE id = ?', [password_hash($pass, PASSWORD_DEFAULT), $u['id']]);
    q('UPDATE users SET last_login_at = ?, last_ip = ? WHERE id = ?', [now(), client_ip(), $u['id']]);
    return ['token' => Auth::issue((int)$u['id']), 'user' => me_card($u)];
});

$r->add('POST', '/auth/reset', function () {
    limit('reset:' . client_ip(), 10, 3600);
    $email = norm_email(Http::str('email'));
    $pass = Http::str('password');
    check_password($pass);
    $u = row('SELECT id FROM users WHERE email = ?', [$email]);
    if (!$u) throw new ApiError('这个邮箱还没有注册', 400, 'email_unknown');
    use_code($email, 'reset', Http::str('code'));
    q('UPDATE users SET pass_hash = ? WHERE id = ?', [password_hash($pass, PASSWORD_DEFAULT), $u['id']]);
    Auth::revokeAll((int)$u['id']);
    return ['reset' => true];
});

$r->add('POST', '/auth/logout', function () {
    Auth::logout();
    return true;
});

// ---------- me ----------

$r->add('GET', '/me', fn() => me_card(Auth::need()));

$r->add('POST', '/me/profile', function () {
    $u = Auth::need();
    limit('profile:' . $u['id'], 20, 3600);
    $nick = check_nickname(Http::str('nickname', $u['nickname']));
    $bio = clean_text(Http::str('bio', $u['bio']), 80, false);
    q('UPDATE users SET nickname = ?, bio = ? WHERE id = ?', [$nick, $bio, $u['id']]);
    return me_card(row('SELECT * FROM users WHERE id = ?', [$u['id']]));
});

$r->add('POST', '/me/prefs', function () {
    $u = Auth::need();
    $cur = Feed::prefs($u['prefs'] ?? null);
    $in = Http::arr('notify');
    foreach ($cur['notify'] as $k => $v) if (array_key_exists($k, $in)) $cur['notify'][$k] = (bool)$in[$k];
    if (Http::str('saver') !== '') $cur['saver'] = Http::str('saver') === '1';
    q('UPDATE users SET prefs = ? WHERE id = ?', [json_encode($cur), $u['id']]);
    return $cur;
});

$r->add('POST', '/me/password', function () {
    $u = Auth::need();
    limit('pw:' . $u['id'], 10, 3600);
    if (!password_verify(Http::str('old'), $u['pass_hash'])) throw new ApiError('当前密码不对', 400, 'bad_password');
    $new = Http::str('new');
    check_password($new);
    q('UPDATE users SET pass_hash = ? WHERE id = ?', [password_hash($new, PASSWORD_DEFAULT), $u['id']]);
    q('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [$u['id'], hash('sha256', Http::bearer())]);
    return true;
});

$r->add('GET', '/me/blocks', function () {
    $u = Auth::need();
    $ids = q('SELECT target_id FROM blocks WHERE user_id = ? ORDER BY created_at DESC LIMIT 200', [$u['id']])->fetchAll(PDO::FETCH_COLUMN);
    return array_values(Feed::users($ids));
});

$r->add('GET', '/me/following', function () {
    $u = Auth::need();
    $ids = q('SELECT target_id FROM follows WHERE user_id = ? ORDER BY created_at DESC LIMIT 500', [$u['id']])->fetchAll(PDO::FETCH_COLUMN);
    return array_values(Feed::users($ids));
});

$r->add('POST', '/me/avatar', function () {
    $u = Auth::need();
    limit('avatar:' . $u['id'], 10, 3600);
    if (!Img::diskOk()) throw new ApiError('服务器空间不足，暂时不能上传', 507, 'disk_full');
    $src = Img::fromUpload('file');
    $sq = Img::square($src['im'], 256);
    $rel = Img::name('avatar') . '.webp';
    Img::save($sq, $rel, 82);
    $old = $u['avatar'];
    q('UPDATE users SET avatar = ? WHERE id = ?', [$rel, $u['id']]);
    if ($old !== '' && str_starts_with($old, 'uploads/avatar/')) @unlink(SITE_DIR . '/' . $old);
    return ['avatar' => '/' . $rel];
});

$r->add('GET', '/me/favorites', function () {
    $u = Auth::need();
    $before = Http::int('before');
    $rows = q('SELECT p.*, f.created_at AS fav_at FROM favorites f JOIN posts p ON p.id = f.post_id WHERE f.user_id = ? AND p.deleted = 0 AND p.status = 1'
        . ($before ? ' AND f.created_at < ?' : '') . ' ORDER BY f.created_at DESC LIMIT ' . Feed::PAGE,
        $before ? [$u['id'], $before] : [$u['id']])->fetchAll();
    $items = Feed::posts($rows, $u);
    return ['items' => $items, 'next' => count($rows) === Feed::PAGE ? (int)end($rows)['fav_at'] : 0];
});

$r->add('GET', '/me/letters', function () {
    $u = Auth::need();
    $before = Http::int('before');
    $rows = q('SELECT * FROM letters WHERE user_id = ?' . ($before ? ' AND id < ?' : '') . ' ORDER BY id DESC LIMIT 20',
        $before ? [$u['id'], $before] : [$u['id']])->fetchAll();
    $actors = Feed::users(array_column($rows, 'actor_id'));
    $items = array_map(fn($l) => [
        'id' => (int)$l['id'], 'type' => $l['type'], 'post' => (int)$l['post_id'], 'comment' => (int)$l['comment_id'],
        'excerpt' => $l['excerpt'], 'read' => (bool)$l['is_read'], 'time' => (int)$l['created_at'],
        'actor' => $actors[(int)$l['actor_id']] ?? null,
    ], $rows);
    return ['items' => $items, 'next' => count($rows) === 20 ? (int)end($rows)['id'] : 0];
});

$r->add('POST', '/me/letters/read', function () {
    $u = Auth::need();
    q('UPDATE letters SET is_read = 1 WHERE user_id = ? AND is_read = 0', [$u['id']]);
    return true;
});

$r->add('GET', '/me/unread', function () {
    $u = Auth::need();
    return ['letters' => (int)val('SELECT COUNT(*) FROM letters WHERE user_id = ? AND is_read = 0', [$u['id']])];
});

// ---------- user profile ----------

$r->add('GET', '/users/{id}', function ($a) {
    $u = row('SELECT * FROM users WHERE id = ?', [$a['id']]);
    if (!$u) throw new ApiError('用户不存在', 404, 'user_gone');
    $o = Feed::user($u, true);
    $me = Auth::user();
    $o['isFollowing'] = $me ? (bool)val('SELECT 1 FROM follows WHERE user_id = ? AND target_id = ?', [$me['id'], $u['id']]) : false;
    $o['isBlocked'] = $me ? (bool)val('SELECT 1 FROM blocks WHERE user_id = ? AND target_id = ?', [$me['id'], $u['id']]) : false;
    $o['isMe'] = $me && (int)$me['id'] === (int)$u['id'];
    return $o;
});

$r->add('POST', '/users/{id}/follow', function ($a) {
    $u = Auth::need();
    limit('follow:' . $u['id'], 60, 600);
    $t = row('SELECT id FROM users WHERE id = ?', [$a['id']]);
    if (!$t || (int)$t['id'] === (int)$u['id']) throw new ApiError('不能关注这个人', 400, 'bad_target');
    $on = Http::str('on', '1') !== '0';
    if ($on) {
        if (q('INSERT IGNORE INTO follows (user_id, target_id, created_at) VALUES (?, ?, ?)', [$u['id'], $t['id'], now()])->rowCount()) {
            q('UPDATE users SET following_count = following_count + 1 WHERE id = ?', [$u['id']]);
            q('UPDATE users SET follower_count = follower_count + 1 WHERE id = ?', [$t['id']]);
            $dup = val("SELECT id FROM letters WHERE user_id = ? AND actor_id = ? AND type = 'follow' AND created_at > ?", [$t['id'], $u['id'], now() - 86400]);
            if (!$dup) Feed::letter((int)$t['id'], (int)$u['id'], 'follow', 0, 0, '');
            Grow::award((int)$t['id'], 'followed', (string)$u['id']);
        }
    } elseif (q('DELETE FROM follows WHERE user_id = ? AND target_id = ?', [$u['id'], $t['id']])->rowCount()) {
        q('UPDATE users SET following_count = GREATEST(following_count, 1) - 1 WHERE id = ?', [$u['id']]);
        q('UPDATE users SET follower_count = GREATEST(follower_count, 1) - 1 WHERE id = ?', [$t['id']]);
    }
    return ['following' => $on, 'followers' => (int)val('SELECT follower_count FROM users WHERE id = ?', [$t['id']])];
});

$r->add('POST', '/users/{id}/block', function ($a) {
    $u = Auth::need();
    $t = row('SELECT id, role FROM users WHERE id = ?', [$a['id']]);
    if (!$t || (int)$t['id'] === (int)$u['id']) throw new ApiError('不能屏蔽这个人', 400, 'bad_target');
    if (Http::str('on', '1') !== '0') {
        if ($t['role'] === 'dev') throw new ApiError('开发者账号不能屏蔽', 400, 'forbidden');
        q('INSERT IGNORE INTO blocks (user_id, target_id, created_at) VALUES (?, ?, ?)', [$u['id'], $t['id'], now()]);
        if (q('DELETE FROM follows WHERE user_id = ? AND target_id = ?', [$u['id'], $t['id']])->rowCount()) {
            q('UPDATE users SET following_count = GREATEST(following_count, 1) - 1 WHERE id = ?', [$u['id']]);
            q('UPDATE users SET follower_count = GREATEST(follower_count, 1) - 1 WHERE id = ?', [$t['id']]);
        }
        return ['blocked' => true];
    }
    q('DELETE FROM blocks WHERE user_id = ? AND target_id = ?', [$u['id'], $t['id']]);
    return ['blocked' => false];
});

$r->add('GET', '/users/{id}/posts', function ($a) {
    $me = Auth::user();
    $before = Http::int('before');
    $own = $me && (int)$me['id'] === (int)$a['id'];
    $rows = q('SELECT * FROM posts WHERE user_id = ? AND deleted = 0' . ($own ? '' : ' AND status = 1') . ($before ? ' AND id < ?' : '') . ' ORDER BY id DESC LIMIT ' . Feed::PAGE,
        $before ? [$a['id'], $before] : [$a['id']])->fetchAll();
    return ['items' => Feed::posts($rows, $me), 'next' => count($rows) === Feed::PAGE ? (int)end($rows)['id'] : 0];
});

// ---------- posts ----------

// square: sort=new|hot, kind=post|bug|config|keymap for one type, feed=follow for people you follow
$r->add('GET', '/posts', function () {
    $me = Auth::user();
    $kind = Http::str('kind');
    $where = 'p.deleted = 0 AND p.status = 1';
    $args = [];
    if (in_array($kind, KINDS, true)) {
        $where .= ' AND p.kind = ?';
        $args[] = $kind;
    }
    if (Http::str('feed') === 'follow') {
        if (!$me) throw new ApiError('请先登录', 401, 'unauthorized');
        $where .= ' AND p.user_id IN (SELECT target_id FROM follows WHERE user_id = ?)';
        $args[] = $me['id'];
    }
    [$bs, $ba] = Feed::blockSql($me, 'p.user_id');
    $where .= $bs;
    $args = array_merge($args, $ba);

    if (Http::str('sort') === 'hot' || ($kind === 'config' && Http::str('soc') !== '')) {
        $page = max(0, min(30, Http::int('page')));
        $order = '(p.like_count * 2 + p.comment_count * 3 + p.fav_count * 2 + p.apply_count * 3 + 1) / POW((? - p.created_at) / 3600 + 2, 1.4) DESC, p.id DESC';
        $oargs = [now()];
        if ($kind === 'config' && ($soc = strtoupper(preg_replace('/[^A-Za-z0-9 ]/', '', Http::str('soc')))) !== '') {
            $order = '(p.device_model LIKE ?) DESC, ' . (Http::str('sort') === 'hot' ? $order : 'p.id DESC');
            $oargs = Http::str('sort') === 'hot' ? ['%|' . $soc, now()] : ['%|' . $soc];
        } else {
            $where .= ' AND p.created_at > ?';
            $args[] = now() - 30 * 86400;
        }
        $rows = q("SELECT p.* FROM posts p WHERE $where ORDER BY $order LIMIT " . Feed::PAGE . ' OFFSET ' . ($page * Feed::PAGE), array_merge($args, $oargs))->fetchAll();
        return ['items' => Feed::posts($rows, $me), 'next' => count($rows) === Feed::PAGE ? $page + 1 : 0];
    }

    $before = Http::int('before');
    $pinned = [];
    if (!$before && $kind === '' && Http::str('feed') === '') {
        $pinned = Feed::posts(q('SELECT * FROM posts p WHERE p.deleted = 0 AND p.status = 1 AND p.pinned_at > 0 ORDER BY p.pinned_at DESC LIMIT 5')->fetchAll(), $me);
    }
    if ($kind === '' && Http::str('feed') === '') $where .= ' AND p.pinned_at = 0';
    if ($before) {
        $where .= ' AND p.id < ?';
        $args[] = $before;
    }
    $rows = q("SELECT p.* FROM posts p WHERE $where ORDER BY p.id DESC LIMIT " . Feed::PAGE, $args)->fetchAll();
    return ['items' => Feed::posts($rows, $me), 'pinned' => $pinned, 'next' => count($rows) === Feed::PAGE ? (int)end($rows)['id'] : 0];
});

$r->add('GET', '/search', function () {
    $me = Auth::user();
    limit('search:' . client_ip(), 60, 60, '搜得太快了，歇一会儿');
    $kw = trim(Http::str('q'));
    if (strlen_u($kw) < 1 || strlen_u($kw) > 40) throw new ApiError('关键词太长或太短', 400, 'bad_query');
    $like = '%' . addcslashes($kw, '%_\\') . '%';
    $page = max(0, min(20, Http::int('page')));
    $users = $page === 0 ? array_map(fn($u) => Feed::user($u, true), q('SELECT * FROM users WHERE status = 0 AND (nickname LIKE ? OR account = ?) ORDER BY follower_count DESC, id ASC LIMIT 6', [$like, $kw])->fetchAll()) : [];
    [$bs, $ba] = Feed::blockSql($me, 'p.user_id');
    $rows = q("SELECT p.* FROM posts p WHERE p.deleted = 0 AND p.status = 1 AND p.content LIKE ?$bs ORDER BY p.id DESC LIMIT " . Feed::PAGE . ' OFFSET ' . ($page * Feed::PAGE), array_merge([$like], $ba))->fetchAll();
    return ['users' => $users, 'items' => Feed::posts($rows, $me), 'next' => count($rows) === Feed::PAGE ? $page + 1 : 0];
});

// views: one per person per 24 h (account if signed in, else IP), the author doesn't count
function count_view(array $p, ?array $me): void
{
    if ((int)$p['status'] !== 1 || ($me && (int)$me['id'] === (int)$p['user_id'])) return;
    $r = redis();
    if (!$r) return;
    $who = $me ? 'u' . $me['id'] : 'i' . md5(client_ip());
    if ($r->set('pv:' . $p['id'] . ':' . $who, 1, ['nx', 'ex' => 86400])) {
        q('UPDATE posts SET view_count = view_count + 1 WHERE id = ?', [$p['id']]);
    }
}

$r->add('GET', '/posts/{id}', function ($a) {
    $me = Auth::user();
    $p = post_or_404($a['id']);
    count_view($p, $me);
    $p['view_count'] = (int)val('SELECT view_count FROM posts WHERE id = ?', [$p['id']]);
    return Feed::posts([$p], $me)[0];
});

// applies: one per account per config, the author doesn't count
$r->add('POST', '/posts/{id}/apply', function ($a) {
    $u = Auth::need();
    limit('apply:' . $u['id'], 60, 600);
    $p = post_or_404($a['id'], true);
    if (!in_array($p['kind'], APPLY_KINDS, true)) throw new ApiError('这个帖子不能套用', 400, 'not_config');
    $applied = (int)$u['id'] !== (int)$p['user_id']
        && q('INSERT IGNORE INTO post_applies (post_id, user_id, created_at) VALUES (?, ?, ?)', [$p['id'], $u['id'], now()])->rowCount() > 0;
    if ($applied) {
        q('UPDATE posts SET apply_count = apply_count + 1 WHERE id = ?', [$p['id']]);
        Grow::award((int)$p['user_id'], 'applied', $p['id'] . ':' . $u['id']);
    }
    $o = ['counted' => $applied, 'applies' => (int)val('SELECT apply_count FROM posts WHERE id = ?', [$p['id']])];
    if ($p['kind'] === 'keymap') $o['data'] = json_decode((string)$p['meta'], true)['data'] ?? '';
    if ($p['kind'] === 'gun') $o['g'] = json_decode((string)$p['meta'], true)['g'] ?? [];
    return $o;
});

$r->add('POST', '/uploads', function () {
    $u = Auth::need();
    limit('up:' . $u['id'], 60, 86400, '今天上传的图片太多了');
    limit('upm:' . $u['id'], 12, 60);
    if (!Img::diskOk()) throw new ApiError('服务器空间不足，暂时不能上传', 507, 'disk_full');
    $src = Img::fromUpload('file');
    $base = Img::name('post');
    $big = Img::fit($src['im'], 1600);
    $bytes = Img::save($big, $base . '.webp', 76);
    $w = imagesx($big); $h = imagesy($big);
    $thumb = Img::fit($big, 480);
    $bytes += Img::save($thumb, $base . '_s.webp', 68);
    q('INSERT INTO images (user_id, path, thumb, w, h, bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [$u['id'], $base . '.webp', $base . '_s.webp', $w, $h, $bytes, now()]);
    return ['id' => (int)db()->lastInsertId(), 'url' => '/' . $base . '.webp', 'thumb' => '/' . $base . '_s.webp', 'w' => $w, 'h' => $h];
});

$r->add('POST', '/posts', function () {
    $u = Auth::need();
    limit('post:' . $u['id'], 5, 600, '发帖太频繁了，歇一会儿');
    limit('postd:' . $u['id'], 30, 86400, '今天发的帖子太多了');
    $kind = in_array(Http::str('kind'), KINDS, true) ? Http::str('kind') : 'post';
    $content = clean_text(Http::str('content'), 2000);
    $imgIds = Http::arr('images');
    $meta = kind_meta($kind);
    if ($content === '' && !$imgIds && !in_array($kind, APPLY_KINDS, true)) throw new ApiError('说点什么吧', 400, 'empty');
    Sticker::check((int)$u['id'], $content);
    $pending = need_review($u, 'posts');
    db()->beginTransaction();
    $imgs = Feed::claimImages((int)$u['id'], $imgIds, 9);
    q('INSERT INTO posts (user_id, kind, status, content, images, meta, device_model, notified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$u['id'], $kind, $pending ? 0 : 1, $content, json_encode($imgs, JSON_UNESCAPED_SLASHES), $meta, device_raw($u), $pending ? 0 : 1, now()]);
    $id = (int)db()->lastInsertId();
    q('UPDATE users SET post_count = post_count + 1 WHERE id = ?', [$u['id']]);
    db()->commit();
    if ($pending) ReviewMail::kick();
    else Grow::award((int)$u['id'], 'post', (string)$id);
    return Feed::posts([row('SELECT * FROM posts WHERE id = ?', [$id])], $u)[0];
});

$r->add('DELETE', '/posts/{id}', function ($a) {
    $u = Auth::need();
    $p = post_or_404($a['id']);
    if ((int)$p['user_id'] !== (int)$u['id']) throw new ApiError('只能删除自己的帖子', 403, 'forbidden');
    q('UPDATE posts SET deleted = 1 WHERE id = ?', [$p['id']]);
    q('UPDATE users SET post_count = GREATEST(post_count, 1) - 1 WHERE id = ?', [$u['id']]);
    return true;
});

$r->add('POST', '/posts/{id}/like', function ($a) {
    $u = Auth::need();
    limit('like:' . $u['id'], 120, 600);
    $p = post_or_404($a['id'], true);
    $on = Http::str('on', '1') !== '0';
    if ($on) {
        $n = q('INSERT IGNORE INTO likes (user_id, target_type, target_id, created_at) VALUES (?, 1, ?, ?)', [$u['id'], $p['id'], now()])->rowCount();
        if ($n) {
            q('UPDATE posts SET like_count = like_count + 1 WHERE id = ?', [$p['id']]);
            Feed::letter((int)$p['user_id'], (int)$u['id'], 'like_post', (int)$p['id'], 0, Feed::excerpt($p['content']));
            if ((int)$p['user_id'] !== (int)$u['id']) Grow::award((int)$p['user_id'], 'liked', 'p' . $p['id'] . ':' . $u['id']);
        }
    } else {
        $n = q('DELETE FROM likes WHERE user_id = ? AND target_type = 1 AND target_id = ?', [$u['id'], $p['id']])->rowCount();
        if ($n) q('UPDATE posts SET like_count = GREATEST(like_count, 1) - 1 WHERE id = ?', [$p['id']]);
    }
    return ['liked' => $on, 'likes' => (int)val('SELECT like_count FROM posts WHERE id = ?', [$p['id']])];
});

$r->add('POST', '/posts/{id}/fav', function ($a) {
    $u = Auth::need();
    limit('fav:' . $u['id'], 120, 600);
    $p = post_or_404($a['id'], true);
    $on = Http::str('on', '1') !== '0';
    if ($on) {
        $n = q('INSERT IGNORE INTO favorites (user_id, post_id, created_at) VALUES (?, ?, ?)', [$u['id'], $p['id'], now()])->rowCount();
        if ($n) {
            q('UPDATE posts SET fav_count = fav_count + 1 WHERE id = ?', [$p['id']]);
            Feed::letter((int)$p['user_id'], (int)$u['id'], 'fav', (int)$p['id'], 0, Feed::excerpt($p['content']));
            if ((int)$p['user_id'] !== (int)$u['id']) Grow::award((int)$p['user_id'], 'faved', $p['id'] . ':' . $u['id']);
        }
    } else {
        $n = q('DELETE FROM favorites WHERE user_id = ? AND post_id = ?', [$u['id'], $p['id']])->rowCount();
        if ($n) q('UPDATE posts SET fav_count = GREATEST(fav_count, 1) - 1 WHERE id = ?', [$p['id']]);
    }
    return ['faved' => $on, 'favs' => (int)val('SELECT fav_count FROM posts WHERE id = ?', [$p['id']])];
});

$r->add('POST', '/posts/{id}/translate', function ($a) {
    $p = post_or_404($a['id']);
    return Translate::run($p['content'], Http::str('to'));
});

// batch translate: the panel sends post body, config items and comments in one go
$r->add('POST', '/translate', function () {
    $to = Http::str('to') === 'en' ? 'en' : 'zh-CN';
    $texts = array_slice(array_filter(Http::arr('texts'), 'is_string'), 0, Translate::MAX_ITEMS);
    return ['to' => $to, 'out' => Translate::many(array_values($texts), $to)];
});

// ---------- comments ----------

$r->add('GET', '/posts/{id}/comments', function ($a) {
    $me = Auth::user();
    post_or_404($a['id']);
    $after = Http::int('after');
    [$vis, $va] = comment_vis($me);
    $roots = q('SELECT * FROM comments WHERE post_id = ? AND root_id = 0 AND deleted = 0' . $vis . ($after ? ' AND id > ?' : '') . ' ORDER BY id ASC LIMIT 20',
        array_merge([$a['id']], $va, $after ? [$after] : []))->fetchAll();
    $items = Feed::comments($roots, $me);
    $rootIds = array_map(fn($c) => $c['id'], $items);
    if ($rootIds) {
        $in = implode(',', array_fill(0, count($rootIds), '?'));
        [$cv, $cva] = comment_vis($me, 'c.');
        $previews = q("SELECT c.* FROM comments c WHERE c.root_id IN ($in) AND c.deleted = 0$cv AND (SELECT COUNT(*) FROM comments c2 WHERE c2.root_id = c.root_id AND c2.deleted = 0 AND c2.status = 1 AND c2.id < c.id) < 2 ORDER BY c.id ASC", array_merge($rootIds, $cva))->fetchAll();
        $byRoot = [];
        foreach (Feed::comments($previews, $me) as $c) $byRoot[$c['root']][] = $c;
        foreach ($items as &$it) $it['preview'] = $byRoot[$it['id']] ?? [];
        unset($it);
    }
    return ['items' => $items, 'next' => count($roots) === 20 ? (int)end($roots)['id'] : 0];
});

$r->add('GET', '/comments/{id}/replies', function ($a) {
    $me = Auth::user();
    $after = Http::int('after');
    [$vis, $va] = comment_vis($me);
    $rows = q('SELECT * FROM comments WHERE root_id = ? AND deleted = 0' . $vis . ($after ? ' AND id > ?' : '') . ' ORDER BY id ASC LIMIT 30',
        array_merge([$a['id']], $va, $after ? [$after] : []))->fetchAll();
    return ['items' => Feed::comments($rows, $me), 'next' => count($rows) === 30 ? (int)end($rows)['id'] : 0];
});

$r->add('POST', '/posts/{id}/comments', function ($a) {
    $u = Auth::need();
    limit('cmt:' . $u['id'], 10, 120, '评论太快了，歇一会儿');
    limit('cmtd:' . $u['id'], 200, 86400, '今天的评论太多了');
    $p = post_or_404($a['id'], true);
    $content = clean_text(Http::str('content'), 500);
    $imgIds = Http::arr('images');
    if ($content === '' && !$imgIds) throw new ApiError('说点什么吧', 400, 'empty');
    Sticker::check((int)$u['id'], $content);
    $rootId = 0; $replyTo = null;
    if ($rid = Http::int('reply_to')) {
        $replyTo = row('SELECT * FROM comments WHERE id = ? AND post_id = ? AND deleted = 0', [$rid, $p['id']]);
        if (!$replyTo) throw new ApiError('要回复的评论已被删除', 404, 'comment_gone');
        $rootId = (int)$replyTo['root_id'] ?: (int)$replyTo['id'];
    }
    $pending = need_review($u, 'comments');
    db()->beginTransaction();
    $imgs = Feed::claimImages((int)$u['id'], $imgIds, 6);
    // image keeps the first one for old panels, images holds all
    q('INSERT INTO comments (post_id, user_id, status, root_id, reply_to_id, reply_to_user, content, image, images, device_model, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$p['id'], $u['id'], $pending ? 0 : 1, $rootId, $replyTo ? $replyTo['id'] : 0, $replyTo ? $replyTo['user_id'] : 0, $content,
            $imgs ? json_encode($imgs[0], JSON_UNESCAPED_SLASHES) : '', $imgs ? json_encode($imgs, JSON_UNESCAPED_SLASHES) : null, device_raw($u), now()]);
    $cid = (int)db()->lastInsertId();
    if (!$pending) comment_counted(row('SELECT * FROM comments WHERE id = ?', [$cid]), 1);
    db()->commit();
    if (!$pending) {
        comment_letters(row('SELECT * FROM comments WHERE id = ?', [$cid]));
        Grow::award((int)$u['id'], 'comment', (string)$cid);
    }
    return Feed::comments([row('SELECT * FROM comments WHERE id = ?', [$cid])], $u)[0];
});

$r->add('DELETE', '/comments/{id}', function ($a) {
    $u = Auth::need();
    $c = row('SELECT * FROM comments WHERE id = ? AND deleted = 0', [$a['id']]);
    if (!$c) throw new ApiError('评论不存在或已删除', 404, 'comment_gone');
    if ((int)$c['user_id'] !== (int)$u['id']) throw new ApiError('只能删除自己的评论', 403, 'forbidden');
    db()->beginTransaction();
    $n = comment_remove($c, 1);
    db()->commit();
    return ['removed' => $n];
});

$r->add('POST', '/comments/{id}/like', function ($a) {
    $u = Auth::need();
    limit('like:' . $u['id'], 120, 600);
    $c = row('SELECT * FROM comments WHERE id = ? AND deleted = 0 AND status = 1', [$a['id']]);
    if (!$c) throw new ApiError('评论不存在或已删除', 404, 'comment_gone');
    $on = Http::str('on', '1') !== '0';
    if ($on) {
        $n = q('INSERT IGNORE INTO likes (user_id, target_type, target_id, created_at) VALUES (?, 2, ?, ?)', [$u['id'], $c['id'], now()])->rowCount();
        if ($n) {
            q('UPDATE comments SET like_count = like_count + 1 WHERE id = ?', [$c['id']]);
            Feed::letter((int)$c['user_id'], (int)$u['id'], 'like_comment', (int)$c['post_id'], (int)$c['id'], Feed::excerpt($c['content'] !== '' ? $c['content'] : '[图片]'));
            if ((int)$c['user_id'] !== (int)$u['id']) Grow::award((int)$c['user_id'], 'liked', 'c' . $c['id'] . ':' . $u['id']);
        }
    } else {
        $n = q('DELETE FROM likes WHERE user_id = ? AND target_type = 2 AND target_id = ?', [$u['id'], $c['id']])->rowCount();
        if ($n) q('UPDATE comments SET like_count = GREATEST(like_count, 1) - 1 WHERE id = ?', [$c['id']]);
    }
    return ['liked' => $on, 'likes' => (int)val('SELECT like_count FROM comments WHERE id = ?', [$c['id']])];
});

$r->add('POST', '/comments/{id}/translate', function ($a) {
    $c = row('SELECT content FROM comments WHERE id = ? AND deleted = 0', [$a['id']]);
    if (!$c) throw new ApiError('评论不存在或已删除', 404, 'comment_gone');
    return Translate::run($c['content'], Http::str('to'));
});

// ---------- reports ----------

$r->add('POST', '/reports', function () {
    $u = Auth::need();
    limit('report:' . $u['id'], 20, 3600, '举报太频繁了');
    $type = Http::str('type') === 'comment' ? 2 : 1;
    $id = Http::int('id');
    $reason = Http::str('reason');
    if (!in_array($reason, ['spam', 'abuse', 'porn', 'cheat', 'other'], true)) throw new ApiError('请选择举报原因', 400, 'bad_reason');
    $t = $type === 1 ? row('SELECT id, user_id FROM posts WHERE id = ? AND deleted = 0 AND status = 1', [$id]) : row('SELECT id, user_id FROM comments WHERE id = ? AND deleted = 0', [$id]);
    if (!$t) throw new ApiError('内容不存在或已删除', 404, 'gone');
    if ((int)$t['user_id'] === (int)$u['id']) throw new ApiError('不能举报自己', 400, 'self');
    $n = q('INSERT IGNORE INTO reports (user_id, target_type, target_id, reason, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [$u['id'], $type, $id, $reason, clean_text(Http::str('note'), 200, false), now()])->rowCount();
    if ($n) {
        q('UPDATE ' . ($type === 1 ? 'posts' : 'comments') . ' SET report_count = report_count + 1 WHERE id = ?', [$id]);
        ReviewMail::kick();
    }
    return ['reported' => true];
});
