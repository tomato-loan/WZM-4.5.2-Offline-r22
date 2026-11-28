<?php
declare(strict_types=1);

/** @var Router $r */

function admin_user_row(array $u): array
{
    return [
        'id' => (int)$u['id'], 'account' => $u['account'], 'email' => $u['email'], 'nickname' => $u['nickname'],
        'avatar' => Feed::avatarUrl($u['avatar']), 'bio' => $u['bio'], 'dev' => $u['role'] === 'dev',
        'banned' => (int)$u['status'] === 1, 'banReason' => $u['ban_reason'], 'device' => $u['device_id'] ?? '',
        'model' => Models::label((string)$u['device_model']), 'modelRaw' => $u['device_model'], 'regIp' => $u['reg_ip'], 'lastIp' => $u['last_ip'], 'posts' => (int)$u['post_count'],
        'joined' => (int)$u['created_at'], 'lastLogin' => (int)$u['last_login_at'],
        'exp' => (int)($u['exp'] ?? 0), 'lv' => (int)($u['lv'] ?? 1), 'points' => (int)($u['points'] ?? 0),
    ];
}

$r->add('POST', '/admin/login', function () {
    limit('alogin:' . client_ip(), 20, 900, '尝试次数太多，15 分钟后再试');
    $name = trim(Http::str('username'));
    $a = row('SELECT * FROM admins WHERE username = ?', [$name]);
    if ($a && $a['locked_until'] > now()) throw new ApiError('密码错太多次，' . ceil(($a['locked_until'] - now()) / 60) . ' 分钟后再试', 429, 'locked');
    if (!$a || !password_verify(Http::str('password'), $a['pass_hash'])) {
        if ($a) {
            $f = (int)$a['fail_count'] + 1;
            q('UPDATE admins SET fail_count = ?, locked_until = ? WHERE id = ?', [$f >= 5 ? 0 : $f, $f >= 5 ? now() + 900 : 0, $a['id']]);
        }
        app_log('admin', 'login failed ' . client_ip() . ' ' . mb_substr($name, 0, 32));
        throw new ApiError('账号或密码不对', 400, 'bad_login');
    }
    q('UPDATE admins SET fail_count = 0, locked_until = 0, last_login_at = ? WHERE id = ?', [now(), $a['id']]);
    $token = bin2hex(random_bytes(32));
    q('INSERT INTO admin_sessions (token_hash, admin_id, expires_at, ip) VALUES (?, ?, ?, ?)', [hash('sha256', $token), $a['id'], now() + AdminAuth::TTL, client_ip()]);
    q('DELETE FROM admin_sessions WHERE expires_at < ?', [now()]);
    AdminAuth::log($a, 'login');
    return ['token' => $token, 'username' => $a['username']];
});

$r->add('POST', '/admin/logout', function () {
    AdminAuth::need();
    q('DELETE FROM admin_sessions WHERE token_hash = ?', [hash('sha256', Http::bearer())]);
    return true;
});

$r->add('GET', '/admin/me', fn() => AdminAuth::need());

$r->add('POST', '/admin/password', function () {
    $a = AdminAuth::need();
    $full = row('SELECT * FROM admins WHERE id = ?', [$a['id']]);
    if (!password_verify(Http::str('old'), $full['pass_hash'])) throw new ApiError('当前密码不对', 400, 'bad_password');
    $new = Http::str('new');
    if (strlen($new) < 10) throw new ApiError('新密码至少 10 位', 400, 'weak_password');
    q('UPDATE admins SET pass_hash = ? WHERE id = ?', [password_hash($new, PASSWORD_DEFAULT), $a['id']]);
    q('DELETE FROM admin_sessions WHERE admin_id = ? AND token_hash <> ?', [$a['id'], hash('sha256', Http::bearer())]);
    AdminAuth::log($a, 'password');
    return true;
});

