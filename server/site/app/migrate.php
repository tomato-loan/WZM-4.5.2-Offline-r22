<?php
declare(strict_types=1);

// DB upgrade: only adds tables and columns, never drops or rewrites data. Safe to rerun.
if (PHP_SAPI !== 'cli') exit;
require __DIR__ . '/bootstrap.php';

function has_col(string $t, string $c): bool
{
    return (bool)val('SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?', [$t, $c]);
}

function has_idx(string $t, string $i): bool
{
    return (bool)val('SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?', [$t, $i]);
}

$cols = [
    'posts' => [
        'kind' => "VARCHAR(8) NOT NULL DEFAULT 'post' AFTER user_id",
        'status' => 'TINYINT NOT NULL DEFAULT 1 AFTER kind',
        'reject_reason' => "VARCHAR(100) NOT NULL DEFAULT '' AFTER status",
        'meta' => 'MEDIUMTEXT NULL AFTER images',
        'pinned_at' => 'INT UNSIGNED NOT NULL DEFAULT 0',
        'bug_state' => 'TINYINT NOT NULL DEFAULT 0',
        'notified' => 'TINYINT NOT NULL DEFAULT 1',
        'reviewed_at' => 'INT UNSIGNED NOT NULL DEFAULT 0',
        'report_count' => 'INT UNSIGNED NOT NULL DEFAULT 0',
        'view_count' => 'INT UNSIGNED NOT NULL DEFAULT 0',
        'apply_count' => 'INT UNSIGNED NOT NULL DEFAULT 0',
    ],
    'comments' => [
        'status' => 'TINYINT NOT NULL DEFAULT 1 AFTER user_id',
        'report_count' => 'INT UNSIGNED NOT NULL DEFAULT 0',
        'images' => 'TEXT NULL AFTER image',
    ],
    'users' => [
        'prefs' => 'TEXT NULL',
        'follower_count' => 'INT UNSIGNED NOT NULL DEFAULT 0',
        'following_count' => 'INT UNSIGNED NOT NULL DEFAULT 0',
    ],
];
foreach ($cols as $t => $list) {
    foreach ($list as $c => $def) {
        if (has_col($t, $c)) continue;
        db()->exec("ALTER TABLE $t ADD COLUMN $c $def");
        echo "add $t.$c\n";
    }
}

$idx = [
    'posts' => ['idx_plaza' => '(status, deleted, id)', 'idx_kind' => '(kind, status, deleted, id)', 'idx_review' => '(status, notified)'],
    'comments' => ['idx_status' => '(status, id)'],
];
foreach ($idx as $t => $list) {
    foreach ($list as $i => $def) {
        if (has_idx($t, $i)) continue;
        db()->exec("ALTER TABLE $t ADD INDEX $i $def");
        echo "index $t.$i\n";
    }
}

db()->exec("CREATE TABLE IF NOT EXISTS follows (
  user_id INT UNSIGNED NOT NULL,
  target_id INT UNSIGNED NOT NULL,
  created_at INT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, target_id),
  KEY idx_target (target_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

db()->exec("CREATE TABLE IF NOT EXISTS blocks (
  user_id INT UNSIGNED NOT NULL,
  target_id INT UNSIGNED NOT NULL,
  created_at INT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, target_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

db()->exec("CREATE TABLE IF NOT EXISTS reports (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  target_type TINYINT NOT NULL,
  target_id INT UNSIGNED NOT NULL,
  reason VARCHAR(20) NOT NULL,
  note VARCHAR(200) NOT NULL DEFAULT '',
  status TINYINT NOT NULL DEFAULT 0,
  created_at INT UNSIGNED NOT NULL,
  handled_at INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_once (user_id, target_type, target_id),
  KEY idx_open (status, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

db()->exec("CREATE TABLE IF NOT EXISTS device_names (
  kind VARCHAR(5) NOT NULL,
  code VARCHAR(40) NOT NULL,
  zh VARCHAR(80) NOT NULL,
  en VARCHAR(80) NOT NULL DEFAULT '',
  created_at INT UNSIGNED NOT NULL,
  PRIMARY KEY (kind, code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

db()->exec("CREATE TABLE IF NOT EXISTS post_applies (
  post_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  created_at INT UNSIGNED NOT NULL,
  PRIMARY KEY (post_id, user_id),
  KEY idx_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

echo "done\n";
