<?php
declare(strict_types=1);

// Create or reset an admin: php app/add_admin.php <username>, password read from stdin.
if (PHP_SAPI !== 'cli') exit;
require __DIR__ . '/bootstrap.php';

$name = trim((string)($argv[1] ?? ''));
if (!preg_match('/^[A-Za-z0-9_]{3,32}$/', $name)) {
    fwrite(STDERR, "usage: php app/add_admin.php <username>  (3-32 letters, digits, _)\n");
    exit(1);
}
fwrite(STDERR, 'password: ');
$pass = rtrim((string)fgets(STDIN), "\r\n");
if (strlen($pass) < 10) {
    fwrite(STDERR, "\nat least 10 characters\n");
    exit(1);
}
q('INSERT INTO admins (username, pass_hash, created_at) VALUES (?, ?, ?)
   ON DUPLICATE KEY UPDATE pass_hash = VALUES(pass_hash), fail_count = 0, locked_until = 0',
  [$name, password_hash($pass, PASSWORD_DEFAULT), now()]);
fwrite(STDERR, "\nok\n");
