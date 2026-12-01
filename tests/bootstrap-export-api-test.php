<?php
/**
 * TDD Suite for Task 2:
 *   1. api/bootstrap.php JSON contract & security (no leaked secrets/IPs)
 *   2. api/export.php preview JSON + XLSX + CSV output
 *   3. includes/admin-auth.php + api/admin_auth.php IP sign-out & ip_login cycle
 *   4. PHP 7.x syntax compatibility guard on new/updated PHP files
 */

declare(strict_types=1);

if (php_sapi_name() !== 'cli') {
    http_response_code(403);
    exit('CLI only');
}

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/admin-auth.php';

$root = dirname(__DIR__);
$failures = 0;

function check(string $label, bool $ok, string $detail = ''): void
{
    global $failures;
    if ($ok) {
        echo "  PASS: $label\n";
    } else {
        $failures++;
        echo "  FAIL: $label" . ($detail !== '' ? " ($detail)" : '') . "\n";
    }
}

function httpReq(string $url, string $method = 'GET', ?string $body = null, array $headers = [], array &$cookieMap = []): array
{
    $hdrs = $headers;
    if (!empty($cookieMap)) {
        $pairs = [];
        foreach ($cookieMap as $ck => $cv) {
            $pairs[] = $ck . '=' . $cv;
        }
        $hdrs[] = 'Cookie: ' . implode('; ', $pairs);
    }
    $ctx = stream_context_create([
        'http' => [
            'method'        => $method,
            'header'        => implode("\r\n", $hdrs),
            'content'       => $body ?? '',
            'ignore_errors' => true,
            'timeout'       => 30,
        ],
    ]);
    $raw = (string)@file_get_contents($url, false, $ctx);
    $status = 0;
    $respHeaders = $http_response_header ?? [];
    foreach ($respHeaders as $line) {
        if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m)) {
            $status = (int)$m[1];
        } elseif (stripos($line, 'Set-Cookie:') === 0 && preg_match('/Set-Cookie:\s*([^=;\s]+)=([^;\r\n]*)/i', $line, $m)) {
            $cookieMap[$m[1]] = $m[2];
        }
    }
    return ['status' => $status, 'body' => $raw, 'headers' => $respHeaders];
}

// 1. Files exist + PHP 7.x compatibility check
$targetFiles = [
    'api/bootstrap.php',
    'api/export.php',
    'api/admin_auth.php',
    'includes/admin-auth.php',
];
foreach ($targetFiles as $rel) {
    $full = $root . '/' . $rel;
    $exists = is_file($full);
    check("File exists: $rel", $exists);
    if ($exists) {
        $code = (string)file_get_contents($full);
        $tokens = token_get_all($code);
        $hasPhp8 = false;
        foreach ($tokens as $tok) {
            if (is_array($tok) && in_array($tok[0], [T_MATCH, T_NULLSAFE_OBJECT_OPERATOR], true)) {
                $hasPhp8 = true;
                break;
            }
        }
        check("PHP 7.x syntax safe: $rel", !$hasPhp8);
    }
}

// 2. Unit check: adminStatus() respects $_SESSION['aoi_admin_ip_signed_out']
$cfgFile = $root . '/config/admin.php';
$origCfg = is_file($cfgFile) ? file_get_contents($cfgFile) : null;
$tmpSessDir = sys_get_temp_dir() . '/aoi_test_sess_' . getmypid();
@mkdir($tmpSessDir, 0700, true);

