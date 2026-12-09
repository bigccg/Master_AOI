<?php
/**
 * Tests for api/export.php: the Export Station download / live preview that AOI serves from index.php
 * (?export=1 / ?export_preview=1, includes/export.php), with the query AOI's export-station.js builds.
 *   - CSV: attachment headers, BOM, header row, one row per board; Zone column for several zones
 *   - export_preview=1: JSON counts; format=xlsx: a ZIP (xlsx) attachment
 *   - neither export nor export_preview -> 400
 *   - when ../AOI/index.php is present: same headers (minus the timestamp) and body as AOI for the same query
 *
 * Throwaway database aoi_test_<run>_export only (dropped at the end); Master_AoI is never touched.
 * Needs DB_HOST / DB_PORT / DB_USER / DB_PASS with CREATE / DROP DATABASE (root in docker-compose).
 *
 *   docker exec php_app_web sh -c 'cd /var/www/html/master_aoi && php tests/export-api-test.php'
 */

declare(strict_types=1);

if (php_sapi_name() !== 'cli') {
    http_response_code(403);
    exit('CLI only');
}

$root    = dirname(__DIR__);
$aoiRoot = dirname($root) . '/AOI';   // reference app, read-only (only served from a test server)
$runId   = date('His') . bin2hex(random_bytes(2));
$testDb  = "aoi_test_{$runId}_export";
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
putenv("AOI_DB_NAME=$testDb");   // db() in this process and in the test servers use the throwaway database

$servers = [];
register_shutdown_function(static function () use (&$servers, $testDb, $sessDir): void {
    foreach ($servers as $s) {
        if (is_resource($s['proc'])) {
            proc_terminate($s['proc']);
            proc_close($s['proc']);
        }
        @unlink($s['log']);
    }
    try {
        connect()->exec("DROP DATABASE IF EXISTS `$testDb`");
    } catch (Throwable $e) {
        echo 'cleanup: ' . $e->getMessage() . PHP_EOL;
    }
    foreach (['uq_code', 'uq_sheet_shelf'] as $idx) {
        @unlink(sys_get_temp_dir() . "/aoi-$testDb-$idx.flag");
    }
    array_map('unlink', glob("$sessDir/*") ?: []);
    @rmdir($sessDir);
});

require_once $root . '/config/database.php';
require_once $root . '/includes/admin-auth.php';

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

/** PHP built-in server serving $docRoot (optional router); returns its base URL ('' when it did not start) */
function startServer(string $name, string $docRoot, ?string $router = null): string
{
    global $sessDir, $servers, $testDb;
    $port = 18000 + random_int(0, 1999);
    $log  = (string)tempnam(sys_get_temp_dir(), "aoi-test-$name-");
    $cmd  = [PHP_BINARY, '-d', "session.save_path=$sessDir", '-S', "127.0.0.1:$port", '-t', $docRoot];
    if ($router !== null) {
        $cmd[] = $router;
    }
    $proc = proc_open($cmd, [0 => ['file', '/dev/null', 'r'], 1 => ['file', $log, 'a'], 2 => ['file', $log, 'a']],
        $pipes, $docRoot, array_merge(getenv(), ['AOI_DB_NAME' => $testDb]));
    $servers[$name] = ['proc' => $proc, 'log' => $log];
    for ($i = 0; $i < 50; $i++) {
        $sock = @fsockopen('127.0.0.1', $port, $errno, $errstr, 0.2);
        if ($sock) {
            fclose($sock);
            return "http://127.0.0.1:$port";
        }
        usleep(100000);
    }
    return '';
}

function get(string $url): array
{
    $ctx  = stream_context_create(['http' => ['method' => 'GET', 'ignore_errors' => true, 'follow_location' => 0, 'timeout' => 30]]);
    $body = (string)@file_get_contents($url, false, $ctx);
    $head = $http_response_header ?? [];
    $headers = [];
    foreach (array_slice($head, 1) as $line) {
        [$k, $v] = array_pad(explode(':', $line, 2), 2, '');
        $headers[strtolower(trim($k))] = trim($v);
    }
    $status = preg_match('#^HTTP/\S+ (\d{3})#', $head[0] ?? '', $m) ? (int)$m[1] : 0;
    return ['status' => $status, 'body' => $body, 'headers' => $headers, 'json' => json_decode($body, true)];
}

