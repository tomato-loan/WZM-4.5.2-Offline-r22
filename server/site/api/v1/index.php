<?php
declare(strict_types=1);

require dirname(__DIR__, 2) . '/app/bootstrap.php';

$path = parse_url((string)($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/';
$path = '/' . trim(substr($path, strlen('/api/v1')), '/');

$r = new Router();
require APP_DIR . '/routes/community.php';
require APP_DIR . '/routes/admin.php';
require APP_DIR . '/routes/grow.php';

try {
    $m = Http::method();
    if ($m === 'POST' || $m === 'DELETE') {
        $origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
        if ($origin !== '' && $origin !== cfg('site', 'https://wzm.tomato.loan')) throw new ApiError('来源不允许', 403, 'origin');
    }
    $r->dispatch($m, $path);
} catch (ApiError $e) {
    if (db_in_tx()) db()->rollBack();
    Http::send($e->status, ['ok' => false, 'code' => $e->codeName, 'msg' => $e->getMessage()]);
} catch (Throwable $e) {
    if (db_in_tx()) db()->rollBack();
    app_log('error', $m . ' ' . $path . ' ' . get_class($e) . ': ' . $e->getMessage() . ' @' . basename($e->getFile()) . ':' . $e->getLine());
    Http::send(500, ['ok' => false, 'code' => 'server_error', 'msg' => '服务器开小差了，稍后再试']);
}

function db_in_tx(): bool
{
    try {
        return db()->inTransaction();
    } catch (Throwable $e) {
        return false;
    }
}
