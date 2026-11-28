<?php
declare(strict_types=1);

// Sticker packs: admin uploads a zip, each image is re-encoded to WebP with alpha. Text stores [s:id]
final class Sticker
{
    const BIG = 320;
    const THUMB = 96;
    const MAX_ZIP = 30 * 1024 * 1024;
    const MAX_FILE = 8 * 1024 * 1024;
    const MAX_TOTAL = 80 * 1024 * 1024;
    const MAX_COUNT = 120;
    const MAX_IN_TEXT = 20;
    const RE = '/\[s:(\d{1,9})\]/';

    static function url(int $id, bool $thumb = false): string
    {
        return '/uploads/sticker/' . $id . ($thumb ? '_s' : '') . '.webp';
    }

    static function pack(array $p, bool $owned = false): array
    {
        return [
            'id' => (int)$p['id'], 'name' => $p['name'], 'nameEn' => $p['name_en'], 'price' => (int)$p['price'],
            'preinstall' => (bool)$p['preinstall'], 'count' => (int)$p['cnt'], 'cover' => (int)$p['cover'] ? self::url((int)$p['cover'], true) : '',
            'owned' => $owned || (bool)$p['preinstall'],
        ];
    }

    static function items(int $packId): array
    {
        return array_map(fn($s) => ['id' => (int)$s['id'], 'name' => $s['name']],
            q('SELECT id, name FROM stickers WHERE pack_id = ? ORDER BY sort, id', [$packId])->fetchAll());
    }

    static function ownedIds(int $uid): array
    {
        return array_map('intval', q('SELECT p.id FROM sticker_packs p LEFT JOIN user_packs u ON u.pack_id = p.id AND u.user_id = ? WHERE p.deleted = 0 AND (p.preinstall = 1 OR u.user_id IS NOT NULL)', [$uid])->fetchAll(PDO::FETCH_COLUMN));
    }

    // on post/comment: only stickers from packs you own, capped count
    static function check(int $uid, string $text): void
    {
        if (!preg_match_all(self::RE, $text, $m)) return;
        $ids = array_values(array_unique(array_map('intval', $m[1])));
        if (count($m[1]) > self::MAX_IN_TEXT) throw new ApiError('一次最多用 ' . self::MAX_IN_TEXT . ' 个贴纸', 400, 'too_many_stickers');
        $in = implode(',', array_fill(0, count($ids), '?'));
        $packs = q("SELECT DISTINCT pack_id FROM stickers WHERE id IN ($in)", $ids)->fetchAll(PDO::FETCH_COLUMN);
        $found = (int)val("SELECT COUNT(*) FROM stickers WHERE id IN ($in)", $ids);
        if ($found !== count($ids)) throw new ApiError('有贴纸已下架', 400, 'sticker_gone');
        $own = array_flip(self::ownedIds($uid));
        foreach ($packs as $p) if (!isset($own[(int)$p])) throw new ApiError('还没有获取这个贴纸包', 400, 'sticker_locked');
    }

