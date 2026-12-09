<?php
/**
 * Tests for api/bootstrap.php: the state AOI's pages hand to their JS (components/layout/scripts.php and
 * components/programs/scripts.php put it in window.*), as JSON for the React views.
 *   - page=board: csrfToken, isAdmin, zone, sheet, nextCode, topology, defectLabels, otherNoClass, perPage
 *   - page=programs: csrfToken, isAdmin, defectLabels, otherNoClass, perPage + program* option lists
 *   - zone / sheet resolve like includes/request.php (unknown zone -> DEFAULT_ZONE, unknown sheet -> ALL)
 *   - isAdmin=false when not signed in; topology equals topologyForJs(); non-GET -> 405; unknown page -> 400
 *
 * Throwaway database aoi_test_<run>_boot only (dropped at the end); Master_AoI is never touched.
 * Needs DB_HOST / DB_PORT / DB_USER / DB_PASS with CREATE / DROP DATABASE (root in docker-compose).
 *
 *   docker exec php_app_web sh -c 'cd /var/www/html/master_aoi && php tests/bootstrap-api-test.php'
 */

declare(strict_types=1);

if (php_sapi_name() !== 'cli') {
    http_response_code(403);
    exit('CLI only');
}

$root    = dirname(__DIR__);
$runId   = date('His') . bin2hex(random_bytes(2));
$testDb  = "aoi_test_{$runId}_boot";
$sessDir = sys_get_temp_dir() . "/aoi-test-sess-$runId";
mkdir($sessDir);
ini_set('session.save_path', $sessDir);

function connect(): PDO
{
    $user = getenv('DB_USER');
    $pass = getenv('DB_PASS');
    if (!is_string($user) || $user === '' || !is_string($pass)) {
        throw new RuntimeException('DB_USER / DB_PASS are not set (no fallback credentials in code)');
    }
    return new PDO('mysql:host=' . (getenv('DB_HOST') ?: 'db') . ';port=' . (getenv('DB_PORT') ?: '3306') . ';charset=utf8mb4', $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    ]);
}