try {
    file_put_contents($cfgFile, "<?php return ['admin_password' => 'TestSecret123', 'allowed_ips' => ['127.0.0.1'], 'mode' => 'ip_or_password'];");
    adminConfig(true);
    $_SESSION = [];
    $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
    unset($_SERVER['HTTP_X_FORWARDED_FOR'], $_SERVER['HTTP_X_REAL_IP']);

    check('Initial allowed IP in ip_or_password is ok', adminStatus() === 'ok');
    adminSignOut();
    check('After adminSignOut() on allowed IP, adminStatus() === none', adminStatus() === 'none', 'got ' . adminStatus());
    $res = adminSignIn('TestSecret123');
    check('Password sign-in clears ip_signed_out and restores ok', $res['ok'] && adminStatus() === 'ok');

    // 3. HTTP check on throwaway MySQL DB via built-in server
    $dbHost = getenv('DB_HOST') ?: 'db';
    $dbPort = getenv('DB_PORT') ?: '3306';
    $dbUser = getenv('DB_USER') ?: 'root';
    $dbPass = getenv('DB_PASS') !== false ? getenv('DB_PASS') : '';

    $testDb = 'aoi_test_boot_' . getmypid();
    $adminPdo = new PDO("mysql:host={$dbHost};port={$dbPort};charset=utf8mb4", $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    ]);
    $adminPdo->exec("CREATE DATABASE `{$testDb}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");

    $sock = @stream_socket_server('tcp://127.0.0.1:0');
    $addr = $sock ? stream_socket_get_name($sock, false) : '';
    if ($sock) fclose($sock);
    $port = $addr ? (int)explode(':', $addr)[1] : 18923;

    $env = array_merge(getenv(), [
        'DB_HOST'     => $dbHost,
        'DB_PORT'     => $dbPort,
        'DB_USER'     => $dbUser,
        'DB_PASS'     => $dbPass,
        'AOI_DB_NAME' => $testDb,
    ]);
    $proc = proc_open(
        [PHP_BINARY, '-d', "session.save_path={$tmpSessDir}", '-S', "127.0.0.1:{$port}", '-t', $root],
        [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
        $pipes,
        $root,
        $env
    );

    try {
        $baseUrl = "http://127.0.0.1:{$port}";
        $ready = false;
        for ($i = 0; $i < 25; $i++) {
            usleep(120000);
            $probe = @file_get_contents("{$baseUrl}/api/admin_auth.php");
            if ($probe !== false) {
                $ready = true;
                break;
            }
        }
        check('Built-in test server started', $ready);

        $cookies = [];
        $boot = httpReq("{$baseUrl}/api/bootstrap.php", 'GET', null, [], $cookies);
        $bootJson = json_decode($boot['body'], true);
        check('GET /api/bootstrap.php returns 200 + success', $boot['status'] === 200 && ($bootJson['success'] ?? false) === true, "status={$boot['status']}");
        check('bootstrap includes csrf + topology + constants', !empty($bootJson['csrf']) && ($bootJson['topology']['defaultZone'] ?? '') === 'General' && !empty($bootJson['constants']['defect_labels']['1']) && !empty($bootJson['constants']['program_stages']['1']));
        check('bootstrap exposes admin_auth without allowed_ips/admin_password', isset($bootJson['admin_auth']['mode']) && isset($bootJson['admin_auth']['ip_allowed']) && !isset($bootJson['admin_auth']['allowed_ips']) && !isset($bootJson['admin_auth']['admin_password']));

        $csrf = (string)($bootJson['csrf'] ?? '');

        // Seed 1 board via api/save.php
        $save = httpReq(
            "{$baseUrl}/api/save.php",
            'POST',
            json_encode([
                'csrf'       => $csrf,
                'zone'       => 'General',
                'sheet'      => 'B200_Gen',
                'shelf'      => 'B1',
                'product'    => 'PROD-BOOT-01',
                'side'       => 'F-Side',
                'board_type' => 'ES3261A',
                'status'     => 'D',
                'defects'    => '1',
            ]),
            ['Content-Type: application/json'],
            $cookies
        );
        $saveJson = json_decode($save['body'], true);
        check('POST /api/save.php inserts sample board', $save['status'] === 200 && ($saveJson['success'] ?? false) === true, $save['body']);

        // Export preview + XLSX + CSV
        $prev = httpReq("{$baseUrl}/api/export.php?export_preview=1&zones=General", 'GET', null, [], $cookies);
        $prevJson = json_decode($prev['body'], true);
        check('GET /api/export.php?export_preview=1 returns count & zones/sheets metadata', $prev['status'] === 200 && ($prevJson['total_boards'] ?? 0) === 1 && isset($prevJson['zones_meta']['General']) && isset($prevJson['sheets_meta']['B200_Gen']), $prev['body']);

        $xlsx = httpReq("{$baseUrl}/api/export.php?export=1&format=xlsx&zones=General", 'GET', null, [], $cookies);
        check('GET /api/export.php?export=1&format=xlsx returns PK ZIP stream', $xlsx['status'] === 200 && strncmp($xlsx['body'], "PK\x03\x04", 4) === 0);

        $csv = httpReq("{$baseUrl}/api/export.php?export=1&format=csv&zones=General", 'GET', null, [], $cookies);
        check('GET /api/export.php?export=1&format=csv returns CSV with row', $csv['status'] === 200 && strpos($csv['body'], 'Number Code') !== false && strpos($csv['body'], 'PROD-BOOT-01') !== false);

        // Sync program from D-board and verify Programs CSV export columns are populated
        $progList = httpReq("{$baseUrl}/api/programs.php", 'GET', null, [], $cookies);
        check('GET /api/programs.php returns synced program from D-board', $progList['status'] === 200 && strpos($progList['body'], 'PROD-BOOT-01') !== false);
        $progCsv = httpReq("{$baseUrl}/api/programs.php?export=1", 'GET', null, [], $cookies);
        check(
            'GET /api/programs.php?export=1 returns CSV with populated Model, Side, Machine, Stage, and Overall Status',
            $progCsv['status'] === 200
            && strpos($progCsv['body'], 'PROD-BOOT-01') !== false
            && strpos($progCsv['body'], 'F-Side') !== false
            && strpos($progCsv['body'], 'OMRON') !== false
            && strpos($progCsv['body'], 'Queued') !== false
            && strpos($progCsv['body'], 'Not Started') !== false,
            substr($progCsv['body'], 0, 300)
        );

        // Admin auth IP logout + ip_login over HTTP
        $auth1 = httpReq("{$baseUrl}/api/admin_auth.php", 'GET', null, [], $cookies);
        $auth1Json = json_decode($auth1['body'], true);
        check('GET /api/admin_auth.php auto-admin on allowed IP', ($auth1Json['is_admin'] ?? false) === true && ($auth1Json['admin_auth']['ip_allowed'] ?? false) === true);

        $logout = httpReq("{$baseUrl}/api/admin_auth.php", 'POST', json_encode(['action' => 'logout', 'csrf' => $auth1Json['csrf']]), ['Content-Type: application/json'], $cookies);
        $logoutJson = json_decode($logout['body'], true);
        check('POST /api/admin_auth.php logout sets is_admin=false & ip_signed_out=true', ($logoutJson['is_admin'] ?? true) === false && ($logoutJson['admin_auth']['ip_signed_out'] ?? false) === true);

        $auth2 = httpReq("{$baseUrl}/api/admin_auth.php", 'GET', null, [], $cookies);
        $auth2Json = json_decode($auth2['body'], true);
        check('Subsequent GET /api/admin_auth.php stays signed out', ($auth2Json['is_admin'] ?? true) === false && ($auth2Json['admin_auth']['ip_signed_out'] ?? false) === true);

        $ipLogin = httpReq("{$baseUrl}/api/admin_auth.php", 'POST', json_encode(['action' => 'ip_login', 'csrf' => $auth2Json['csrf']]), ['Content-Type: application/json'], $cookies);
        $ipLoginJson = json_decode($ipLogin['body'], true);
        check('POST /api/admin_auth.php ip_login restores admin session', $ipLogin['status'] === 200 && ($ipLoginJson['success'] ?? false) === true && ($ipLoginJson['is_admin'] ?? false) === true, $ipLogin['body']);
    } finally {
        if (is_resource($proc)) {
            proc_terminate($proc);
            proc_close($proc);
        }
        $adminPdo->exec("DROP DATABASE IF EXISTS `{$testDb}`");
    }
} finally {
    if ($origCfg !== null) {
        file_put_contents($cfgFile, $origCfg);
    }
    foreach (glob($tmpSessDir . '/*') ?: [] as $f) {
        @unlink($f);
    }
    @rmdir($tmpSessDir);
}

echo "\nSummary: " . ($failures === 0 ? "ALL PASSED" : "{$failures} FAILED") . "\n";
exit($failures === 0 ? 0 : 1);
