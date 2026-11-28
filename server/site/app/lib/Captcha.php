<?php
declare(strict_types=1);

// Slider captcha: the server draws the image and keeps the answer, the client only gets the image and the gap's y
final class Captcha
{
    const W = 300;
    const H = 160;
    const P = 48;

    static function create(): array
    {
        $r = redis();
        if (!$r) throw new ApiError('验证服务暂不可用', 503, 'captcha_down');
        limit('cap:' . client_ip(), 40, 600);
        $x = random_int(90, self::W - self::P - 12);
        $y = random_int(12, self::H - self::P - 12);
        $bg = self::background();
        $mask = self::mask();

        $piece = imagecreatetruecolor(self::P, self::P);
        imagesavealpha($piece, true);
        imagealphablending($piece, false);
        $clear = imagecolorallocatealpha($piece, 0, 0, 0, 127);
        imagefill($piece, 0, 0, $clear);
        for ($i = 0; $i < self::P; $i++) {
            for ($j = 0; $j < self::P; $j++) {
                $m = $mask[$j][$i];
                if ($m === 0) continue;
                $c = imagecolorat($bg, $x + $i, $y + $j);
                $cr = ($c >> 16) & 255; $cg = ($c >> 8) & 255; $cb = $c & 255;
                if ($m === 2) { $cr = min(255, $cr + 90); $cg = min(255, $cg + 90); $cb = min(255, $cb + 90); }
                imagesetpixel($piece, $i, $j, imagecolorallocatealpha($piece, $cr, $cg, $cb, 0));
            }
        }
        for ($i = 0; $i < self::P; $i++) {
            for ($j = 0; $j < self::P; $j++) {
                if ($mask[$j][$i] === 0) continue;
                $c = imagecolorat($bg, $x + $i, $y + $j);
                $f = $mask[$j][$i] === 2 ? 0.9 : 0.42;
                $cr = (int)((($c >> 16) & 255) * $f); $cg = (int)((($c >> 8) & 255) * $f); $cb = (int)(($c & 255) * $f);
                imagesetpixel($bg, $x + $i, $y + $j, imagecolorallocate($bg, $cr, $cg, $cb));
            }
        }
        $id = bin2hex(random_bytes(12));
        $r->setex('cap:' . $id, 180, json_encode(['x' => $x, 'ip' => client_ip(), 'n' => 0]));
        return [
            'id' => $id,
            'w' => self::W, 'h' => self::H, 'size' => self::P, 'y' => $y,
            'bg' => self::uri($bg, 'jpeg'),
            'piece' => self::uri($piece, 'png'),
        ];
    }

    // check position and drag trail, a pass returns a one-time ticket valid for 5 min
    static function verify(string $id, float $x, array $track): string
    {
        $r = redis();
        if (!$r || !preg_match('/^[0-9a-f]{24}$/', $id)) throw new ApiError('验证已失效，请重试', 400, 'captcha_expired');
        $raw = $r->get('cap:' . $id);
        if (!$raw) throw new ApiError('验证已失效，请重试', 400, 'captcha_expired');
        $d = json_decode($raw, true);
        $r->del('cap:' . $id);
        if ($d['ip'] !== client_ip()) throw new ApiError('验证失败', 400, 'captcha_failed');
        if (abs($x - $d['x']) > 5 || !self::human($track)) throw new ApiError('没对上，再试一次', 400, 'captcha_failed');
        $ticket = bin2hex(random_bytes(16));
        $r->setex('capt:' . $ticket, 300, client_ip());
        return $ticket;
    }

    static function consume(string $ticket): void
    {
        $r = redis();
        if (!$r || !preg_match('/^[0-9a-f]{32}$/', $ticket)) throw new ApiError('请先完成拼图验证', 400, 'captcha_required');
        $ip = $r->get('capt:' . $ticket);
        $r->del('capt:' . $ticket);
        if ($ip !== client_ip()) throw new ApiError('请先完成拼图验证', 400, 'captcha_required');
    }

