<?php
declare(strict_types=1);

// The txt files the game and the site read directly: admin edits write back in place, format and comments kept
final class SiteFiles
{
    const KV = ['pack' => 'pack.txt', 'download' => 'download.txt', 'texts' => 'texts.txt', 'version' => 'version.txt'];

    static function path(string $name): string
    {
        return SITE_DIR . '/' . $name;
    }

    static function read(string $name): string
    {
        $p = self::path($name);
        return is_file($p) ? (string)file_get_contents($p) : '';
    }

    static function write(string $name, string $content): void
    {
        $p = self::path($name);
        $bak = APP_DIR . '/storage/backup';
        if (!is_dir($bak)) mkdir($bak, 0750, true);
        if (is_file($p)) copy($p, $bak . '/' . $name . '.' . date('Ymd_His'));
        foreach (glob($bak . '/' . $name . '.*') ?: [] as $i => $old) {
            if (count(glob($bak . '/' . $name . '.*')) - $i <= 20) break;
            @unlink($old);
        }
        $tmp = $p . '.tmp' . getmypid();
        file_put_contents($tmp, $content, LOCK_EX);
        rename($tmp, $p);
    }

    // active key=value lines only
    static function kv(string $name): array
    {
        $out = [];
        foreach (preg_split('/\r?\n/', self::read($name)) as $line) {
            $t = ltrim($line);
            if ($t === '' || $t[0] === '#') continue;
            $i = strpos($line, '=');
            if ($i === false) continue;
            $out[] = ['k' => trim(substr($line, 0, $i)), 'v' => trim(substr($line, $i + 1))];
        }
        return $out;
    }

    // replace by key; unknown keys append at the end, keys in $drop lose their whole line
    static function saveKv(string $name, array $pairs, array $drop = [], bool $appendNew = true): void
    {
        $map = [];
        foreach ($pairs as $p) $map[$p['k']] = $p['v'];
        $seen = [];
        $lines = preg_split('/\r?\n/', self::read($name));
        $out = [];
        foreach ($lines as $line) {
            $t = ltrim($line);
            $i = strpos($line, '=');
            if ($t !== '' && $t[0] !== '#' && $i !== false) {
                $k = trim(substr($line, 0, $i));
                if (in_array($k, $drop, true)) continue;
                if (array_key_exists($k, $map)) {
                    $line = $k . '=' . $map[$k];
                    $seen[$k] = true;
                }
            }
            $out[] = $line;
        }
        while ($out && end($out) === '') array_pop($out);
        if ($appendNew) foreach ($map as $k => $v) if (!isset($seen[$k])) $out[] = $k . '=' . $v;
        self::write($name, implode("\n", $out) . "\n");
    }

    // download buttons keep their order, so the section is rewritten whole, header comments stay
    static function saveDownloads(array $items): void
    {
        $head = [];
        foreach (preg_split('/\r?\n/', self::read('download.txt')) as $line) {
            if (ltrim($line) !== '' && ltrim($line)[0] === '#') $head[] = $line; else break;
        }
        $body = array_map(fn($x) => $x['k'] . '=' . $x['v'], $items);
        self::write('download.txt', implode("\n", array_merge($head ?: ['# 官网下载按钮'], $body)) . "\n");
    }

    static function icon(): string
    {
        foreach (preg_split('/\r?\n/', self::read('icon.txt')) as $line) {
            $t = trim($line);
            if ($t !== '' && $t[0] !== '#') return $t;
        }
        return '';
    }

    static function setIcon(string $path): void
    {
        $head = [];
        foreach (preg_split('/\r?\n/', self::read('icon.txt')) as $line) if (ltrim($line) !== '' && ltrim($line)[0] === '#') $head[] = $line;
        self::write('icon.txt', implode("\n", array_merge($head, [$path])) . "\n");
    }

    static function testers(): array
    {
        $out = [];
        foreach (preg_split('/\r?\n/', self::read('testers.txt')) as $line) {
            $t = trim($line);
            if ($t !== '' && $t[0] !== '#') $out[] = $t;
        }
        return $out;
    }

    static function saveTesters(array $list): void
    {
        $head = [];
        foreach (preg_split('/\r?\n/', self::read('testers.txt')) as $line) if (ltrim($line) !== '' && ltrim($line)[0] === '#') $head[] = $line;
        self::write('testers.txt', implode("\n", array_merge($head, $list)) . "\n");
    }

    static function url(string $s): bool
    {
        return (bool)preg_match('#^https?://[^\s<>"\']+$#i', $s) && strlen($s) <= 500;
    }
}
