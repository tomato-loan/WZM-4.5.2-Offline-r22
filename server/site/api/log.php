<?php
declare(strict_types=1);

// Log upload, one folder per device: data/logs/<model>_<device id>/
// file name <date>_<time>_<reason>_<build>.txt(.gz); info.txt in the folder sums up the device,
// data/logs/index.txt lists every device, newest upload first.
// Test channel (X-WZM-Channel: test) goes to data/testlog/ with the same layout.

$cfg = is_file(dirname(__DIR__) . '/app/config.php') ? (array)require dirname(__DIR__) . '/app/config.php' : [];
define('TOKEN', (string)(getenv('WZM_LOG_TOKEN') ?: ($cfg['log_token'] ?? '')));
const MAX_BYTES = 3 * 1024 * 1024;
const DAILY_LIMIT = 300;

date_default_timezone_set('Asia/Shanghai');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function done(int $code, array $body): void
{
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

function clean(string $s, string $allow, int $max): string
{
    return substr(preg_replace("/[^$allow]/", '', $s) ?? '', 0, $max);
}

// read model and Android version from the log head, e.g. "device vivo V2415A, Android 16 (API 36)"
function deviceFromBody(string $raw, bool $gz): array
{
    $head = $gz ? (string)@gzdecode($raw, 8192) : substr($raw, 0, 8192);
    if ($head === '' && $gz) {
        $full = @gzdecode($raw);
        $head = $full === false ? '' : substr($full, 0, 8192);
    }
    $model = '';
    $android = '';
    if (preg_match('/^device (.+?), Android ([0-9.]+)(?: \(API (\d+)\))?/m', $head, $m)) {
        $model = trim($m[1]);
        $android = $m[2] . (isset($m[3]) && $m[3] !== '' ? " (API {$m[3]})" : '');
    }
    return [$model, $android];
}

function readInfo(string $file): array
{
    $info = [];
    foreach (@file($file, FILE_IGNORE_NEW_LINES) ?: [] as $line) {
        $p = strpos($line, ':');
        if ($p !== false) $info[trim(substr($line, 0, $p))] = trim(substr($line, $p + 1));
    }
    return $info;
}

function writeInfo(string $file, array $info): void
{
    $out = '';
    foreach ($info as $k => $v) $out .= "$k: $v\n";
    @file_put_contents($file, $out, LOCK_EX);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') done(405, ['ok' => false]);
if (TOKEN === '' || !hash_equals(TOKEN, (string)($_SERVER['HTTP_X_WZM_TOKEN'] ?? ''))) done(403, ['ok' => false]);

$device = clean(strtolower((string)($_SERVER['HTTP_X_WZM_DEVICE'] ?? '')), 'a-f0-9', 16) ?: 'unknown';
$reason = clean(strtolower((string)($_SERVER['HTTP_X_WZM_REASON'] ?? 'manual')), 'a-z_', 20) ?: 'manual';
$build = clean(strtolower((string)($_SERVER['HTTP_X_WZM_BUILD'] ?? '')), '0-9a-z.', 24);

$raw = file_get_contents('php://input', false, null, 0, MAX_BYTES + 1);
if ($raw === false || $raw === '') done(400, ['ok' => false]);
if (strlen($raw) > MAX_BYTES) done(413, ['ok' => false]);

$gz = str_starts_with($raw, "\x1f\x8b");
if ($gz && @gzdecode($raw) === false) done(400, ['ok' => false]);

[$model, $android] = deviceFromBody($raw, $gz);
$hdrModel = trim((string)($_SERVER['HTTP_X_WZM_MODEL'] ?? ''));
if ($model === '' && $hdrModel !== '') $model = $hdrModel;

$channel = strtolower((string)($_SERVER['HTTP_X_WZM_CHANNEL'] ?? ''));
$root = dirname(__DIR__) . ($channel === 'test' ? '/data/testlog' : '/data/logs');
if (!is_dir($root) && !mkdir($root, 0750, true) && !is_dir($root)) done(500, ['ok' => false]);

// one device keeps one folder: look it up by device id first, create it only if missing
$dir = '';
foreach (glob("$root/*_$device", GLOB_ONLYDIR) ?: [] as $d) { $dir = $d; break; }
if ($dir === '' && is_dir("$root/$device")) $dir = "$root/$device";
if ($dir === '') {
    $slug = clean(str_replace(' ', '-', $model), 'A-Za-z0-9-', 40);
    $dir = $root . '/' . ($slug !== '' ? "{$slug}_$device" : $device);
    if (!mkdir($dir, 0750, true) && !is_dir($dir)) done(500, ['ok' => false]);
}

$day = date('Y-m-d');
$count = count(glob("$dir/{$day}_*") ?: []);
if ($count >= DAILY_LIMIT) done(429, ['ok' => false]);

$base = $day . '_' . date('His') . '_' . $reason . ($build !== '' ? "_$build" : '');
$ext = '.txt' . ($gz ? '.gz' : '');
$name = $base . $ext;
for ($i = 2; file_exists("$dir/$name"); $i++) $name = "{$base}_$i$ext";
if (file_put_contents("$dir/$name", $raw, LOCK_EX) === false) done(500, ['ok' => false]);

// per-device summary
$infoFile = "$dir/info.txt";
$info = readInfo($infoFile);
$now = date('Y-m-d H:i:s');
$info = [
    '设备ID' => $device,
    '机型' => $model !== '' ? $model : ($info['机型'] ?? '未知'),
    '系统' => $android !== '' ? "Android $android" : ($info['系统'] ?? '未知'),
    '脚本版本' => $build !== '' ? $build : ($info['脚本版本'] ?? ''),
    '首次上传' => $info['首次上传'] ?? $now,
    '最近上传' => "$now ($reason)",
    '上传次数' => (string)(((int)($info['上传次数'] ?? 0)) + 1),
];
writeInfo($infoFile, $info);

// index: one line per device, newest upload on top
$rows = [];
foreach (glob("$root/*/info.txt") ?: [] as $f) {
    $i = readInfo($f);
    $rows[] = [$i['最近上传'] ?? '', basename(dirname($f)), $i['机型'] ?? '', $i['系统'] ?? '', $i['脚本版本'] ?? '', $i['上传次数'] ?? ''];
}
usort($rows, fn($a, $b) => strcmp($b[0], $a[0]));
$idx = "最近上传\t文件夹\t机型\t系统\t脚本版本\t上传次数\n";
foreach ($rows as $r) $idx .= implode("\t", $r) . "\n";
@file_put_contents("$root/index.txt", $idx, LOCK_EX);

done(200, ['ok' => true, 'id' => basename($dir) . "/$name"]);