    private static function human(array $track): bool
    {
        $pts = [];
        foreach (array_slice($track, 0, 400) as $p) {
            if (is_array($p) && count($p) >= 2 && is_numeric($p[0]) && is_numeric($p[1])) $pts[] = [(float)$p[0], (float)$p[1]];
        }
        if (count($pts) < 6) return false;
        $dur = end($pts)[0] - $pts[0][0];
        if ($dur < 250 || $dur > 20000) return false;
        $v = [];
        for ($i = 1; $i < count($pts); $i++) {
            $dt = $pts[$i][0] - $pts[$i - 1][0];
            if ($dt <= 0) continue;
            $v[] = ($pts[$i][1] - $pts[$i - 1][1]) / $dt;
        }
        if (count($v) < 4) return false;
        $mean = array_sum($v) / count($v);
        $var = 0.0;
        foreach ($v as $s) $var += ($s - $mean) ** 2;
        return sqrt($var / count($v)) > 0.005;
    }

    private static function background()
    {
        $im = imagecreatetruecolor(self::W, self::H);
        $hue = random_int(0, 359);
        for ($yy = 0; $yy < self::H; $yy++) {
            [$r, $g, $b] = self::hsl(fmod($hue + $yy * 0.25, 360), 0.32, 0.22 + 0.12 * $yy / self::H);
            imageline($im, 0, $yy, self::W, $yy, imagecolorallocate($im, $r, $g, $b));
        }
        imagealphablending($im, true);
        for ($i = 0; $i < 26; $i++) {
            [$r, $g, $b] = self::hsl(random_int(0, 359), 0.45, random_int(30, 70) / 100);
            $c = imagecolorallocatealpha($im, $r, $g, $b, random_int(70, 105));
            $s = random_int(14, 70);
            if ($i % 3 === 0) imagefilledrectangle($im, random_int(-20, self::W), random_int(-20, self::H), random_int(0, self::W + 20), random_int(0, self::H + 20), $c);
            else imagefilledellipse($im, random_int(0, self::W), random_int(0, self::H), $s, $s, $c);
        }
        for ($i = 0; $i < 900; $i++) {
            $c = imagecolorallocatealpha($im, 255, 255, 255, random_int(100, 120));
            imagesetpixel($im, random_int(0, self::W - 1), random_int(0, self::H - 1), $c);
        }
        return $im;
    }

    // 0 outside, 1 inside, 2 outline
    private static function mask(): array
    {
        $n = self::P;
        $m = array_fill(0, $n, array_fill(0, $n, 0));
        $inside = function (int $i, int $j) use ($n): bool {
            $pad = 8; $r = 7;
            $inBox = $i >= $pad && $i < $n - $pad && $j >= $pad && $j < $n - $pad;
            $knobTop = (($i - $n / 2) ** 2 + ($j - $pad) ** 2) <= $r * $r;
            $knobRight = (($i - ($n - $pad)) ** 2 + ($j - $n / 2) ** 2) <= $r * $r;
            return $inBox || $knobTop || $knobRight;
        };
        for ($j = 0; $j < $n; $j++) {
            for ($i = 0; $i < $n; $i++) {
                if (!$inside($i, $j)) continue;
                $edge = !$inside($i - 1, $j) || !$inside($i + 1, $j) || !$inside($i, $j - 1) || !$inside($i, $j + 1);
                $m[$j][$i] = $edge ? 2 : 1;
            }
        }
        return $m;
    }

    private static function hsl(float $h, float $s, float $l): array
    {
        $c = (1 - abs(2 * $l - 1)) * $s;
        $x = $c * (1 - abs(fmod($h / 60, 2) - 1));
        $m = $l - $c / 2;
        $seg = (int)floor($h / 60) % 6;
        $rgb = [[$c, $x, 0], [$x, $c, 0], [0, $c, $x], [0, $x, $c], [$x, 0, $c], [$c, 0, $x]][$seg];
        return array_map(fn($v) => (int)round(($v + $m) * 255), $rgb);
    }

    private static function uri($im, string $type): string
    {
        ob_start();
        if ($type === 'png') imagepng($im, null, 6);
        else imagejpeg($im, null, 78);
        imagedestroy($im);
        return 'data:image/' . $type . ';base64,' . base64_encode((string)ob_get_clean());
    }
}
