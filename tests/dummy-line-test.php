<?php
/**
 * Tests for the Dummy data line (Master Dummy page): ?line=dummy switches the board tables to dummy_*.
 *   - runMigrations creates dummy_boards / dummy_zones / dummy_sheets / dummy_sheet_magazines / dummy_topology_audit
 *     with the same columns and indexes as the AOI tables, and seeds the Dummy topology like AOI's
 *   - line=dummy saves / reads / lists / deletes in dummy_boards and never touches boards (and the other way round)
 *   - Dummy Number Code: DUM-P1-YY-MM-001 even when AOI already used codes this month; own running number
 *   - Dummy topology is separate (a zone added in dummy_zones does not show on AOI)
 *   - no line / an unknown value (or "Dummy") -> aoi
 *   - an Dummy save never writes aoi_programs
 *   - Add Magazine with line=dummy writes dummy_sheet_magazines only
 *   - Zone & Shelf manager (api/topology.php) with line=dummy reads and writes dummy_zones / dummy_sheets /
 *     dummy_topology_audit and counts dummy_boards; without line it stays on the AOI tables
 *
 * Throwaway database aoi_test_<run>_dummy only (dropped at the end); Master_AoI is never touched.
 * Needs DB_HOST / DB_PORT / DB_USER / DB_PASS with CREATE / DROP DATABASE (root in docker-compose).
 *
 *   docker exec php_app_web sh -c 'cd /var/www/html/master_aoi && php tests/dummy-line-test.php'
 */

declare(strict_types=1);

if (php_sapi_name() !== 'cli') {
    http_response_code(403);
    exit('CLI only');
}

$root    = dirname(__DIR__);
$runId   = date('His') . bin2hex(random_bytes(2));
$testDb  = "aoi_test_{$runId}_dummy";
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
$log    = (string)tempnam(sys_get_temp_dir(), 'aoi-test-spi-');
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
    foreach (['uq_code', 'uq_sheet_shelf', 'dummy_uq_code', 'dummy_uq_sheet_shelf'] as $idx) {
        @unlink(sys_get_temp_dir() . "/aoi-$testDb-$idx.flag");
    }
    @unlink($log);
    array_map('unlink', glob("$sessDir/*") ?: []);
    @rmdir($sessDir);
});

require_once __DIR__ . '/require-test-db.php';
require_once $root . '/config/database.php';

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

    public function request(string $method, string $path, ?array $form = null, ?string $json = null): array
    {
        $headers = $this->cookie !== '' ? ["Cookie: {$this->cookie}"] : [];
        $content = null;
        if ($form !== null) {
            $headers[] = 'Content-Type: application/x-www-form-urlencoded';
            $content   = http_build_query($form);
        } elseif ($json !== null) {
            $headers[] = 'Content-Type: application/json';
            $content   = $json;
        }
        $opts = ['method' => $method, 'header' => implode("\r\n", $headers), 'ignore_errors' => true, 'follow_location' => 0, 'timeout' => 30];
        if ($content !== null) {
            $opts['content'] = $content;
        }
        $body = (string)@file_get_contents($this->base . $path, false, stream_context_create(['http' => $opts]));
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
    public function post(string $path, array $form): array { return $this->request('POST', $path, $form); }
    public function postJson(string $path, array $data): array { return $this->request('POST', $path, null, (string)json_encode($data)); }
}