$r->add('GET', '/admin/stats', function () {
    AdminAuth::need();
    $day = strtotime('today');
    $up = (int)val('SELECT COALESCE(SUM(bytes), 0) FROM images');
    $free = @disk_free_space(SITE_DIR);
    return [
        'users' => (int)val('SELECT COUNT(*) FROM users'),
        'usersToday' => (int)val('SELECT COUNT(*) FROM users WHERE created_at >= ?', [$day]),
        'banned' => (int)val('SELECT COUNT(*) FROM users WHERE status = 1'),
        'posts' => (int)val('SELECT COUNT(*) FROM posts WHERE deleted = 0'),
        'postsToday' => (int)val('SELECT COUNT(*) FROM posts WHERE deleted = 0 AND created_at >= ?', [$day]),
        'comments' => (int)val('SELECT COUNT(*) FROM comments WHERE deleted = 0'),
        'commentsToday' => (int)val('SELECT COUNT(*) FROM comments WHERE deleted = 0 AND created_at >= ?', [$day]),
        'imageBytes' => $up,
        'diskFree' => $free === false ? 0 : (int)$free,
        'notice' => row('SELECT id, content, created_at FROM notices WHERE published = 1 ORDER BY id DESC LIMIT 1'),
        'pendingPosts' => (int)val('SELECT COUNT(*) FROM posts WHERE status = 0 AND deleted = 0'),
        'pendingComments' => (int)val('SELECT COUNT(*) FROM comments WHERE status = 0 AND deleted = 0'),
        'openReports' => (int)val('SELECT COUNT(*) FROM reports WHERE status = 0'),
        'openBugs' => (int)val("SELECT COUNT(*) FROM posts WHERE kind = 'bug' AND deleted = 0 AND status = 1 AND bug_state < 2"),
        'log' => q('SELECT action, detail, ip, created_at FROM admin_log ORDER BY id DESC LIMIT 8')->fetchAll(),
    ];
});

// ---------- users ----------

$r->add('GET', '/admin/users', function () {
    AdminAuth::need();
    $kw = trim(Http::str('q'));
    $filter = Http::str('filter');
    $page = max(0, Http::int('page'));
    $where = ['1=1']; $args = [];
    if ($kw !== '') {
        $where[] = '(account LIKE ? OR email LIKE ? OR nickname LIKE ? OR device_id = ? OR reg_ip = ? OR last_ip = ? OR id = ?)';
        $like = '%' . addcslashes($kw, '%_\\') . '%';
        array_push($args, $like, $like, $like, $kw, $kw, $kw, ctype_digit($kw) ? (int)$kw : 0);
    }
    if ($filter === 'banned') $where[] = 'status = 1';
    $sql = 'FROM users WHERE ' . implode(' AND ', $where);
    $total = (int)val('SELECT COUNT(*) ' . $sql, $args);
    $rows = q('SELECT * ' . $sql . ' ORDER BY id DESC LIMIT 20 OFFSET ' . ($page * 20), $args)->fetchAll();
    return ['items' => array_map('admin_user_row', $rows), 'total' => $total, 'page' => $page];
});

$r->add('GET', '/admin/users/{id}', function ($a) {
    AdminAuth::need();
    $u = row('SELECT * FROM users WHERE id = ?', [$a['id']]);
    if (!$u) throw new ApiError('用户不存在', 404, 'user_gone');
    $o = admin_user_row($u);
    $o['comments'] = (int)val('SELECT COUNT(*) FROM comments WHERE user_id = ? AND deleted = 0', [$u['id']]);
    $o['deviceBanned'] = $u['device_id'] ? (bool)val('SELECT 1 FROM banned_devices WHERE device_id = ?', [$u['device_id']]) : false;
    $o['recent'] = Feed::posts(q('SELECT * FROM posts WHERE user_id = ? AND deleted = 0 ORDER BY id DESC LIMIT 5', [$u['id']])->fetchAll(), null);
    return $o;
});

$r->add('POST', '/admin/users/{id}/ban', function ($a) {
    $ad = AdminAuth::need();
    $u = row('SELECT * FROM users WHERE id = ?', [$a['id']]);
    if (!$u) throw new ApiError('用户不存在', 404, 'user_gone');
    if ($u['role'] === 'dev') throw new ApiError('开发者账号不能封禁', 400, 'forbidden');
    $reason = clean_text(Http::str('reason'), 100, false);
    q('UPDATE users SET status = 1, ban_reason = ? WHERE id = ?', [$reason, $u['id']]);
    Auth::revokeAll((int)$u['id']);
    if (Http::str('device') === '1' && $u['device_id']) {
        q('INSERT IGNORE INTO banned_devices (device_id, reason, created_at) VALUES (?, ?, ?)', [$u['device_id'], $reason, now()]);
    }
    if (Http::str('hide') === '1') q('UPDATE posts SET deleted = 1 WHERE user_id = ?', [$u['id']]);
    AdminAuth::log($ad, 'ban', '#' . $u['id'] . ' ' . $u['account'] . ' ' . $reason);
    return true;
});

$r->add('POST', '/admin/users/{id}/unban', function ($a) {
    $ad = AdminAuth::need();
    $u = row('SELECT * FROM users WHERE id = ?', [$a['id']]);
    if (!$u) throw new ApiError('用户不存在', 404, 'user_gone');
    q('UPDATE users SET status = 0, ban_reason = \'\' WHERE id = ?', [$u['id']]);
    if ($u['device_id']) q('DELETE FROM banned_devices WHERE device_id = ?', [$u['device_id']]);
    AdminAuth::log($ad, 'unban', '#' . $u['id'] . ' ' . $u['account']);
    return true;
});

