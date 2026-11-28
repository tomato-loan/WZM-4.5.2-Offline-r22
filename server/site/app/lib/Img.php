<?php
declare(strict_types=1);

// every upload is re-encoded to WebP here: size capped, EXIF stripped, rotated upright
final class Img
{
    const MAX_BYTES = 12 * 1024 * 1024;
    const MAX_PIXELS = 36000000;

    static function fromUpload(string $field): array
    {
        $f = $_FILES[$field] ?? null;
        if (!$f || !is_array($f) || ($f['error'] ?? 1) !== UPLOAD_ERR_OK) {
            $err = is_array($f) ? (int)$f['error'] : -1;
            throw new ApiError($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE ? '图片太大了' : '没有收到图片', 400, 'upload');
        }
        if ($f['size'] > self::MAX_BYTES) throw new ApiError('图片不能超过 12 MB', 400, 'too_big');
        $raw = file_get_contents($f['tmp_name']);
        if ($raw === false || $raw === '') throw new ApiError('图片读取失败', 400, 'upload');
        $info = @getimagesizefromstring($raw);
        if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP, IMAGETYPE_GIF], true)) {
            throw new ApiError('只支持 JPG、PNG、WebP、GIF 图片', 400, 'bad_type');
        }
        if ($info[0] * $info[1] > self::MAX_PIXELS || $info[0] < 8 || $info[1] < 8) throw new ApiError('图片尺寸不支持', 400, 'bad_size');
        $im = @imagecreatefromstring($raw);
        if (!$im) throw new ApiError('图片已损坏', 400, 'bad_image');
        if ($info[2] === IMAGETYPE_JPEG) $im = self::orient($im, self::jpegOrientation($raw));
        if (!imageistruecolor($im)) imagepalettetotruecolor($im);
        return ['im' => $im, 'type' => $info[2]];
    }

    static function fit($im, int $max)
    {
        $w = imagesx($im); $h = imagesy($im);
        $s = min(1, $max / max($w, $h));
        if ($s >= 1) return self::flatten($im, $w, $h);
        $nw = max(1, (int)round($w * $s)); $nh = max(1, (int)round($h * $s));
        $out = self::canvas($nw, $nh);
        imagecopyresampled($out, $im, 0, 0, 0, 0, $nw, $nh, $w, $h);
        return $out;
    }

    static function square($im, int $size)
    {
        $w = imagesx($im); $h = imagesy($im);
        $side = min($w, $h);
        $out = self::canvas($size, $size);
        imagecopyresampled($out, $im, 0, 0, (int)(($w - $side) / 2), (int)(($h - $side) / 2), $size, $size, $side, $side);
        return $out;
    }

    static function save($im, string $rel, int $quality): int
    {
        $abs = SITE_DIR . '/' . $rel;
        $dir = dirname($abs);
        if (!is_dir($dir)) mkdir($dir, 0755, true);
        $tmp = $abs . '.tmp';
        if (!imagewebp($im, $tmp, $quality)) throw new ApiError('图片保存失败', 500, 'save');
        rename($tmp, $abs);
        return (int)filesize($abs);
    }

    static function name(string $kind): string
    {
        return 'uploads/' . $kind . '/' . date('Ym') . '/' . bin2hex(random_bytes(10));
    }

    static function diskOk(): bool
    {
        $free = @disk_free_space(SITE_DIR);
        return $free === false || $free > 1.5 * 1024 * 1024 * 1024;
    }

    private static function canvas(int $w, int $h)
    {
        $c = imagecreatetruecolor($w, $h);
        imagefill($c, 0, 0, imagecolorallocate($c, 24, 27, 31));
        imagealphablending($c, true);
        return $c;
    }

    // fill transparency with the card color, lossy WebP greys transparent edges
    private static function flatten($im, int $w, int $h)
    {
        $out = self::canvas($w, $h);
        imagecopy($out, $im, 0, 0, 0, 0, $w, $h);
        return $out;
    }

    private static function orient($im, int $o)
    {
        switch ($o) {
            case 2: imageflip($im, IMG_FLIP_HORIZONTAL); return $im;
            case 3: return imagerotate($im, 180, 0);
            case 4: imageflip($im, IMG_FLIP_VERTICAL); return $im;
            case 5: $im = imagerotate($im, -90, 0); imageflip($im, IMG_FLIP_HORIZONTAL); return $im;
            case 6: return imagerotate($im, -90, 0);
            case 7: $im = imagerotate($im, 90, 0); imageflip($im, IMG_FLIP_HORIZONTAL); return $im;
            case 8: return imagerotate($im, 90, 0);
            default: return $im;
        }
    }

    private static function jpegOrientation(string $d): int
    {
        $len = strlen($d);
        $p = 2;
        while ($p + 4 < $len && $d[$p] === "\xFF") {
            $marker = ord($d[$p + 1]);
            $size = unpack('n', substr($d, $p + 2, 2))[1];
            if ($marker === 0xE1 && substr($d, $p + 4, 6) === "Exif\0\0") {
                $t = $p + 10;
                $le = substr($d, $t, 2) === 'II';
                $u16 = fn($o) => unpack($le ? 'v' : 'n', substr($d, $o, 2))[1];
                $u32 = fn($o) => unpack($le ? 'V' : 'N', substr($d, $o, 4))[1];
                $ifd = $t + $u32($t + 4);
                if ($ifd + 2 > $len) return 1;
                $n = $u16($ifd);
                for ($i = 0; $i < $n && $ifd + 2 + $i * 12 + 10 <= $len; $i++) {
                    $e = $ifd + 2 + $i * 12;
                    if ($u16($e) === 0x0112) return (int)$u16($e + 8);
                }
                return 1;
            }
            if ($marker === 0xDA) break;
            $p += 2 + $size;
        }
        return 1;
    }
}