/** Column definitions of a table, comparable between boards and dummy_boards */
function columnsOf(PDO $pdo, string $table): array
{
    $st = $pdo->prepare('SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, COLLATION_NAME, EXTRA
                         FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION');
    $st->execute([$table]);
    return $st->fetchAll(PDO::FETCH_ASSOC);
}

/** Index name => [non_unique, columns] */
function indexesOf(PDO $pdo, string $table): array
{
    $st = $pdo->prepare('SELECT INDEX_NAME, NON_UNIQUE, COLUMN_NAME FROM information_schema.STATISTICS
                         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY INDEX_NAME, SEQ_IN_INDEX');
    $st->execute([$table]);
    $out = [];
    foreach ($st as $r) {
        $out[$r['INDEX_NAME']]['unique'] = (int)$r['NON_UNIQUE'] === 0;
        $out[$r['INDEX_NAME']]['cols'][] = $r['COLUMN_NAME'];
    }
    ksort($out);
    return $out;
}

function countWhere(PDO $pdo, string $table, string $where = '1 = 1', array $params = []): int
{
    $st = $pdo->prepare("SELECT COUNT(*) FROM `$table` WHERE $where");
    $st->execute($params);
    return (int)$st->fetchColumn();
}

echo "Dummy data line tests · MySQL " . (getenv('DB_HOST') ?: 'db') . " · $testDb" . PHP_EOL;

try {
    $pdo = db();   // migrations + seeded topology in the throwaway database

    // ── schema ─────────────────────────────────
    foreach (['boards', 'zones', 'sheets', 'sheet_magazines', 'topology_audit'] as $base) {
        $cols = columnsOf($pdo, $base);
        $spi  = columnsOf($pdo, "dummy_$base");
        check("dummy_$base exists with the same columns as $base", $spi !== [] && $spi === $cols, json_encode([$cols, $spi]));
        $idx    = indexesOf($pdo, $base);
        $spiIdx = indexesOf($pdo, "dummy_$base");
        check("dummy_$base has the same indexes as $base", $spiIdx === $idx, json_encode([$idx, $spiIdx]));
    }

    $aoiZones = $pdo->query('SELECT zone_key, label, short_label, sort_order, is_active FROM zones ORDER BY zone_key')->fetchAll(PDO::FETCH_ASSOC);
    $spiZones = $pdo->query('SELECT zone_key, label, short_label, sort_order, is_active FROM dummy_zones ORDER BY zone_key')->fetchAll(PDO::FETCH_ASSOC);
    check('dummy_zones seeded with the same default zones as AOI', $aoiZones !== [] && $spiZones === $aoiZones, json_encode($spiZones));
    $aoiSheets = $pdo->query('SELECT sheet_key, zone_key, label, shelf_prefix, dot_color, sort_order FROM sheets ORDER BY sheet_key')->fetchAll(PDO::FETCH_ASSOC);
    $spiSheets = $pdo->query('SELECT sheet_key, zone_key, label, shelf_prefix, dot_color, sort_order FROM dummy_sheets ORDER BY sheet_key')->fetchAll(PDO::FETCH_ASSOC);
    check('dummy_sheets seeded with the same default sheets as AOI', $aoiSheets !== [] && $spiSheets === $aoiSheets);

    runMigrations($pdo);
    check('runMigrations() again: Dummy topology not re-seeded', countWhere($pdo, 'dummy_zones') === count($spiZones) && countWhere($pdo, 'dummy_sheets') === count($spiSheets));

    // ── helpers in a request without line (CLI) ──
    check('dataLine() without line = aoi', dataLine() === 'aoi');
    check("tbl('boards') = boards on aoi", tbl('boards') === 'boards');
    check("tbl('aoi_programs') never changes", tbl('aoi_programs') === 'aoi_programs');

    $sheetRow = $pdo->query("SELECT sheet_key, zone_key, shelf_prefix FROM sheets WHERE zone_key = " . $pdo->quote(DEFAULT_ZONE) . ' AND is_active = 1 ORDER BY sort_order LIMIT 1')->fetch(PDO::FETCH_ASSOC);
    $sheet  = (string)$sheetRow['sheet_key'];
    $prefix = (string)$sheetRow['shelf_prefix'];
    $zone   = DEFAULT_ZONE;
    $ym     = (new DateTimeImmutable('now', new DateTimeZone(CODE_TZ)))->format('y-m');

    // Administrator for the topology checks: a temp config with a known password (AOI_ADMIN_CONFIG,
    // inherited by the test server), never config/admin.php
    $adminPass = 'Spi-' . bin2hex(random_bytes(6));
    $adminCfg  = (string)tempnam(sys_get_temp_dir(), 'aoi-admin-cfg-');
    file_put_contents($adminCfg, "<?php return ['admin_password' => '$adminPass', 'allowed_ips' => [], 'mode' => 'password_only'];\n");
    putenv("AOI_ADMIN_CONFIG=$adminCfg");
    register_shutdown_function(static fn () => @unlink($adminCfg));

    // ── test server ────────────────────────────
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
    $boot = $user->get('/api/bootstrap.php?page=board');
    $csrf = (string)($boot['json']['data']['csrfToken'] ?? '');
    check('bootstrap (aoi) answers with a token', $csrf !== '', $boot['body']);

    $boardForm = static fn(string $shelf, string $product, string $status = 'G', string $defects = ''): array => [
        'csrf' => $csrf, 'zone' => $zone, 'sheet' => $sheet, 'shelf' => $shelf, 'product' => $product,
        'side' => 'F-Side', 'board_type' => BOARD_TYPES[0], 'board_status' => $status, 'pcs' => '', 'defects' => $defects,
    ];

    // ── AOI save first: AOI uses this month's code 001 ──
    $r = $user->post('/api/save.php', $boardForm("{$prefix}1", 'AOIPROD-1'));
    check('AOI save (no line) → success, AOI-P1 code 001', ($r['json']['success'] ?? false) === true && ($r['json']['code'] ?? '') === "AOI-P1-$ym-001", $r['body']);
    $aoiId = (int)($r['json']['id'] ?? 0);
    check('AOI save wrote boards, not dummy_boards', countWhere($pdo, 'boards') === 1 && countWhere($pdo, 'dummy_boards') === 0);

    // ── Dummy bootstrap + Number Code ────────────
    $r = $user->get('/api/bootstrap.php?page=board&line=dummy');
    check('bootstrap line=dummy: nextCode DUM-P1-YY-MM-001 although AOI used 001', ($r['json']['data']['nextCode'] ?? '') === "DUM-P1-$ym-001", $r['body']);
    $r = $user->get('/api/bootstrap.php?page=board');
    check('bootstrap without line: nextCode AOI-P1-YY-MM-002', ($r['json']['data']['nextCode'] ?? '') === "AOI-P1-$ym-002", $r['body']);

    // ── Dummy save (D board: would create an aoi_programs row on AOI) ──
    $progBefore = countWhere($pdo, 'aoi_programs');
    $r = $user->post('/api/save.php?line=dummy', $boardForm("{$prefix}1", 'DummyPROD-1', 'D', '1'));
    check('Dummy save → success, code DUM-P1-YY-MM-001', ($r['json']['success'] ?? false) === true && ($r['json']['code'] ?? '') === "DUM-P1-$ym-001", $r['body']);
    $spiId = (int)($r['json']['id'] ?? 0);
    check('Dummy save wrote dummy_boards only (same shelf as the AOI board: no clash)',
        countWhere($pdo, 'dummy_boards', 'code = ?', ["DUM-P1-$ym-001"]) === 1 && countWhere($pdo, 'boards') === 1);
    check('Dummy save (D, F-Side) wrote no aoi_programs row', countWhere($pdo, 'aoi_programs') === $progBefore
        && countWhere($pdo, 'aoi_programs', 'product_model = ?', ['DummyPROD-1']) === 0);
    $user->get('/api/bootstrap.php?page=board&line=dummy');   // runMigrations -> syncProgramsFromMasterBoards on the next request
    check('next request: still no aoi_programs row for the Dummy board', countWhere($pdo, 'aoi_programs', 'product_model = ?', ['DummyPROD-1']) === 0);

    $r = $user->post('/api/save.php?line=dummy', $boardForm("{$prefix}2", 'DummyPROD-2'));
    check('second Dummy save → DUM-P1-YY-MM-002 (own running number)', ($r['json']['code'] ?? '') === "DUM-P1-$ym-002", $r['body']);
    $r = $user->post('/api/save.php', $boardForm("{$prefix}2", 'AOIPROD-2'));
    check('next AOI save → AOI-P1-YY-MM-002 (Dummy codes do not count)', ($r['json']['code'] ?? '') === "AOI-P1-$ym-002", $r['body']);

    // edit with a wrong prefix: AOI's message with the line's prefix
    $r = $user->post('/api/save.php?line=dummy', ['id' => $spiId, 'code' => "AOI-P1-$ym-050"] + $boardForm("{$prefix}1", 'DummyPROD-1', 'D', '1'));
    $err = (string)($r['json']['errors'][0] ?? '');
    check('Dummy edit with an AOI-P1 code → 422, format DUM-P1-YY-MM-000',
        $r['status'] === 422 && str_contains($err, 'DUM-P1-YY-MM-000') && !str_contains($err, 'AOI-P1'), $r['body']);

    // ── read side ──────────────────────────────
    $r = $user->get("/api/get.php?line=dummy&id=$spiId");
    check('get.php line=dummy → the Dummy board', ($r['json']['data']['code'] ?? '') === "DUM-P1-$ym-001", $r['body']);
    $r = $user->get("/api/get.php?id=$aoiId");
    check('get.php without line → the AOI board', ($r['json']['data']['code'] ?? '') === "AOI-P1-$ym-001", $r['body']);

    $r = $user->get('/api/boards.php?line=dummy&zone=' . rawurlencode($zone) . '&sheet=ALL&limit=all');
    $codes = array_map(static fn($row) => (string)($row[0] ?? ''), $r['json']['data'] ?? []);   // rows are arrays, Number Code first
    sort($codes);
    check('boards.php line=dummy lists the Dummy boards only', $codes === ["DUM-P1-$ym-001", "DUM-P1-$ym-002"], $r['body']);
    $r = $user->get('/api/boards.php?zone=' . rawurlencode($zone) . '&sheet=ALL&limit=all');
    $codes = array_map(static fn($row) => (string)($row[0] ?? ''), $r['json']['data'] ?? []);   // rows are arrays, Number Code first
    sort($codes);
    check('boards.php without line lists the AOI boards only', $codes === ["AOI-P1-$ym-001", "AOI-P1-$ym-002"], $r['body']);

    $r = $user->get('/api/sheet_data.php?line=dummy&zone=' . rawurlencode($zone) . '&sheet=' . rawurlencode($sheet));
    $kpi = $r['json']['data']['kpi'] ?? [];
    check('sheet_data.php line=dummy counts the Dummy boards (1 G, 1 D)', ($kpi['total'] ?? null) === 2 && ($kpi['g'] ?? null) === 1 && ($kpi['d'] ?? null) === 1, $r['body']);
    $r = $user->get('/api/sheet_data.php?line=dummy&zone=' . rawurlencode($zone) . '&sheet=ALL');
    check('sheet_data.php line=dummy nextCode = DUM-P1-YY-MM-003', ($r['json']['data']['next_code'] ?? $r['json']['data']['nextCode'] ?? '') === "DUM-P1-$ym-003", $r['body']);

    // ── delete ─────────────────────────────────
    $r = $user->postJson("/api/delete.php?line=dummy", ['id' => $spiId, 'csrf' => $csrf]);
    check('delete.php line=dummy → success', ($r['json']['success'] ?? false) === true, $r['body']);
    check('delete removed the Dummy board, the AOI boards stay', countWhere($pdo, 'dummy_boards') === 1 && countWhere($pdo, 'boards') === 2);
    $r = $user->postJson('/api/delete.php?line=dummy', ['id' => $aoiId, 'csrf' => $csrf]);
    check('delete.php line=dummy with the AOI id → 404, the AOI board stays', $r['status'] === 404 && countWhere($pdo, 'boards', 'id = ?', [$aoiId]) === 1, $r['body']);

    // ── topology is separate ───────────────────
    $pdo->prepare('INSERT INTO dummy_zones (zone_key, label, short_label, sort_order, is_active, created_at) VALUES (?, ?, ?, 999, 1, NOW())')
        ->execute(['DummyONLY', 'Dummy Only Zone', 'DummyONLY']);
    $r = $user->get('/api/bootstrap.php?page=board&line=dummy');
    check('zone added to dummy_zones shows on Dummy', in_array('DummyONLY', $r['json']['data']['topology']['zoneOrder'] ?? [], true), $r['body']);
    $r = $user->get('/api/bootstrap.php?page=board');
    check('… and not on AOI', !in_array('DummyONLY', $r['json']['data']['topology']['zoneOrder'] ?? [], true));
    $r = $user->get('/api/bootstrap.php?page=board&line=Dummy');
    check('line=Dummy (not exactly "spi") → aoi', !in_array('DummyONLY', $r['json']['data']['topology']['zoneOrder'] ?? [], true)
        && str_starts_with((string)($r['json']['data']['nextCode'] ?? ''), 'AOI-P1-'), $r['body']);
    $r = $user->get('/api/bootstrap.php?page=board&line=xyz');
    check('line=xyz → aoi', str_starts_with((string)($r['json']['data']['nextCode'] ?? ''), 'AOI-P1-'), $r['body']);
    $r = $user->get('/api/bootstrap.php?page=board&line=dummy&zone=DummyONLY');
    check('bootstrap line=dummy zone=DummyONLY keeps the Dummy-only zone', ($r['json']['data']['zone'] ?? '') === 'DummyONLY', $r['body']);

    // ── Add Magazine ───────────────────────────
    $ins = $pdo->prepare('INSERT INTO dummy_boards (zone, sheet, code, shelf, shelf_no, mag_slot, product, side, board_type, status, pcs_status, defects, created_at)
                          VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, "", "", NOW())');
    $pdo->exec('DELETE FROM dummy_boards');
    for ($n = 1; $n <= MAGAZINE_SIZE; $n++) {
        $ins->execute([$zone, $sheet, sprintf('DUM-P1-00-01-%03d', $n), $prefix . $n, $n, 'FILL', 'F-Side', BOARD_TYPES[0], 'G']);
    }
    $r = $user->post('/api/magazine.php?line=dummy', ['csrf' => $csrf, 'zone' => $zone, 'sheet' => $sheet, 'magazines' => 1]);
    check('magazine.php line=dummy (Dummy sheet full) → 2 Magazines', ($r['json']['success'] ?? false) === true && ($r['json']['magazines'] ?? 0) === 2, $r['body']);
    check('Add Magazine wrote dummy_sheet_magazines, not sheet_magazines',
        countWhere($pdo, 'dummy_sheet_magazines', 'sheet = ? AND magazines = 2', [$sheet]) === 1 && countWhere($pdo, 'sheet_magazines') === 0);
    $r = $user->post('/api/magazine.php', ['csrf' => $csrf, 'zone' => $zone, 'sheet' => $sheet, 'magazines' => 1]);
    check('magazine.php without line: AOI sheet has free shelves → refused', ($r['json']['success'] ?? true) === false && $r['status'] === 400, $r['body']);

    // ── Zone & Shelf manager on the Dummy line ───
    $admin = new WebClient($base);
    $aBoot = $admin->get('/api/bootstrap.php?page=board');
    $aCsrf = (string)($aBoot['json']['data']['csrfToken'] ?? '');
    $r = $admin->postJson('/api/admin_auth.php', ['csrf' => $aCsrf, 'action' => 'login', 'password' => $adminPass]);
    $aCsrf = (string)($r['json']['csrf'] ?? $aCsrf);
    check('administrator signs in (temp config)', ($r['json']['success'] ?? false) === true, $r['body']);
    $r = $admin->get('/api/topology.php?line=dummy');
    $spiZoneKeys = array_column($r['json']['data']['zones'] ?? [], 'key');
    check('topology.php line=dummy lists the Dummy-only zone', in_array('DummyONLY', $spiZoneKeys, true), $r['body']);
    $spiSheetRow = null;
    foreach ($r['json']['data']['zones'] ?? [] as $z) {
        foreach ($z['sheets'] as $sh) {
            if ($sh['key'] === $sheet) $spiSheetRow = $sh;
        }
    }
    check('topology.php line=dummy counts dummy_boards (the full Dummy sheet)', ($spiSheetRow['records'] ?? null) === MAGAZINE_SIZE, json_encode($spiSheetRow));
    $r = $admin->get('/api/topology.php');
    check('topology.php without line: no Dummy-only zone', !in_array('DummyONLY', array_column($r['json']['data']['zones'] ?? [], 'key'), true), $r['body']);
    $auditBefore = countWhere($pdo, 'topology_audit');
    $r = $admin->postJson('/api/topology.php?line=dummy', ['csrf' => $aCsrf, 'action' => 'sheet_create', 'zone_key' => 'DummyONLY',
        'sheet_key' => 'SpiShelf_1', 'label' => 'Dummy Shelf 1', 'shelf_prefix' => 'SQ', 'dot_color' => 'bg-sky-500']);
    check('sheet_create line=dummy → success', ($r['json']['success'] ?? false) === true, $r['body']);
    check('… written to dummy_sheets, not sheets', countWhere($pdo, 'dummy_sheets', 'sheet_key = ?', ['SpiShelf_1']) === 1
        && countWhere($pdo, 'sheets', 'sheet_key = ?', ['SpiShelf_1']) === 0);
    check('… audited in dummy_topology_audit, not topology_audit', countWhere($pdo, 'dummy_topology_audit', 'entity_key = ?', ['SpiShelf_1']) === 1
        && countWhere($pdo, 'topology_audit') === $auditBefore);
    check('… the response topology is the Dummy one', isset($r['json']['topology']['sheets']['SpiShelf_1']), $r['body']);
    $r = $admin->postJson('/api/topology.php?line=dummy', ['csrf' => $aCsrf, 'action' => 'sheet_delete', 'sheet_key' => 'SpiShelf_1']);
    check('sheet_delete line=dummy removes it from dummy_sheets', ($r['json']['success'] ?? false) === true
        && countWhere($pdo, 'dummy_sheets', 'sheet_key = ?', ['SpiShelf_1']) === 0, $r['body']);

    proc_terminate($server);
    proc_close($server);
    $server = null;
    $logText = (string)file_get_contents($log);
    check('no PHP warning/error in the server log', !preg_match('/PHP (Warning|Notice|Deprecated|Fatal error|Parse error)/', $logText), substr($logText, 0, 500));
} catch (Throwable $e) {
    check('no exception', false, get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
}

echo PHP_EOL . "Result: $passed passed, $failed failed" . PHP_EOL;
exit($failed === 0 ? 0 : 1);