// ---------- content ----------

$r->add('GET', '/admin/posts', function () {
    AdminAuth::need();
    $kw = trim(Http::str('q'));
    $page = max(0, Http::int('page'));
    $args = [];
    $where = 'p.deleted = 0';
    if ($kw !== '') {
        $where .= ' AND (p.content LIKE ? OR u.nickname LIKE ? OR u.account LIKE ?)';
        $like = '%' . addcslashes($kw, '%_\\') . '%';
        $args = [$like, $like, $like];
    }
    $kind = Http::str('kind');
    if (in_array($kind, KINDS, true)) {
        $where .= ' AND p.kind = ?';
        $args[] = $kind;
    }
    if (Http::str('pinned') === '1') $where .= ' AND p.pinned_at > 0';
    $rows = q("SELECT p.* FROM posts p JOIN users u ON u.id = p.user_id WHERE $where ORDER BY p.pinned_at DESC, p.id DESC LIMIT 20 OFFSET " . ($page * 20), $args)->fetchAll();
    $total = (int)val("SELECT COUNT(*) FROM posts p JOIN users u ON u.id = p.user_id WHERE $where", $args);
    return ['items' => Feed::posts($rows, null, true), 'total' => $total, 'page' => $page];
});

$r->add('DELETE', '/admin/posts/{id}', function ($a) {
    $ad = AdminAuth::need();
    $p = row('SELECT * FROM posts WHERE id = ? AND deleted = 0', [$a['id']]);
    if (!$p) throw new ApiError('帖子不存在或已删除', 404, 'post_gone');
    q('UPDATE posts SET deleted = 2 WHERE id = ?', [$p['id']]);
    q('UPDATE reports SET status = 1, handled_at = ? WHERE target_type = 1 AND target_id = ? AND status = 0', [now(), $p['id']]);
    q('UPDATE users SET post_count = GREATEST(post_count, 1) - 1 WHERE id = ?', [$p['user_id']]);
    Grow::revokePost((int)$p['id']);
    AdminAuth::log($ad, 'delete_post', '#' . $p['id'] . ' ' . Feed::excerpt($p['content']));
    return true;
});

$r->add('GET', '/admin/comments', function () {
    AdminAuth::need();
    $kw = trim(Http::str('q'));
    $page = max(0, Http::int('page'));
    $args = [];
    $where = 'deleted = 0';
    if ($kw !== '') {
        $where .= ' AND content LIKE ?';
        $args[] = '%' . addcslashes($kw, '%_\\') . '%';
    }
    $rows = q("SELECT * FROM comments WHERE $where ORDER BY id DESC LIMIT 20 OFFSET " . ($page * 20), $args)->fetchAll();
    $items = Feed::comments($rows, null);
    foreach ($items as $i => &$it) $it['post'] = (int)$rows[$i]['post_id'];
    unset($it);
    return ['items' => $items, 'total' => (int)val("SELECT COUNT(*) FROM comments WHERE $where", $args), 'page' => $page];
});

$r->add('DELETE', '/admin/comments/{id}', function ($a) {
    $ad = AdminAuth::need();
    $c = row('SELECT * FROM comments WHERE id = ? AND deleted = 0', [$a['id']]);
    if (!$c) throw new ApiError('评论不存在或已删除', 404, 'comment_gone');
    db()->beginTransaction();
    comment_remove($c, 2);
    q('UPDATE reports SET status = 1, handled_at = ? WHERE target_type = 2 AND target_id = ? AND status = 0', [now(), $c['id']]);
    db()->commit();
    Grow::revokeComment((int)$c['id']);
    AdminAuth::log($ad, 'delete_comment', '#' . $c['id'] . ' ' . Feed::excerpt($c['content']));
    return true;
});

$r->add('POST', '/admin/posts/{id}/pin', function ($a) {
    $ad = AdminAuth::need();
    $p = row('SELECT id, status FROM posts WHERE id = ? AND deleted = 0', [$a['id']]);
    if (!$p) throw new ApiError('帖子不存在或已删除', 404, 'post_gone');
    $on = Http::str('on', '1') !== '0';
    if ($on && (int)$p['status'] !== 1) throw new ApiError('先审核通过才能置顶', 400, 'not_approved');
    if ($on && (int)val('SELECT COUNT(*) FROM posts WHERE pinned_at > 0 AND deleted = 0') >= 5) throw new ApiError('最多置顶 5 条，先取消一条', 400, 'pin_full');
    q('UPDATE posts SET pinned_at = ? WHERE id = ?', [$on ? now() : 0, $p['id']]);
    AdminAuth::log($ad, $on ? 'pin' : 'unpin', '#' . $p['id']);
    return ['pinned' => $on];
});

