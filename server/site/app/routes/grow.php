<?php
declare(strict_types=1);

/** @var Router $r */

// ---------- level / points / check-in ----------

$r->add('GET', '/grow/me', fn() => Grow::card(Auth::need()));

$r->add('GET', '/grow/levels', function () {
    $c = Grow::conf();
    return ['levels' => $c['levels'], 'exp' => $c['exp'], 'points' => $c['points']];
});

$r->add('POST', '/grow/sign', function () {
    $u = Auth::need();
    limit('sign:' . $u['id'], 10, 60);
    return Grow::sign((int)$u['id']);
});

$r->add('GET', '/grow/points', function () {
    $u = Auth::need();
    $before = Http::int('before');
    $rows = q('SELECT id, delta, bal, reason, note, created_at FROM point_log WHERE user_id = ?' . ($before ? ' AND id < ?' : '') . ' ORDER BY id DESC LIMIT 30',
        $before ? [$u['id'], $before] : [$u['id']])->fetchAll();
    return ['items' => array_map(fn($x) => ['id' => (int)$x['id'], 'delta' => (int)$x['delta'], 'bal' => (int)$x['bal'], 'reason' => $x['reason'], 'note' => $x['note'], 'time' => (int)$x['created_at']], $rows),
        'next' => count($rows) === 30 ? (int)end($rows)['id'] : 0];
});

$r->add('GET', '/grow/exp', function () {
    $u = Auth::need();
    $before = Http::int('before');
    $rows = q("SELECT id, ev, exp, void, created_at FROM exp_log WHERE user_id = ? AND ev <> 'lvup'" . ($before ? ' AND id < ?' : '') . ' ORDER BY id DESC LIMIT 30',
        $before ? [$u['id'], $before] : [$u['id']])->fetchAll();
    return ['items' => array_map(fn($x) => ['id' => (int)$x['id'], 'ev' => $x['ev'], 'exp' => (int)$x['exp'], 'void' => (bool)$x['void'], 'time' => (int)$x['created_at']], $rows),
        'next' => count($rows) === 30 ? (int)end($rows)['id'] : 0];
});

// ---------- stickers ----------

