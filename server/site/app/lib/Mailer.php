<?php
declare(strict_types=1);

final class Mailer
{
    static function conf(): array
    {
        $c = setting('smtp', []) ?: [];
        return [
            'host' => $c['host'] ?? 'smtp.qq.com',
            'port' => (int)($c['port'] ?? 465),
            'secure' => $c['secure'] ?? 'ssl',
            'user' => $c['user'] ?? '',
            'pass' => isset($c['pass']) && $c['pass'] !== '' ? unseal($c['pass']) : '',
            'from' => $c['from'] ?? ($c['user'] ?? ''),
            'name' => $c['name'] ?? 'WZM 社区',
        ];
    }

    static function send(string $to, string $subject, string $html, ?array $c = null): void
    {
        $c = $c ?? self::conf();
        if ($c['user'] === '' || $c['pass'] === '') throw new ApiError('邮件服务还没配置', 503, 'smtp_missing');
        $proto = $c['secure'] === 'ssl' ? 'ssl://' : 'tcp://';
        $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true]]);
        $fp = @stream_socket_client($proto . $c['host'] . ':' . $c['port'], $en, $es, 10, STREAM_CLIENT_CONNECT, $ctx);
        if (!$fp) throw new ApiError('邮件服务器连接失败', 502, 'smtp_connect');
        stream_set_timeout($fp, 10);
        try {
            self::expect($fp, 220);
            self::cmd($fp, 'EHLO wzm.tomato.loan', 250);
            if ($c['secure'] === 'tls') {
                self::cmd($fp, 'STARTTLS', 220);
                if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) throw new ApiError('邮件加密握手失败', 502, 'smtp_tls');
                self::cmd($fp, 'EHLO wzm.tomato.loan', 250);
            }
            self::cmd($fp, 'AUTH LOGIN', 334);
            self::cmd($fp, base64_encode($c['user']), 334);
            self::cmd($fp, base64_encode($c['pass']), 235, '邮箱账号或授权码不对');
            self::cmd($fp, 'MAIL FROM:<' . $c['from'] . '>', 250);
            self::cmd($fp, 'RCPT TO:<' . $to . '>', 250, '收件地址被拒收');
            self::cmd($fp, 'DATA', 354);
            $enc = fn(string $s) => '=?UTF-8?B?' . base64_encode($s) . '?=';
            $msg = 'From: ' . $enc($c['name']) . ' <' . $c['from'] . ">\r\n"
                . 'To: <' . $to . ">\r\n"
                . 'Subject: ' . $enc($subject) . "\r\n"
                . 'Date: ' . date('r') . "\r\n"
                . 'Message-ID: <' . bin2hex(random_bytes(8)) . '@wzm.tomato.loan>' . "\r\n"
                . "MIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
                . chunk_split(base64_encode($html));
            self::cmd($fp, $msg . "\r\n.", 250, '邮件发送被拒');
            @fwrite($fp, "QUIT\r\n");
        } finally {
            fclose($fp);
        }
    }

    private static function cmd($fp, string $line, int $code, string $err = '邮件发送失败'): void
    {
        fwrite($fp, $line . "\r\n");
        self::expect($fp, $code, $err);
    }

    private static function expect($fp, int $code, string $err = '邮件发送失败'): void
    {
        $resp = '';
        while (($l = fgets($fp, 1024)) !== false) {
            $resp .= $l;
            if (strlen($l) < 4 || $l[3] === ' ') break;
        }
        if ((int)substr($resp, 0, 3) !== $code) {
            app_log('mail', 'expect ' . $code . ' got ' . trim(substr($resp, 0, 200)));
            throw new ApiError($err, 502, 'smtp_error');
        }
    }

    static function codeMail(string $code, string $purpose): string
    {
        $what = $purpose === 'reset' ? '重置密码' : '注册账号';
        $c = htmlspecialchars($code, ENT_QUOTES);
        return '<div style="font-family:-apple-system,Segoe UI,PingFang SC,Microsoft YaHei,sans-serif;background:#121417;padding:32px 0">'
            . '<div style="max-width:420px;margin:0 auto;background:#181B1F;border:1px solid #2a2e33;border-radius:14px;padding:28px 28px 22px;color:#ECEEF0">'
            . '<div style="font-size:15px;font-weight:600;letter-spacing:.5px">WZM 社区</div>'
            . '<div style="font-size:13px;color:#9AA1A8;margin-top:18px">你正在' . $what . '，验证码是</div>'
            . '<div style="font-size:32px;font-weight:600;letter-spacing:8px;color:#E9B949;margin:10px 0 14px">' . $c . '</div>'
            . '<div style="font-size:12px;color:#6B7279;line-height:1.7">10 分钟内有效。不是你本人操作的话，忽略这封邮件就好。</div>'
            . '</div></div>';
    }
}
