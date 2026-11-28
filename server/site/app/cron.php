<?php
declare(strict_types=1);

// every 5 min: resend pending review mail; clean unused images, expired sessions and codes
if (PHP_SAPI !== 'cli') exit;
require __DIR__ . '/bootstrap.php';

$old = q('SELECT id, path, thumb FROM images WHERE used = 0 AND created_at < ?', [now() - 86400])->fetchAll();
foreach ($old as $im) {
    @unlink(SITE_DIR . '/' . $im['path']);
    @unlink(SITE_DIR . '/' . $im['thumb']);
    q('DELETE FROM images WHERE id = ?', [$im['id']]);
}
q('DELETE FROM sessions WHERE expires_at < ?', [now()]);
q('DELETE FROM admin_sessions WHERE expires_at < ?', [now()]);
q('DELETE FROM email_codes WHERE expires_at < ?', [now() - 86400]);
if ($old) app_log('cron', 'removed ' . count($old) . ' unused images');

// review mail that didn't go out at post time (inside the interval) is sent here
try {
    $n = ReviewMail::flush();
    if ($n) app_log('cron', 'review mail ' . $n);
} catch (Throwable $e) {
    app_log('cron', 'review mail: ' . $e->getMessage());
}