// my stickers: preinstalled plus acquired, with every sticker id; clients build image URLs from ids
$r->add('GET', '/stickers/mine', function () {
    $u = Auth::need();
    $rows = q('SELECT p.*, u.created_at AS got FROM sticker_packs p LEFT JOIN user_packs u ON u.pack_id = p.id AND u.user_id = ?
        WHERE p.deleted = 0 AND (p.preinstall = 1 OR u.user_id IS NOT NULL) ORDER BY p.preinstall DESC, p.sort, u.created_at, p.id', [$u['id']])->fetchAll();
    return array_map(function ($p) {
        $o = Sticker::pack($p, true);
        $o['items'] = Sticker::items((int)$p['id']);
        return $o;
    }, $rows);
});

$r->add('GET', '/stickers/shop', function () {
    $me = Auth::user();
    $own = $me ? array_flip(Sticker::ownedIds((int)$me['id'])) : [];
    $rows = q('SELECT * FROM sticker_packs WHERE deleted = 0 AND on_sale = 1 AND cnt > 0 ORDER BY preinstall DESC, sort, id DESC')->fetchAll();
    return ['items' => array_map(fn($p) => Sticker::pack($p, isset($own[(int)$p['id']])), $rows), 'points' => $me ? (int)$me['points'] : 0];
});

$r->add('GET', '/stickers/packs/{id}', function ($a) {
    $me = Auth::user();
    $p = row('SELECT * FROM sticker_packs WHERE id = ? AND deleted = 0', [$a['id']]);
    if (!$p) throw new ApiError('贴纸包不存在', 404, 'pack_gone');
    $owned = $me && (bool)val('SELECT 1 FROM user_packs WHERE user_id = ? AND pack_id = ?', [$me['id'], $p['id']]);
    $o = Sticker::pack($p, $owned);
    $o['items'] = Sticker::items((int)$p['id']);
    return $o;
});

$r->add('POST', '/stickers/packs/{id}/get', function ($a) {
    $u = Auth::need();
    limit('pack:' . $u['id'], 20, 600);
    db()->beginTransaction();
    $p = row('SELECT * FROM sticker_packs WHERE id = ? AND deleted = 0 AND on_sale = 1 FOR UPDATE', [$a['id']]);
    if (!$p) { db()->rollBack(); throw new ApiError('贴纸包已下架', 404, 'pack_gone'); }
    if ((int)$p['preinstall'] || !q('INSERT IGNORE INTO user_packs (user_id, pack_id, created_at) VALUES (?, ?, ?)', [$u['id'], $p['id'], now()])->rowCount()) {
        db()->rollBack();
        return ['owned' => true, 'points' => (int)val('SELECT points FROM users WHERE id = ?', [$u['id']])];
    }
    $bal = (int)$p['price'] > 0 ? Grow::addPoints((int)$u['id'], -(int)$p['price'], 'sticker', $p['name']) : (int)val('SELECT points FROM users WHERE id = ?', [$u['id']]);
    q('UPDATE sticker_packs SET owners = owners + 1 WHERE id = ?', [$p['id']]);
    db()->commit();
    return ['owned' => true, 'points' => $bal];
});

// remove only hides it from the sticker panel, no refund; getting it again costs again
$r->add('POST', '/stickers/packs/{id}/remove', function ($a) {
    $u = Auth::need();
    if (q('DELETE FROM user_packs WHERE user_id = ? AND pack_id = ?', [$u['id'], $a['id']])->rowCount()) {
        q('UPDATE sticker_packs SET owners = GREATEST(owners, 1) - 1 WHERE id = ?', [$a['id']]);
    }
    return ['owned' => false];
});

// ---------- admin ----------

$r->add('GET', '/admin/grow', function () {
    AdminAuth::need();
    $dist = [];
    foreach (q('SELECT lv, COUNT(*) n FROM users GROUP BY lv')->fetchAll() as $x) $dist[(int)$x['lv']] = (int)$x['n'];
    return ['conf' => Grow::conf(), 'dist' => $dist, 'signToday' => (int)val('SELECT COUNT(*) FROM users WHERE sign_day = ?', [Grow::today()])];
});

$r->add('POST', '/admin/grow', function () {
    $ad = AdminAuth::need();
    $in = Http::body();
    $lv = array_map('intval', is_array($in['levels'] ?? null) ? $in['levels'] : []);
    if (count($lv) !== 10 || $lv[0] !== 0) throw new ApiError('等级门槛要填 10 个，第一个是 0', 400, 'bad_levels');
    for ($i = 1; $i < 10; $i++) if ($lv[$i] <= $lv[$i - 1] || $lv[$i] > 10000000) throw new ApiError('等级门槛要一级比一级高', 400, 'bad_levels');
    $c = Grow::DEF;
    $c['levels'] = $lv;
    foreach (['exp', 'points'] as $g) {
        foreach ($c[$g] as $k => $v) {
            $x = $in[$g][$k] ?? $v;
            if (is_array($v)) {
                $x = array_map(fn($n) => max(0, min(10000, (int)$n)), array_slice(array_values((array)$x), 0, 2) + [0, 0]);
                sort($x);
            } else {
                $x = max(0, min(10000, (int)$x));
            }
            $c[$g][$k] = $x;
        }
    }
    set_setting('grow', $c);
    AdminAuth::log($ad, 'grow_rule', json_encode($c));
    // thresholds changed: recompute everyone's level; no extra or reclaimed level-up points
    $cases = [];
    foreach (array_reverse($lv, true) as $i => $need) $cases[] = 'WHEN exp >= ' . (int)$need . ' THEN ' . ($i + 1);
    q('UPDATE users SET lv = CASE ' . implode(' ', $cases) . ' ELSE 1 END');
    return Grow::conf();
});

// admin sets someone's exp or points directly, a reason is required and the user gets mail
$r->add('POST', '/admin/users/{id}/grow', function ($a) {
    $ad = AdminAuth::need();
    $u = row('SELECT * FROM users WHERE id = ?', [$a['id']]);
    if (!$u) throw new ApiError('用户不存在', 404, 'user_gone');
    $reason = clean_text(Http::str('reason'), 60, false);
    if ($reason === '') throw new ApiError('请填写原因', 400, 'empty_reason');
    $exp = Http::int('exp', (int)$u['exp']);
    $pts = Http::int('points', (int)$u['points']);
    if ($exp < 0 || $exp > 10000000 || $pts < 0 || $pts > 10000000) throw new ApiError('数值超出范围', 400, 'bad_value');
    $de = $exp - (int)$u['exp'];
    $dp = $pts - (int)$u['points'];
    if (!$de && !$dp) return admin_user_row($u);
    if ($de) {
        q("INSERT INTO exp_log (user_id, ev, ref, exp, day, created_at) VALUES (?, 'admin', ?, ?, ?, ?)", [$u['id'], bin2hex(random_bytes(8)), $de, Grow::today(), now()]);
        Grow::addExp((int)$u['id'], $de);
    }
    // an exp change may trigger level-up points; recompute from the new balance so it ends at what the admin entered
    $dp = $pts - (int)val('SELECT points FROM users WHERE id = ?', [$u['id']]);
    if ($dp) Grow::addPoints((int)$u['id'], $dp, 'admin', $reason);
    $parts = [];
    if ($de) $parts[] = '经验调整为 ' . $exp;
    if ($pts !== (int)$u['points']) $parts[] = '积分调整为 ' . $pts;
    Feed::letter((int)$u['id'], 0, 'grow', 0, 0, implode('，', $parts) . '。原因：' . $reason);
    AdminAuth::log($ad, 'grow_user', '#' . $u['id'] . ' ' . implode(' ', $parts) . ' ' . $reason);
    return admin_user_row(row('SELECT * FROM users WHERE id = ?', [$u['id']]));
});

$r->add('GET', '/admin/stickers', function () {
    AdminAuth::need();
    $rows = q('SELECT * FROM sticker_packs WHERE deleted = 0 ORDER BY preinstall DESC, sort, id DESC')->fetchAll();
    return array_map(function ($p) {
        $o = Sticker::pack($p);
        $o['onSale'] = (bool)$p['on_sale'];
        $o['sort'] = (int)$p['sort'];
        $o['owners'] = (int)$p['owners'];
        $o['owned'] = false;
        return $o;
    }, $rows);
});

$r->add('GET', '/admin/stickers/{id}', function ($a) {
    AdminAuth::need();
    $p = row('SELECT * FROM sticker_packs WHERE id = ? AND deleted = 0', [$a['id']]);
    if (!$p) throw new ApiError('贴纸包不存在', 404, 'pack_gone');
    $o = Sticker::pack($p);
    $o['onSale'] = (bool)$p['on_sale'];
    $o['sort'] = (int)$p['sort'];
    $o['items'] = Sticker::items((int)$p['id']);
    return $o;
});

function pack_fields(): array
{
    $name = clean_text(Http::str('name'), 20, false);
    if ($name === '') throw new ApiError('名称不能为空', 400, 'empty');
    return [$name, clean_text(Http::str('nameEn'), 30, false), max(0, min(100000, Http::int('price'))), Http::str('preinstall') === '1' ? 1 : 0];
}

// publish: form with a zip; an id appends images to an existing pack
$r->add('POST', '/admin/stickers', function () {
    $ad = AdminAuth::need();
    limit('stk_up', 30, 600);
    if (!Img::diskOk()) throw new ApiError('服务器空间不足', 507, 'disk_full');
    $f = $_FILES['file'] ?? null;
    if (!$f || ($f['error'] ?? 1) !== UPLOAD_ERR_OK) throw new ApiError('没有收到压缩包', 400, 'upload');
    @set_time_limit(240);
    @ini_set('memory_limit', '384M');
    $id = Http::int('id');
    if ($id) {
        if (!val('SELECT 1 FROM sticker_packs WHERE id = ? AND deleted = 0', [$id])) throw new ApiError('贴纸包不存在', 404, 'pack_gone');
    } else {
        [$name, $en, $price, $pre] = pack_fields();
        q('INSERT INTO sticker_packs (name, name_en, price, preinstall, on_sale, sort, created_at) VALUES (?, ?, ?, ?, 1, 0, ?)', [$name, $en, $price, $pre, now()]);
        $id = (int)db()->lastInsertId();
    }
    try {
        $n = Sticker::import($f['tmp_name'], $id);
    } catch (Throwable $e) {
        if (!Http::int('id')) { Sticker::purge($id); q('DELETE FROM sticker_packs WHERE id = ?', [$id]); }
        throw $e;
    }
    AdminAuth::log($ad, 'sticker_up', '#' . $id . ' +' . $n);
    return ['id' => $id, 'added' => $n];
});

$r->add('POST', '/admin/stickers/{id}', function ($a) {
    $ad = AdminAuth::need();
    if (!val('SELECT 1 FROM sticker_packs WHERE id = ? AND deleted = 0', [$a['id']])) throw new ApiError('贴纸包不存在', 404, 'pack_gone');
    [$name, $en, $price, $pre] = pack_fields();
    $cover = Http::int('cover');
    if ($cover && !val('SELECT 1 FROM stickers WHERE id = ? AND pack_id = ?', [$cover, $a['id']])) $cover = 0;
    q('UPDATE sticker_packs SET name = ?, name_en = ?, price = ?, preinstall = ?, on_sale = ?, sort = ?' . ($cover ? ', cover = ' . $cover : '') . ' WHERE id = ?',
        [$name, $en, $price, $pre, Http::str('onSale', '1') === '0' ? 0 : 1, max(-999, min(999, Http::int('sort'))), $a['id']]);
    AdminAuth::log($ad, 'sticker_edit', '#' . $a['id'] . ' ' . $name . ' ' . $price);
    return true;
});

$r->add('POST', '/admin/stickers/{id}/remove-item', function ($a) {
    $ad = AdminAuth::need();
    $sid = Http::int('sticker');
    if (!val('SELECT 1 FROM stickers WHERE id = ? AND pack_id = ?', [$sid, $a['id']])) throw new ApiError('贴纸不存在', 404, 'gone');
    q('DELETE FROM stickers WHERE id = ?', [$sid]);
    @unlink(SITE_DIR . "/uploads/sticker/$sid.webp");
    @unlink(SITE_DIR . "/uploads/sticker/{$sid}_s.webp");
    Sticker::recount((int)$a['id']);
    AdminAuth::log($ad, 'sticker_item_del', '#' . $a['id'] . ' s' . $sid);
    return true;
});

// delete a pack: stickers in old posts show as removed
$r->add('DELETE', '/admin/stickers/{id}', function ($a) {
    $ad = AdminAuth::need();
    $p = row('SELECT name FROM sticker_packs WHERE id = ? AND deleted = 0', [$a['id']]);
    if (!$p) throw new ApiError('贴纸包不存在', 404, 'pack_gone');
    Sticker::purge((int)$a['id']);
    q('UPDATE sticker_packs SET deleted = 1, cnt = 0, cover = 0 WHERE id = ?', [$a['id']]);
    q('DELETE FROM user_packs WHERE pack_id = ?', [$a['id']]);
    AdminAuth::log($ad, 'sticker_del', '#' . $a['id'] . ' ' . $p['name']);
    return true;
});