// ---------- review ----------

$r->add('GET', '/admin/review', function () {
    AdminAuth::need();
    $type = Http::str('type') === 'comments' ? 'comments' : 'posts';
    if ($type === 'posts') {
        $rows = q('SELECT * FROM posts WHERE status = 0 AND deleted = 0 ORDER BY id ASC LIMIT 50')->fetchAll();
        $items = Feed::posts($rows, null, true);
    } else {
        $rows = q('SELECT * FROM comments WHERE status = 0 AND deleted = 0 ORDER BY id ASC LIMIT 50')->fetchAll();
        $items = Feed::comments($rows, null);
        foreach ($items as $i => &$it) {
            $it['post'] = (int)$rows[$i]['post_id'];
            $it['postExcerpt'] = Feed::excerpt((string)val('SELECT content FROM posts WHERE id = ?', [$rows[$i]['post_id']]));
        }
        unset($it);
    }
    return [
        'items' => $items,
        'counts' => [
            'posts' => (int)val('SELECT COUNT(*) FROM posts WHERE status = 0 AND deleted = 0'),
            'comments' => (int)val('SELECT COUNT(*) FROM comments WHERE status = 0 AND deleted = 0'),
            'reports' => (int)val('SELECT COUNT(*) FROM reports WHERE status = 0'),
        ],
    ];
});

// approve or reject in bulk; the reject reason goes into the author's mail
$r->add('POST', '/admin/review', function () {
    $ad = AdminAuth::need();
    $type = Http::str('type') === 'comment' ? 'comment' : 'post';
    $ok = Http::str('action') === 'ok';
    $reason = clean_text(Http::str('reason'), 60, false);
    $ids = array_slice(array_values(array_unique(array_filter(array_map('intval', Http::arr('ids'))))), 0, 100);
    if (!$ids) throw new ApiError('没有选中内容', 400, 'empty');
    $done = 0;
    foreach ($ids as $id) {
        db()->beginTransaction();
        if ($type === 'post') {
            $p = row('SELECT * FROM posts WHERE id = ? AND status = 0 AND deleted = 0 FOR UPDATE', [$id]);
            if (!$p) { db()->rollBack(); continue; }
            q('UPDATE posts SET status = ?, reject_reason = ?, reviewed_at = ?, notified = 1, created_at = IF(? = 1, ?, created_at) WHERE id = ?',
                [$ok ? 1 : 2, $ok ? '' : $reason, now(), $ok ? 1 : 0, now(), $id]);
            db()->commit();
            Feed::letter((int)$p['user_id'], 0, $ok ? 'review_ok' : 'review_reject', $id, 0, $ok ? Feed::excerpt($p['content']) : ($reason !== '' ? $reason : Feed::excerpt($p['content'])));
            if ($ok) Grow::award((int)$p['user_id'], 'post', (string)$id);
        } else {
            $c = row('SELECT * FROM comments WHERE id = ? AND status = 0 AND deleted = 0 FOR UPDATE', [$id]);
            if (!$c) { db()->rollBack(); continue; }
            if ($ok) {
                q('UPDATE comments SET status = 1 WHERE id = ?', [$id]);
                comment_counted($c, 1);
            } else {
                q('UPDATE comments SET status = 2, deleted = 2 WHERE id = ?', [$id]);
            }
            db()->commit();
            if ($ok) {
                comment_letters(row('SELECT * FROM comments WHERE id = ?', [$id]));
                Grow::award((int)$c['user_id'], 'comment', (string)$id);
            }
        }
        $done++;
    }
    AdminAuth::log($ad, $ok ? 'review_ok' : 'review_reject', $type . ' ' . implode(',', array_slice($ids, 0, 20)) . ($reason !== '' ? ' ' . $reason : ''));
    return ['done' => $done];
});