/** CSV body (after the BOM) -> rows */
function csvRows(string $body): array
{
    $body = str_starts_with($body, "\xEF\xBB\xBF") ? substr($body, 3) : $body;
    $rows = [];
    foreach (preg_split('/\r?\n/', rtrim($body, "\r\n")) as $line) {
        $rows[] = str_getcsv($line);
    }
    return $rows;
}

/** The query AOI's export-station.js (buildExportStationQueryParams) builds */
function stationQuery(bool $preview, array $over = []): string
{
    $p = $preview ? ['export_preview' => '1'] : ['export' => '1', 'format' => 'csv', 'include_tables' => 'both'];
    $p += ['zones' => 'ALL', 'sheets' => 'ALL', 'year' => 'ALL', 'months' => 'ALL', 'other_mode' => 'ALL', 'status_mode' => 'ALL'];
    return http_build_query(array_merge($p, $over));
}

echo "Export API tests · MySQL " . (getenv('DB_HOST') ?: 'db') . " · $testDb" . PHP_EOL;

try {
    $pdo    = db();
    topology($pdo, true);
    $sheets = array_keys(zoneSheets(DEFAULT_ZONE));
    check('seeded General zone has at least 2 sheets', count($sheets) >= 2, json_encode($sheets));
    $boards = [[$sheets[0], 1, 'G', ''], [$sheets[0], 2, 'D', '1,5'], [$sheets[1], 1, 'G', '']];
    foreach ($boards as [$sh, $n, $st, $def]) {
        $res = saveBoardRecord($pdo, [
            'id' => 0, 'zone' => DEFAULT_ZONE, 'sheet' => $sh, 'shelf' => shelfPrefix($sh) . $n, 'product' => 'TEST-EXPORT',
            'side' => 'F-Side', 'board_type' => 'ES3261A', 'board_status' => $st, 'pcs' => '', 'defects' => $def,
        ]);
        check("seed board $sh #$n ($st)", ($res['success'] ?? false) === true, json_encode($res, JSON_UNESCAPED_UNICODE));
    }

    $base = startServer('master', $root);
    check('test server started', $base !== '');
    if ($base === '') {
        throw new RuntimeException('test server did not start');
    }

    // ── CSV, one zone ──────────────────────────
    $r = get("$base/api/export.php?" . stationQuery(false, ['zones' => DEFAULT_ZONE]));
    check('CSV: 200 + text/csv', $r['status'] === 200 && str_starts_with($r['headers']['content-type'] ?? '', 'text/csv'), $r['status'] . ' ' . json_encode($r['headers']));
    check('CSV: attachment aoi_General_ALL_<timestamp>.csv',
        (bool)preg_match('/^attachment; filename="aoi_' . DEFAULT_ZONE . '_ALL_\d{8}_\d{6}\.csv"$/', $r['headers']['content-disposition'] ?? ''), $r['headers']['content-disposition'] ?? '');
    check('CSV: starts with the UTF-8 BOM', str_starts_with($r['body'], "\xEF\xBB\xBF"));
    $rows = csvRows($r['body']);
    check('CSV: header row', ($rows[0] ?? []) === ['Number Code', 'Shelf', 'Product Model', 'Side', 'Board Type', 'Status', 'PCS P/D', 'Magazine / Slot', 'Created At'], json_encode($rows[0] ?? []));
    check('CSV: one row per board (3)', count($rows) - 1 === count($boards), (string)(count($rows) - 1));
    check('CSV: rows carry the saved boards', array_count_values(array_column(array_slice($rows, 1), 2)) === ['TEST-EXPORT' => 3], json_encode($rows));

    // ── CSV, all zones: Zone column ─────────────
    $r    = get("$base/api/export.php?" . stationQuery(false));
    $rows = csvRows($r['body']);
    check('CSV zones=ALL: Zone column first + 3 rows', ($rows[0][0] ?? '') === 'Zone' && count($rows) - 1 === 3 && ($rows[1][0] ?? '') === DEFAULT_ZONE, json_encode($rows));

    // ── preview + xlsx ─────────────────────────
    $r = get("$base/api/export.php?" . stationQuery(true));
    check('export_preview=1: JSON success, total_boards=3, cnt_g=2, cnt_d=1',
        ($r['json']['success'] ?? null) === true && ($r['json']['total_boards'] ?? null) === 3 && ($r['json']['cnt_g'] ?? null) === 2 && ($r['json']['cnt_d'] ?? null) === 1, $r['body']);
    $r = get("$base/api/export.php?" . stationQuery(false, ['format' => 'xlsx']));
    check('format=xlsx: spreadsheet attachment, ZIP bytes',
        $r['status'] === 200 && str_starts_with($r['headers']['content-type'] ?? '', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        && str_starts_with($r['body'], "PK\x03\x04") && (bool)preg_match('/filename="AOI_Export_ALL_ZONES_\d{8}_\d{6}\.xlsx"/', $r['headers']['content-disposition'] ?? ''),
        json_encode($r['headers']));

    // ── errors ─────────────────────────────────
    $r = get("$base/api/export.php");
    check('no export / export_preview → 400 + success=false', $r['status'] === 400 && ($r['json']['success'] ?? null) === false, $r['body']);
    $r = get("$base/api/export.php?action=import_template");
    check('import_template is gone (no Import Station) → 400', $r['status'] === 400, $r['status'] . ' ' . substr($r['body'], 0, 200));

    // ── same file as AOI index.php ─────────────
    if (is_file("$aoiRoot/index.php")) {
        $aoi = startServer('aoi', $aoiRoot, "$aoiRoot/index.php");
        check('AOI reference server started', $aoi !== '');
        // the file name and the preview summary carry the request time: compare everything else
        $norm = static fn(string $s): string => (string)preg_replace(['/_\d{8}_\d{6}\./', '/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/'], ['_<ts>.', '<now>'], $s);
        foreach (['csv one zone' => stationQuery(false, ['zones' => DEFAULT_ZONE]), 'csv all zones' => stationQuery(false),
                  'csv sheet + status' => stationQuery(false, ['zones' => DEFAULT_ZONE, 'sheets' => $sheets[0], 'status_mode' => 'D']),
                  'preview' => stationQuery(true)] as $label => $query) {
            $mine = get("$base/api/export.php?$query");
            $ref  = get("$aoi/index.php?$query");
            check("same as AOI index.php ($label): status, content-type, disposition, body",
                $mine['status'] === $ref['status']
                && ($mine['headers']['content-type'] ?? '') === ($ref['headers']['content-type'] ?? '')
                && $norm($mine['headers']['content-disposition'] ?? '') === $norm($ref['headers']['content-disposition'] ?? '')
                && $norm($mine['body']) === $norm($ref['body']),
                json_encode([$mine['headers'], $ref['headers'], substr($mine['body'], 0, 200), substr($ref['body'], 0, 200)], JSON_UNESCAPED_UNICODE));
        }
    } else {
        echo "  INFO  ../AOI not present: AOI byte comparison skipped" . PHP_EOL;
    }

    foreach ($servers as $name => $s) {
        proc_terminate($s['proc']);
        proc_close($s['proc']);
        $logText = (string)file_get_contents($s['log']);
        @unlink($s['log']);
        check("no PHP warning/error in the $name server log", !preg_match('/PHP (Warning|Notice|Deprecated|Fatal error|Parse error)/', $logText), substr($logText, 0, 500));
    }
    $servers = [];
} catch (Throwable $e) {
    check('no unexpected exception', false, get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
}

echo PHP_EOL . "Result: $passed passed, $failed failed" . PHP_EOL;
exit($failed === 0 ? 0 : 1);
