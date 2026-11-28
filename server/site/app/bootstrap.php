<?php
declare(strict_types=1);

define('APP_DIR', __DIR__);
define('SITE_DIR', dirname(__DIR__));
date_default_timezone_set('Asia/Shanghai');
ini_set('display_errors', '0');
error_reporting(E_ALL);

$GLOBALS['cfg'] = require APP_DIR . '/config.php';


final class ApiError extends Exception
{
    public int $status;
    public string $codeName;

    public function __construct(string $msg, int $status = 400, string $code = 'bad_request')
    {
        parent::__construct($msg);
        $this->status = $status;
        $this->codeName = $code;
    }
}

foreach (glob(APP_DIR . '/lib/*.php') as $f) require_once $f;

function cfg(string $k, $def = null)
{
    return $GLOBALS['cfg'][$k] ?? $def;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $c = cfg('db');
        $pdo = new PDO("mysql:host={$c['host']};port={$c['port']};dbname={$c['name']};charset=utf8mb4", $c['user'], $c['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    }
    return $pdo;
}

function q(string $sql, array $args = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($args);
    return $st;
}

function row(string $sql, array $args = []): ?array
{
    $r = q($sql, $args)->fetch();
    return $r === false ? null : $r;
}

function val(string $sql, array $args = [])
{
    $v = q($sql, $args)->fetchColumn();
    return $v === false ? null : $v;
}

function redis(): ?Redis
{
    static $r = false;
    if ($r === false) {
        $r = null;
        try {
            $x = new Redis();
            if ($x->connect('127.0.0.1', 6379, 0.5)) {
                $x->select((int)cfg('redis_db', 5));
                $x->setOption(Redis::OPT_PREFIX, 'wzmc:');
                $r = $x;
            }
        } catch (Throwable $e) {
            $r = null;
        }
    }
    return $r;
}

function client_ip(): string
{
    return substr((string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'), 0, 45);
}

function now(): int
{
    return time();
}

// rate limit: $key at most $max times per $window seconds
function limit(string $key, int $max, int $window, string $msg = '操作太频繁，稍后再试'): void
{
    $r = redis();
    if (!$r) return;
    $k = 'rl:' . $key;
    $n = $r->incr($k);
    if ($n === 1) $r->expire($k, $window);
    if ($n > $max) throw new ApiError($msg, 429, 'rate_limited');
}

function setting(string $k, $def = null)
{
    static $cache = [];
    if (!array_key_exists($k, $cache)) {
        $v = val('SELECT v FROM settings WHERE k = ?', [$k]);
        $cache[$k] = $v === null ? null : json_decode($v, true);
    }
    return $cache[$k] ?? $def;
}

function set_setting(string $k, $v): void
{
    q('INSERT INTO settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [$k, json_encode($v, JSON_UNESCAPED_UNICODE)]);
}

function seal(string $plain): string
{
    $key = sodium_hex2bin(cfg('app_key'));
    $nonce = random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
    return base64_encode($nonce . sodium_crypto_secretbox($plain, $nonce, $key));
}

function unseal(string $box): string
{
    $raw = base64_decode($box, true);
    if ($raw === false || strlen($raw) < SODIUM_CRYPTO_SECRETBOX_NONCEBYTES + 1) return '';
    $key = sodium_hex2bin(cfg('app_key'));
    $out = sodium_crypto_secretbox_open(substr($raw, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES), substr($raw, 0, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES), $key);
    return $out === false ? '' : $out;
}

function app_log(string $file, string $line): void
{
    $dir = APP_DIR . '/storage/logs';
    if (!is_dir($dir)) @mkdir($dir, 0750, true);
    @file_put_contents($dir . '/' . $file . '-' . date('Ym') . '.log', date('Y-m-d H:i:s') . ' ' . $line . "\n", FILE_APPEND | LOCK_EX);
}

// length counts characters, an emoji is one
function strlen_u(string $s): int
{
    return mb_strlen($s, 'UTF-8');
}

function clean_text(string $s, int $max, bool $multiline = true): string
{
    $s = str_replace(["\r\n", "\r"], "\n", $s);
    $s = preg_replace('/[\x{0000}-\x{0008}\x{000B}\x{000C}\x{000E}-\x{001F}\x{007F}\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}\x{FEFF}]/u', '', $s) ?? '';
    if (!$multiline) $s = str_replace("\n", ' ', $s);
    $s = preg_replace("/\n{3,}/", "\n\n", $s) ?? $s;
    $s = trim($s);
    if (strlen_u($s) > $max) throw new ApiError("内容不能超过 {$max} 个字", 400, 'too_long');
    return $s;
}