$r->add('GET', '/admin/reports', function () {
    AdminAuth::need();
    $status = Http::str('status') === 'done' ? 1 : 0;
    $rows = q('SELECT target_type, target_id, COUNT(*) AS n, GROUP_CONCAT(DISTINCT reason) AS reasons, MAX(created_at) AS last_at, GROUP_CONCAT(note SEPARATOR \'\n\') AS notes
        FROM reports WHERE status = ? GROUP BY target_type, target_id ORDER BY n DESC, last_at DESC LIMIT 50', [$status])->fetchAll();
    $out = [];
    foreach ($rows as $r0) {
        $tid = (int)$r0['target_id'];
        if ((int)$r0['target_type'] === 1) {
            $p = row('SELECT * FROM posts WHERE id = ?', [$tid]);
            $item = $p ? Feed::posts([$p], null, true)[0] : null;
        } else {
            $c = row('SELECT * FROM comments WHERE id = ?', [$tid]);
            $item = $c ? Feed::comments([$c], null)[0] : null;
            if ($item) $item['post'] = (int)$c['post_id'];
            if ($item) $item['deleted'] = (int)$c['deleted'];
        }
        $out[] = ['type' => (int)$r0['target_type'] === 1 ? 'post' : 'comment', 'id' => $tid, 'count' => (int)$r0['n'],
            'reasons' => explode(',', (string)$r0['reasons']), 'notes' => array_values(array_filter(explode("\n", (string)$r0['notes']))),
            'time' => (int)$r0['last_at'], 'item' => $item];
    }
    return $out;
});

// handle a report: remove deletes the content, dismiss rejects the report
$r->add('POST', '/admin/reports', function () {
    $ad = AdminAuth::need();
    $type = Http::str('type') === 'comment' ? 2 : 1;
    $id = Http::int('id');
    $remove = Http::str('action') === 'remove';
    db()->beginTransaction();
    if ($remove) {
        if ($type === 1) {
            $p = row('SELECT * FROM posts WHERE id = ? AND deleted = 0', [$id]);
            if ($p) {
                q('UPDATE posts SET deleted = 2 WHERE id = ?', [$id]);
                q('UPDATE users SET post_count = GREATEST(post_count, 1) - 1 WHERE id = ?', [$p['user_id']]);
            }
        } else {
            $c = row('SELECT * FROM comments WHERE id = ? AND deleted = 0', [$id]);
            if ($c) comment_remove($c, 2);
        }
    }
    q('UPDATE reports SET status = 1, handled_at = ? WHERE target_type = ? AND target_id = ? AND status = 0', [now(), $type, $id]);
    db()->commit();
    if ($remove) $type === 1 ? Grow::revokePost($id) : Grow::revokeComment($id);
    AdminAuth::log($ad, $remove ? 'report_remove' : 'report_dismiss', ($type === 1 ? 'post' : 'comment') . ' #' . $id);
    return true;
});

// ---------- feedback ----------

$r->add('GET', '/admin/feedback', function () {
    AdminAuth::need();
    $state = Http::str('state');
    $where = "kind = 'bug' AND deleted = 0 AND status = 1";
    if ($state === 'open') $where .= ' AND bug_state < 2';
    elseif ($state === 'done') $where .= ' AND bug_state = 2';
    $page = max(0, Http::int('page'));
    $rows = q("SELECT * FROM posts WHERE $where ORDER BY bug_state ASC, id DESC LIMIT 20 OFFSET " . ($page * 20))->fetchAll();
    return ['items' => Feed::posts($rows, null, true), 'total' => (int)val("SELECT COUNT(*) FROM posts WHERE $where"), 'page' => $page];
});

$r->add('POST', '/admin/feedback/{id}', function ($a) {
    $ad = AdminAuth::need();
    $p = row("SELECT * FROM posts WHERE id = ? AND kind = 'bug' AND deleted = 0", [$a['id']]);
    if (!$p) throw new ApiError('反馈不存在', 404, 'gone');
    $st = max(0, min(2, Http::int('state')));
    q('UPDATE posts SET bug_state = ? WHERE id = ?', [$st, $p['id']]);
    if ($st !== (int)$p['bug_state'] && $st > 0) {
        $note = clean_text(Http::str('note'), 60, false);
        Feed::letter((int)$p['user_id'], 0, 'bug_state', (int)$p['id'], 0, ($st === 2 ? '已修复' : '处理中') . ($note !== '' ? '：' . $note : ''));
    }
    AdminAuth::log($ad, 'bug_state', '#' . $p['id'] . ' ' . $st);
    return ['state' => $st];
});

// log attached to feedback: read from the log dir, return it unzipped
$r->add('GET', '/admin/feedback/{id}/log', function ($a) {
    AdminAuth::need();
    $p = row("SELECT meta FROM posts WHERE id = ? AND kind = 'bug'", [$a['id']]);
    $m = $p ? json_decode((string)$p['meta'], true) : null;
    $id = is_array($m) ? (string)($m['log'] ?? '') : '';
    if ($id === '' || !preg_match('#^[A-Za-z0-9_-]{1,80}/[A-Za-z0-9_.-]{1,80}$#', $id)) throw new ApiError('这条反馈没有附日志', 404, 'no_log');
    $base = SITE_DIR . '/data/' . (($m['channel'] ?? '') === 'test' ? 'testlog' : 'logs');
    $file = realpath($base . '/' . $id);
    if ($file === false || !str_starts_with($file, realpath($base) . '/')) throw new ApiError('日志文件找不到了', 404, 'log_gone');
    $raw = (string)file_get_contents($file, false, null, 0, 6 * 1024 * 1024);
    if (str_ends_with($file, '.gz')) $raw = (string)@gzdecode($raw);
    if (strlen($raw) > 3 * 1024 * 1024) $raw = substr($raw, 0, 200000) . "\n\n……中间省略……\n\n" . substr($raw, -2500000);
    return ['name' => basename($file), 'text' => mb_convert_encoding($raw, 'UTF-8', 'UTF-8')];
});

// ---------- device name table ----------

$r->add('GET', '/admin/models', function () {
    AdminAuth::need();
    $extra = q('SELECT kind, code, zh, en, created_at FROM device_names ORDER BY created_at DESC LIMIT 200')->fetchAll();
    // recent models without a name, to fill the table
    $miss = [];
    foreach (q("SELECT DISTINCT device_model FROM users WHERE device_model <> '' UNION SELECT DISTINCT device_model FROM posts WHERE device_model <> '' LIMIT 500")->fetchAll(PDO::FETCH_COLUMN) as $raw) {
        $k = Models::known((string)$raw);
        if ($k['model'] !== '' && $k['modelName'] === '') $miss['model:' . $k['model']] = ['kind' => 'model', 'code' => $k['model'], 'brand' => $k['brand']];
        if ($k['soc'] !== '' && $k['socName'] === '') $miss['soc:' . $k['soc']] = ['kind' => 'soc', 'code' => $k['soc'], 'brand' => $k['brand']];
    }
    $test = trim(Http::str('test'));
    return ['items' => $extra, 'missing' => array_values($miss), 'test' => $test !== '' ? Models::label($test) : ''];
});

$r->add('POST', '/admin/models', function () {
    $ad = AdminAuth::need();
    $kind = Http::str('kind') === 'soc' ? 'soc' : 'model';
    $code = strtoupper(trim(Http::str('code')));
    if (!preg_match('/^[A-Z0-9 _+.-]{2,40}$/', $code)) throw new ApiError('代号只能是字母、数字和 - _ + .', 400, 'bad_code');
    $zh = clean_text(Http::str('zh'), 60, false);
    if ($zh === '') throw new ApiError('中文名不能为空', 400, 'empty');
    $en = clean_text(Http::str('en'), 60, false);
    q('INSERT INTO device_names (kind, code, zh, en, created_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE zh = VALUES(zh), en = VALUES(en)', [$kind, $code, $zh, $en, now()]);
    AdminAuth::log($ad, 'model_add', "$kind $code $zh");
    return true;
});

$r->add('POST', '/admin/models/delete', function () {
    $ad = AdminAuth::need();
    q('DELETE FROM device_names WHERE kind = ? AND code = ?', [Http::str('kind') === 'soc' ? 'soc' : 'model', strtoupper(trim(Http::str('code')))]);
    AdminAuth::log($ad, 'model_del', Http::str('kind') . ' ' . Http::str('code'));
    return true;
});

// ---------- notices ----------

$r->add('GET', '/admin/notices', function () {
    AdminAuth::need();
    return array_map(fn($n) => ['id' => (int)$n['id'], 'content' => $n['content'], 'published' => (bool)$n['published'], 'time' => (int)$n['created_at'], 'updated' => (int)$n['updated_at']],
        q('SELECT * FROM notices ORDER BY id DESC LIMIT 50')->fetchAll());
});

$r->add('POST', '/admin/notices', function () {
    $ad = AdminAuth::need();
    $content = clean_text(Http::str('content'), 2000);
    if ($content === '') throw new ApiError('公告内容不能为空', 400, 'empty');
    q('INSERT INTO notices (content, published, created_at, updated_at) VALUES (?, ?, ?, ?)', [$content, Http::str('published', '1') === '0' ? 0 : 1, now(), now()]);
    AdminAuth::log($ad, 'notice_add', Feed::excerpt($content));
    return ['id' => (int)db()->lastInsertId()];
});

$r->add('POST', '/admin/notices/{id}', function ($a) {
    $ad = AdminAuth::need();
    $content = clean_text(Http::str('content'), 2000);
    if ($content === '') throw new ApiError('公告内容不能为空', 400, 'empty');
    q('UPDATE notices SET content = ?, published = ?, updated_at = ? WHERE id = ?', [$content, Http::str('published', '1') === '0' ? 0 : 1, now(), $a['id']]);
    AdminAuth::log($ad, 'notice_edit', '#' . $a['id']);
    return true;
});

$r->add('DELETE', '/admin/notices/{id}', function ($a) {
    $ad = AdminAuth::need();
    q('DELETE FROM notices WHERE id = ?', [$a['id']]);
    AdminAuth::log($ad, 'notice_delete', '#' . $a['id']);
    return true;
});

// ---------- settings ----------

$r->add('GET', '/admin/settings', function () {
    AdminAuth::need();
    $c = Mailer::conf();
    return [
        'smtp' => ['host' => $c['host'], 'port' => $c['port'], 'secure' => $c['secure'], 'user' => $c['user'], 'from' => $c['from'], 'name' => $c['name'], 'hasPass' => $c['pass'] !== ''],
        'review' => ReviewMail::conf(),
        'regIpLimit' => (bool)setting('reg_ip_limit', true),
        'regIpDays' => (int)setting('reg_ip_days', 0),
    ];
});

$r->add('POST', '/admin/settings/smtp', function () {
    $ad = AdminAuth::need();
    $old = setting('smtp', []) ?: [];
    $host = trim(Http::str('host'));
    $user = trim(Http::str('user'));
    if (!preg_match('/^[A-Za-z0-9.-]{3,80}$/', $host)) throw new ApiError('服务器地址不对', 400, 'bad_host');
    if (!filter_var($user, FILTER_VALIDATE_EMAIL)) throw new ApiError('发件邮箱不对', 400, 'bad_user');
    $from = trim(Http::str('from')) ?: $user;
    if (!filter_var($from, FILTER_VALIDATE_EMAIL)) throw new ApiError('发件地址不对', 400, 'bad_from');
    $pass = Http::str('pass');
    $new = [
        'host' => $host, 'port' => max(1, min(65535, Http::int('port', 465))),
        'secure' => in_array(Http::str('secure'), ['ssl', 'tls'], true) ? Http::str('secure') : 'ssl',
        'user' => $user, 'from' => $from, 'name' => clean_text(Http::str('name', 'WZM 社区'), 30, false) ?: 'WZM 社区',
        'pass' => $pass !== '' ? seal($pass) : ($old['pass'] ?? ''),
    ];
    set_setting('smtp', $new);
    AdminAuth::log($ad, 'smtp', $host . ' ' . $user);
    return true;
});

$r->add('POST', '/admin/settings/smtp/test', function () {
    $ad = AdminAuth::need();
    limit('smtptest', 10, 600);
    $to = trim(Http::str('to'));
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) throw new ApiError('收件邮箱不对', 400, 'bad_email');
    Mailer::send($to, 'WZM 社区邮件测试', Mailer::codeMail('000000', 'register'));
    AdminAuth::log($ad, 'smtp_test', $to);
    return true;
});

