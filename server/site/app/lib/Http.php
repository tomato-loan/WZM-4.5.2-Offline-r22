<?php
declare(strict_types=1);

final class Http
{
    private static ?array $json = null;

    static function method(): string
    {
        return strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    }

    static function body(): array
    {
        if (self::$json === null) {
            self::$json = [];
            $ct = (string)($_SERVER['CONTENT_TYPE'] ?? '');
            if (stripos($ct, 'application/json') !== false) {
                $raw = file_get_contents('php://input', false, null, 0, 256 * 1024);
                $d = json_decode((string)$raw, true);
                if (is_array($d)) self::$json = $d;
            } elseif (!empty($_POST)) {
                self::$json = $_POST;
            }
        }
        return self::$json;
    }

    static function str(string $k, string $def = ''): string
    {
        $v = self::body()[$k] ?? $_GET[$k] ?? $def;
        return is_scalar($v) ? (string)$v : $def;
    }

    static function int(string $k, int $def = 0): int
    {
        $v = self::body()[$k] ?? $_GET[$k] ?? $def;
        return is_numeric($v) ? (int)$v : $def;
    }

    static function arr(string $k): array
    {
        $v = self::body()[$k] ?? [];
        return is_array($v) ? $v : [];
    }

    static function bearer(): string
    {
        $h = (string)($_SERVER['HTTP_AUTHORIZATION'] ?? '');
        if (stripos($h, 'Bearer ') === 0) return trim(substr($h, 7));
        return '';
    }

    static function send(int $status, array $payload): void
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        header('Referrer-Policy: same-origin');
        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    static function ok($data = null): void
    {
        self::send(200, ['ok' => true, 'data' => $data]);
    }
}

final class Router
{
    private array $routes = [];

    function add(string $method, string $pattern, callable $fn): void
    {
        $re = '#^' . preg_replace('#\{(\w+)\}#', '(?P<$1>\d+)', $pattern) . '$#';
        $this->routes[] = [$method, $re, $fn];
    }

    function dispatch(string $method, string $path): void
    {
        $allowed = false;
        foreach ($this->routes as [$m, $re, $fn]) {
            if (!preg_match($re, $path, $mm)) continue;
            $allowed = true;
            if ($m !== $method) continue;
            $args = array_map('intval', array_filter($mm, 'is_string', ARRAY_FILTER_USE_KEY));
            $out = $fn($args);
            Http::ok($out);
            return;
        }
        throw $allowed ? new ApiError('方法不允许', 405, 'method') : new ApiError('接口不存在', 404, 'not_found');
    }
}
