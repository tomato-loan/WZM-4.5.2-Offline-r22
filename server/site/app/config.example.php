<?php
// Copy to config.php. log_token and device_secret must match what the agent is bundled with.
return [
    'db' => ['host' => '127.0.0.1', 'port' => 3306, 'name' => 'wzm', 'user' => 'wzm', 'pass' => 'change-me'],
    'redis_db' => 5,
    'site' => 'https://wzm.tomato.loan',
    'app_key' => 'change-me-32-random-bytes-hex',
    'device_secret' => 'change-me-48-hex',
    'log_token' => 'change-me-32-hex',
];