connect()->exec("CREATE DATABASE `$testDb` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
putenv("AOI_DB_NAME=$testDb");   // db() in this process and in the test server use the throwaway database

$server = null;
$log    = (string)tempnam(sys_get_temp_dir(), 'aoi-test-boot-');
register_shutdown_function(static function () use (&$server, $testDb, $sessDir, $log): void {
    if (is_resource($server)) {
        proc_terminate($server);
        proc_close($server);
    }
    try {
        connect()->exec("DROP DATABASE IF EXISTS `$testDb`");
    } catch (Throwable $e) {
        echo 'cleanup: ' . $e->getMessage() . PHP_EOL;
    }
    foreach (['uq_code', 'uq_sheet_shelf'] as $idx) {
        @unlink(sys_get_temp_dir() . "/aoi-$testDb-$idx.flag");
    }
    @unlink($log);
    array_map('unlink', glob("$sessDir/*") ?: []);
    @rmdir($sessDir);
});

require_once $root . '/config/database.php';
require_once $root . '/includes/admin-auth.php';
require_once $root . '/includes/programs-data.php';

$passed = 0;
$failed = 0;

function check(string $label, bool $ok, string $detail = ''): void
{
    global $passed, $failed;
    $ok ? $passed++ : $failed++;
    echo ($ok ? '  PASS  ' : '  FAIL  ') . $label . PHP_EOL;
    if (!$ok && $detail !== '') {
        echo '        -> ' . mb_substr($detail, 0, 600) . PHP_EOL;
    }
}

/** One browser: keeps its PHPSESSID cookie */
final class WebClient
{
    public string $cookie = '';

    public function __construct(public string $base) {}

    public function request(string $method, string $path): array
    {
        $ctx = stream_context_create(['http' => [
            'method' => $method, 'header' => $this->cookie !== '' ? "Cookie: {$this->cookie}" : '',
            'ignore_errors' => true, 'follow_location' => 0, 'timeout' => 30,
        ]]);
        $body = (string)@file_get_contents($this->base . $path, false, $ctx);
        $head = $http_response_header ?? [];
        foreach ($head as $line) {
            if (preg_match('/^Set-Cookie:\s*(PHPSESSID=[^;]+)/i', $line, $m)) {
                $this->cookie = $m[1];
            }
        }
        $status = preg_match('#^HTTP/\S+ (\d{3})#', $head[0] ?? '', $m) ? (int)$m[1] : 0;
        return ['status' => $status, 'body' => $body, 'json' => json_decode($body, true), 'head' => $head];
    }

    public function get(string $path): array { return $this->request('GET', $path); }
}

echo "Bootstrap API tests · MySQL " . (getenv('DB_HOST') ?: 'db') . " · $testDb" . PHP_EOL;

try {
    $pdo  = db();                 // migrations + seeded topology in the throwaway database
    $topo = topology($pdo, true);
    $generalSheets = array_keys(zoneSheets(DEFAULT_ZONE));
    $someSheet     = $generalSheets[0] ?? '';

    $port = 18000 + random_int(0, 1999);
    $server = proc_open([PHP_BINARY, '-d', "session.save_path=$sessDir", '-S', "127.0.0.1:$port", '-t', $root],
        [0 => ['file', '/dev/null', 'r'], 1 => ['file', $log, 'a'], 2 => ['file', $log, 'a']], $pipes, $root, array_merge(getenv(), ['AOI_DB_NAME' => $testDb]));
    $base = '';
    for ($i = 0; $i < 50 && $base === ''; $i++) {
        $sock = @fsockopen('127.0.0.1', $port, $errno, $errstr, 0.2);
        if ($sock) {
            fclose($sock);
            $base = "http://127.0.0.1:$port";
        } else {
            usleep(100000);
        }
    }
    check('test server started', $base !== '');
    if ($base === '') {
        throw new RuntimeException('test server did not start');
    }

    $user = new WebClient($base);

    // ── page=board ─────────────────────────────
    $r    = $user->get('/api/bootstrap.php?page=board');
    $data = $r['json']['data'] ?? null;
    check('GET page=board → 200 + success=true + JSON content type',
        $r['status'] === 200 && ($r['json']['success'] ?? null) === true && preg_grep('#^Content-Type: application/json#i', $r['head']), $r['body']);
    $boardKeys = ['csrfToken', 'isAdmin', 'zone', 'sheet', 'nextCode', 'topology', 'defectLabels', 'otherNoClass', 'perPage'];
    $keys = is_array($data) ? array_keys($data) : [];
    sort($keys);
    $want = $boardKeys;
    sort($want);
    check('page=board: exactly the window.* keys of components/layout/scripts.php', $keys === $want, json_encode($keys));
    check('csrfToken: 32 hex chars (csrf())', is_string($data['csrfToken'] ?? null) && (bool)preg_match('/^[0-9a-f]{32}$/', $data['csrfToken']), (string)json_encode($data['csrfToken'] ?? null));
    $auth = $user->get('/api/admin_auth.php');
    check('csrfToken = the session token (same as api/admin_auth.php)', ($auth['json']['csrf'] ?? '') === ($data['csrfToken'] ?? 'x'));
    check('isAdmin=false when not signed in', ($data['isAdmin'] ?? null) === false);
    check('no zone/sheet → All Zones / ALL', ($data['zone'] ?? '') === ALL_ZONES && ($data['sheet'] ?? '') === 'ALL', json_encode([$data['zone'] ?? null, $data['sheet'] ?? null]));
    check('nextCode = nextNumberCode()', ($data['nextCode'] ?? null) === nextNumberCode($pdo), (string)json_encode($data['nextCode'] ?? null));
    check('topology = topologyForJs()', ($data['topology'] ?? null) === json_decode((string)json_encode(topologyForJs()), true));
    check('defectLabels = DEFECT_LABELS', ($data['defectLabels'] ?? null) === DEFECT_LABELS);
    check('otherNoClass = OTHER_NO_CLASS', ($data['otherNoClass'] ?? null) === OTHER_NO_CLASS);
    check('perPage = PER_PAGE', ($data['perPage'] ?? null) === PER_PAGE);

    // ── zone / sheet resolution (includes/request.php) ──
    $r = $user->get('/api/bootstrap.php?page=board&zone=NoSuchZone&sheet=NoSuchSheet');
    check('unknown zone → DEFAULT_ZONE, unknown sheet → ALL',
        ($r['json']['data']['zone'] ?? '') === DEFAULT_ZONE && ($r['json']['data']['sheet'] ?? '') === 'ALL', $r['body']);
    check('seeded General zone has sheets', $someSheet !== '');
    $r = $user->get('/api/bootstrap.php?page=board&zone=' . rawurlencode(DEFAULT_ZONE) . '&sheet=' . rawurlencode($someSheet));
    check("known zone + sheet kept ($someSheet)",
        ($r['json']['data']['zone'] ?? '') === DEFAULT_ZONE && ($r['json']['data']['sheet'] ?? '') === $someSheet, $r['body']);
    $r = $user->get('/api/bootstrap.php?page=board&zone=ALL&sheet=' . rawurlencode($someSheet));
    check('zone=ALL (All Zones) → sheet ALL', ($r['json']['data']['zone'] ?? '') === 'ALL' && ($r['json']['data']['sheet'] ?? '') === 'ALL', $r['body']);
    $r = $user->get('/api/bootstrap.php');
    check('no page parameter = page=board', array_key_exists('topology', $r['json']['data'] ?? []) && !array_key_exists('programStages', $r['json']['data'] ?? []), $r['body']);

    // ── page=programs ──────────────────────────
    $r    = $user->get('/api/bootstrap.php?page=programs');
    $data = $r['json']['data'] ?? null;
    $keys = is_array($data) ? array_keys($data) : [];
    sort($keys);
    $want = ['csrfToken', 'isAdmin', 'defectLabels', 'otherNoClass', 'perPage',
             'programStages', 'programMachines', 'programStageStatus', 'programSides', 'programOwners', 'programOperators'];
    sort($want);
    check('GET page=programs → 200, keys of components/programs/scripts.php (no zone/sheet/nextCode/topology)',
        $r['status'] === 200 && $keys === $want, json_encode($keys));
    check('programs: isAdmin=false, csrfToken set', ($data['isAdmin'] ?? null) === false && ($data['csrfToken'] ?? '') !== '');
    check('programStages = PROGRAM_STAGES', ($data['programStages'] ?? null) === json_decode((string)json_encode(PROGRAM_STAGES), true));
    check('programMachines = PROGRAM_MACHINES', ($data['programMachines'] ?? null) === json_decode((string)json_encode(PROGRAM_MACHINES), true));
    check('programStageStatus = PROGRAM_STAGE_STATUS', ($data['programStageStatus'] ?? null) === json_decode((string)json_encode(PROGRAM_STAGE_STATUS), true));
    check('programSides = PROGRAM_SIDES', ($data['programSides'] ?? null) === json_decode((string)json_encode(PROGRAM_SIDES), true));
    check('programOwners = fetchProgramOwners()', ($data['programOwners'] ?? null) === json_decode((string)json_encode(fetchProgramOwners($pdo)), true));
    check('programOperators = fetchProgramOperatorOptions()', ($data['programOperators'] ?? null) === json_decode((string)json_encode(fetchProgramOperatorOptions($pdo)), true));

    // ── errors ─────────────────────────────────
    $r = $user->get('/api/bootstrap.php?page=nope');
    check('unknown page → 400 + success=false', $r['status'] === 400 && ($r['json']['success'] ?? null) === false, $r['body']);
    $r = $user->request('POST', '/api/bootstrap.php');
    check('POST → 405 + success=false', $r['status'] === 405 && ($r['json']['success'] ?? null) === false, $r['body']);

    proc_terminate($server);
    proc_close($server);
    $server = null;
    $logText = (string)file_get_contents($log);
    check('no PHP warning/error in the server log', !preg_match('/PHP (Warning|Notice|Deprecated|Fatal error|Parse error)/', $logText), substr($logText, 0, 500));
} catch (Throwable $e) {
    check('no unexpected exception', false, get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
}

echo PHP_EOL . "Result: $passed passed, $failed failed" . PHP_EOL;
exit($failed === 0 ? 0 : 1);