    // read the zip in memory, natural sort by file name, check every image
    static function import(string $zipPath, int $packId): int
    {
        if (filesize($zipPath) > self::MAX_ZIP) throw new ApiError('压缩包不能超过 30 MB', 400, 'too_big');
        $z = new ZipArchive();
        if ($z->open($zipPath) !== true) throw new ApiError('压缩包打不开', 400, 'bad_zip');
        $list = [];
        $total = 0;
        for ($i = 0; $i < $z->numFiles; $i++) {
            $st = $z->statIndex($i);
            $name = (string)$st['name'];
            if (str_ends_with($name, '/') || str_contains($name, '__MACOSX') || basename($name)[0] === '.') continue;
            if (!preg_match('/\.(jpe?g|png)$/i', $name)) continue;
            if ($st['size'] > self::MAX_FILE) throw new ApiError(basename($name) . ' 太大了', 400, 'file_big');
            $total += $st['size'];
            if ($total > self::MAX_TOTAL) throw new ApiError('解压后太大了', 400, 'zip_big');
            $list[] = [$i, $name];
        }
        if (!$list) { $z->close(); throw new ApiError('压缩包里没有 jpg 或 png', 400, 'empty_zip'); }
        if (count($list) > self::MAX_COUNT) { $z->close(); throw new ApiError('一个包最多 ' . self::MAX_COUNT . ' 张', 400, 'too_many'); }
        usort($list, fn($a, $b) => strnatcasecmp($a[1], $b[1]));
        $dir = SITE_DIR . '/uploads/sticker';
        if (!is_dir($dir)) mkdir($dir, 0755, true);
        $sort = (int)val('SELECT COALESCE(MAX(sort), 0) FROM stickers WHERE pack_id = ?', [$packId]);
        $n = 0;
        foreach ($list as [$idx, $name]) {
            $raw = $z->getFromIndex($idx);
            if ($raw === false) continue;
            $info = @getimagesizefromstring($raw);
            if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG], true) || $info[0] * $info[1] > 16000000 || $info[0] < 8 || $info[1] < 8) continue;
            $im = @imagecreatefromstring($raw);
            unset($raw);
            if (!$im) continue;
            if (!imageistruecolor($im)) imagepalettetotruecolor($im);
            $label = mb_substr(preg_replace('/[^\p{L}\p{N}_ -]/u', '', pathinfo($name, PATHINFO_FILENAME)) ?? '', 0, 40);
            q('INSERT INTO stickers (pack_id, name, sort) VALUES (?, ?, ?)', [$packId, $label, ++$sort]);
            $id = (int)db()->lastInsertId();
            self::save(self::fit($im, self::BIG), "$dir/$id.webp", 82);
            self::save(self::fit($im, self::THUMB), "$dir/{$id}_s.webp", 78);
            imagedestroy($im);
            $n++;
        }
        $z->close();
        if (!$n) throw new ApiError('压缩包里的图片都读不出来', 400, 'bad_images');
        self::recount($packId);
        return $n;
    }

    static function recount(int $packId): void
    {
        $first = (int)val('SELECT id FROM stickers WHERE pack_id = ? ORDER BY sort, id LIMIT 1', [$packId]);
        q('UPDATE sticker_packs SET cnt = (SELECT COUNT(*) FROM stickers WHERE pack_id = ?), cover = IF(cover = 0 OR cover NOT IN (SELECT id FROM stickers WHERE pack_id = ?), ?, cover) WHERE id = ?',
            [$packId, $packId, $first, $packId]);
    }

    static function purge(int $packId): void
    {
        $dir = SITE_DIR . '/uploads/sticker';
        foreach (q('SELECT id FROM stickers WHERE pack_id = ?', [$packId])->fetchAll(PDO::FETCH_COLUMN) as $id) {
            @unlink("$dir/$id.webp");
            @unlink("$dir/{$id}_s.webp");
        }
        q('DELETE FROM stickers WHERE pack_id = ?', [$packId]);
    }

    private static function fit($im, int $max)
    {
        $w = imagesx($im); $h = imagesy($im);
        $s = min(1, $max / max($w, $h));
        $nw = max(1, (int)round($w * $s)); $nh = max(1, (int)round($h * $s));
        $out = imagecreatetruecolor($nw, $nh);
        imagealphablending($out, false);
        imagesavealpha($out, true);
        imagefill($out, 0, 0, imagecolorallocatealpha($out, 0, 0, 0, 127));
        imagecopyresampled($out, $im, 0, 0, 0, 0, $nw, $nh, $w, $h);
        return $out;
    }

    private static function save($im, string $abs, int $q): void
    {
        $tmp = $abs . '.tmp';
        if (!imagewebp($im, $tmp, $q)) throw new ApiError('图片保存失败', 500, 'save');
        rename($tmp, $abs);
        imagedestroy($im);
    }
}