$r->add('POST', '/admin/settings/review', function () {
    $ad = AdminAuth::need();
    $to = trim(Http::str('mailTo'));
    if ($to !== '' && !filter_var($to, FILTER_VALIDATE_EMAIL)) throw new ApiError('提醒邮箱不对', 400, 'bad_email');
    $c = [
        'posts' => Http::str('posts') === '1', 'comments' => Http::str('comments') === '1',
        'mailOn' => Http::str('mailOn') === '1', 'mailTo' => $to !== '' ? $to : '3758208070@qq.com',
        'gap' => max(1, min(720, Http::int('gap', 10))),
    ];
    set_setting('review', $c);
    AdminAuth::log($ad, 'review_rule', json_encode($c));
    return $c;
});

$r->add('POST', '/admin/settings/register', function () {
    $ad = AdminAuth::need();
    set_setting('reg_ip_limit', Http::str('ipLimit') === '1');
    set_setting('reg_ip_days', max(0, min(3650, Http::int('ipDays'))));
    AdminAuth::log($ad, 'register_rule', Http::str('ipLimit') . '/' . Http::int('ipDays'));
    return true;
});

// ---------- site and panel files ----------

$r->add('GET', '/admin/site', function () {
    AdminAuth::need();
    $ver = [];
    foreach (SiteFiles::kv('version.txt') as $p) $ver[$p['k']] = $p['v'];
    return [
        'pack' => SiteFiles::kv('pack.txt'),
        'downloads' => SiteFiles::kv('download.txt'),
        'icon' => SiteFiles::icon(),
        'testers' => SiteFiles::testers(),
        'display' => $ver['显示版本'] ?? '',
        'script' => $ver['脚本版本'] ?? '',
    ];
});

