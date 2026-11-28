<?php
declare(strict_types=1);

// Free Google Translate, stored by source hash + target language, each text is requested once
final class Translate
{
    const MAX_ITEMS = 40;
    const MAX_LEN = 2000;

    static function target(string $to, string $text): string
    {
        if ($to === 'en' || $to === 'zh-CN') return $to;
        return self::cjk($text) ? 'en' : 'zh-CN';
    }

    static function run(string $text, string $to = ''): array
    {
        $text = trim($text);
        $target = self::target($to, $text);
        return ['text' => self::many([$text], $target)[0], 'target' => $target];
    }

    static function many(array $texts, string $target): array
    {
        $out = [];
        $need = [];
        foreach (array_values($texts) as $i => $t) {
            $t = mb_substr(trim((string)$t), 0, self::MAX_LEN);
            $out[$i] = $t;
            if ($t === '' || !self::foreign($t, $target)) continue;
            $hit = val('SELECT text FROM translations WHERE h = ? AND target = ?', [sha1($t), $target]);
            if ($hit !== null) $out[$i] = $hit;
            else $need[$i] = $t;
        }
        if (!$need) return $out;
        limit('tr:' . client_ip(), 120, 600, '翻译太频繁，稍后再试');
        $got = self::google(array_values($need), $target);
        $k = 0;
        foreach ($need as $i => $t) {
            $v = $got[$k++] ?? '';
            if ($v === '') continue;
            $out[$i] = $v;
            q('INSERT IGNORE INTO translations (h, target, text, created_at) VALUES (?, ?, ?, ?)', [sha1($t), $target, $v, now()]);
        }
        return $out;
    }

    // already in the target language, skip
    private static function foreign(string $t, string $target): bool
    {
        $han = self::cjk($t);
        return $target === 'en' ? $han : (!$han && preg_match('/\p{L}{2}/u', $t));
    }

    private static function cjk(string $t): bool
    {
        return (bool)preg_match('/[\p{Han}\p{Hiragana}\p{Katakana}\p{Hangul}]/u', $t);
    }

    private static function google(array $texts, string $target): array
    {
        $body = implode('&', array_map(fn($t) => 'q=' . rawurlencode($t), $texts));
        $r = self::fetch('https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=' . rawurlencode($target), $body);
        if (is_array($r) && count($r) === count($texts)) {
            return array_map(function ($x) {
                if (is_array($x) && isset($x[0]) && is_string($x[0])) return $x[0];
                return is_string($x) ? $x : '';
            }, $r);
        }
        throw new ApiError('翻译服务暂时不可用', 502, 'translate_failed');
    }

    private static function fetch(string $url, string $body)
    {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded'],
            CURLOPT_USERAGENT => 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36',
        ]);
        $raw = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($code !== 200 || !is_string($raw)) {
            app_log('translate', 'http ' . $code);
            return null;
        }
        return json_decode($raw, true);
    }
}
