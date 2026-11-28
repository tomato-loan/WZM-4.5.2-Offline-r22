<?php
declare(strict_types=1);

// Device display names: system model (e.g. V2425A) from the MobileModels table, SoC code (e.g. SM8650) from the chip table;
// manual entries from the admin (device_names table) win. Posts store the raw "vendor|model|soc" and translate on display,
// so old posts pick up new names when the tables update.
final class Models
{
    private static ?array $models = null;
    private static ?array $socs = null;
    private static array $extra = [];

    const ALIAS = [
        'vivo' => ['vivo'],
        'xiaomi' => ['xiaomi', '小米', 'redmi', 'poco'],
        'redmi' => ['redmi', 'xiaomi', '小米'],
        'oneplus' => ['oneplus', '一加'],
        'huawei' => ['huawei', '华为', 'mate', 'nova', 'pura'],
        'honor' => ['honor', '荣耀'],
        'samsung' => ['samsung', '三星', 'galaxy'],
        'oppo' => ['oppo'],
        'realme' => ['realme', '真我'],
        'meizu' => ['meizu', '魅族'],
        'nubia' => ['nubia', '努比亚', 'redmagic', '红魔'],
        'google' => ['google', 'pixel'],
        'lenovo' => ['lenovo', '联想', 'legion', '拯救者'],
        'motorola' => ['motorola', 'moto'],
        'asus' => ['asus', 'rog', '华硕'],
        'zte' => ['zte', '中兴'],
        'blackshark' => ['blackshark', '黑鲨'],
        'sony' => ['sony', 'xperia'],
    ];

    private static function load(): void
    {
        if (self::$models !== null) return;
        self::$models = json_decode((string)@file_get_contents(APP_DIR . '/data/models.json'), true) ?: [];
        self::$socs = json_decode((string)@file_get_contents(APP_DIR . '/data/socs.json'), true) ?: [];
        try {
            foreach (q('SELECT kind, code, zh, en FROM device_names')->fetchAll() as $r) self::$extra[$r['kind'] . ':' . strtoupper($r['code'])] = $r;
        } catch (Throwable $e) {
            self::$extra = [];
        }
    }

    // normalize device info from the client into the stored raw value
    static function raw(array $d): string
    {
        $brand = self::part((string)($d['brand'] ?? ''), 24);
        $model = self::part((string)($d['model'] ?? ''), 32);
        $soc = self::part((string)($d['soc'] ?? ''), 20);
        if ($model === '') return '';
        return mb_substr($brand . '|' . $model . '|' . $soc, 0, 80);
    }

    private static function part(string $s, int $max): string
    {
        return mb_substr(trim(str_replace('|', ' ', preg_replace('/[\x00-\x1F\x7F]/u', '', $s) ?? '')), 0, $max);
    }

    static function lang(): string
    {
        $l = strtolower((string)($_SERVER['HTTP_X_WZM_LANG'] ?? ($_GET['lang'] ?? '')));
        return str_starts_with($l, 'en') ? 'en' : 'zh';
    }

    // "vivo|V2425A|SM8650" -> "vivo iQOO Neo10 Snapdragon 8 Gen 3"
    static function label(string $raw, ?string $lang = null): string
    {
        $raw = trim($raw);
        if ($raw === '') return '';
        $lang = $lang ?? self::lang();
        if (str_contains($raw, '|')) {
            [$brand, $model, $soc] = array_pad(explode('|', $raw, 3), 3, '');
        } else {
            // old rows only have "vendor model"
            $p = explode(' ', $raw, 2);
            [$brand, $model, $soc] = count($p) === 2 ? [$p[0], $p[1], ''] : ['', $raw, ''];
        }
        $name = self::model($model, $lang);
        $out = $name !== '' ? self::withBrand($brand, $name) : trim($brand . ' ' . $model);
        $chip = self::soc($soc, $lang);
        return $chip !== '' ? $out . ' ' . $chip : $out;
    }

    static function model(string $code, string $lang = 'zh'): string
    {
        self::load();
        $c = strtoupper(trim($code));
        if ($c === '') return '';
        if (isset(self::$extra['model:' . $c])) {
            $e = self::$extra['model:' . $c];
            return $lang === 'en' && $e['en'] !== '' ? $e['en'] : $e['zh'];
        }
        return self::$models[$c] ?? '';
    }

    static function soc(string $code, string $lang = 'zh'): string
    {
        self::load();
        $c = strtoupper(trim($code));
        if ($c === '') return '';
        if (isset(self::$extra['soc:' . $c])) {
            $e = self::$extra['soc:' . $c];
            return $lang === 'en' && $e['en'] !== '' ? $e['en'] : $e['zh'];
        }
        $hit = self::$socs[$c] ?? null;
        return $hit ? ($lang === 'en' ? $hit[1] : $hit[0]) : '';
    }

    private static function withBrand(string $brand, string $name): string
    {
        $b = strtolower(trim($brand));
        if ($b === '') return $name;
        $low = mb_strtolower($name);
        foreach (self::ALIAS[$b] ?? [$b] as $a) {
            if (str_contains($low, mb_strtolower($a))) return $name;
        }
        return $brand . ' ' . $name;
    }

    // admin: does this raw value resolve to a name, helps fill the table
    static function known(string $raw): array
    {
        [$brand, $model, $soc] = array_pad(explode('|', $raw, 3), 3, '');
        return ['brand' => $brand, 'model' => $model, 'soc' => $soc, 'modelName' => self::model($model), 'socName' => self::soc($soc)];
    }
}