$r->add('POST', '/admin/site/pack', function () {
    $ad = AdminAuth::need();
    $known = array_column(SiteFiles::kv('pack.txt'), 'k');
    $pairs = [];
    foreach (Http::arr('items') as $it) {
        $k = trim((string)($it['k'] ?? ''));
        $v = trim((string)($it['v'] ?? ''));
        if (!in_array($k, $known, true)) continue;
        if (str_contains($k, '地址') && $v !== '' && !SiteFiles::url($v)) throw new ApiError("「{$k}」不是有效的网址", 400, 'bad_url');
        if (!str_contains($k, '地址') && $v !== '' && !preg_match('/^\d+(\.\d+)?$/', $v)) throw new ApiError("「{$k}」只能填数字", 400, 'bad_number');
        $pairs[] = ['k' => $k, 'v' => str_replace(["\n", "\r"], '', $v)];
    }
    SiteFiles::saveKv('pack.txt', $pairs, [], false);
    AdminAuth::log($ad, 'site_pack');
    return SiteFiles::kv('pack.txt');
});

$r->add('POST', '/admin/site/downloads', function () {
    $ad = AdminAuth::need();
    $items = [];
    foreach (Http::arr('items') as $it) {
        $k = clean_text((string)($it['k'] ?? ''), 20, false);
        $v = trim((string)($it['v'] ?? ''));
        if ($k === '' && $v === '') continue;
        if ($k === '' || str_contains($k, '=')) throw new ApiError('按钮名称不能为空，也不能带等号', 400, 'bad_name');
        if (!SiteFiles::url($v)) throw new ApiError("「{$k}」的链接不是有效网址", 400, 'bad_url');
        $items[] = ['k' => $k, 'v' => $v];
    }
    if (count($items) > 12) throw new ApiError('最多 12 个下载按钮', 400, 'too_many');
    SiteFiles::saveDownloads($items);
    AdminAuth::log($ad, 'site_downloads', (string)count($items));
    return SiteFiles::kv('download.txt');
});

$r->add('POST', '/admin/site/display', function () {
    $ad = AdminAuth::need();
    $v = trim(Http::str('display'));
    if (!preg_match('/^[A-Za-z0-9._-]{1,16}$/', $v)) throw new ApiError('显示版本只能用字母、数字和 . _ -', 400, 'bad_version');
    SiteFiles::saveKv('version.txt', [['k' => '显示版本', 'v' => $v]], [], false);
    AdminAuth::log($ad, 'site_display', $v);
    return true;
});

$r->add('POST', '/admin/site/testers', function () {
    $ad = AdminAuth::need();
    $list = [];
    foreach (Http::arr('items') as $t) {
        $t = trim((string)$t);
        if ($t === '') continue;
        if (!preg_match('#^(\d{1,16}|https?://[^\s<>"\']{4,200})$#', $t)) throw new ApiError("「{$t}」不是 B 站 UID 或链接", 400, 'bad_tester');
        $list[] = $t;
    }
    SiteFiles::saveTesters(array_slice($list, 0, 200));
    AdminAuth::log($ad, 'site_testers', (string)count($list));
    return SiteFiles::testers();
});

$r->add('POST', '/admin/site/icon', function () {
    $ad = AdminAuth::need();
    $src = Img::fromUpload('file');
    $sq = Img::square($src['im'], 192);
    $rel = 'about/pic/ball_' . date('ymdHis') . '.jpg';
    imagejpeg($sq, SITE_DIR . '/' . $rel, 90);
    SiteFiles::setIcon($rel);
    AdminAuth::log($ad, 'site_icon', $rel);
    return ['icon' => $rel];
});

$r->add('GET', '/admin/texts', function () {
    AdminAuth::need();
    return SiteFiles::kv('texts.txt');
});

$r->add('POST', '/admin/texts', function () {
    $ad = AdminAuth::need();
    $pairs = [];
    foreach (Http::arr('items') as $it) {
        $k = trim(str_replace(["\n", "\r"], ' ', (string)($it['k'] ?? '')));
        $v = trim(str_replace(["\n", "\r"], ' ', (string)($it['v'] ?? '')));
        if ($k === '' || str_contains($k, '=') || $k[0] === '#') throw new ApiError('原文不能为空，也不能带等号', 400, 'bad_key');
        if (mb_strlen($k) > 400 || mb_strlen($v) > 400) throw new ApiError('单条文字太长了', 400, 'too_long');
        $pairs[] = ['k' => $k, 'v' => $v];
    }
    $drop = array_values(array_filter(array_map('strval', Http::arr('drop'))));
    SiteFiles::saveKv('texts.txt', $pairs, $drop, true);
    AdminAuth::log($ad, 'texts', count($pairs) . ' / -' . count($drop));
    return SiteFiles::kv('texts.txt');
});
