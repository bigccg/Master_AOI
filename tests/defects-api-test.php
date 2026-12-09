<?php
/**
 * Tests for api/defects.php (Defect Matrix ticks): add / remove one defect code, set / remove Other + remark,
 * the D / G+D rules, the confirm before a board becomes G, CSRF, and SPI / Dummy refused (no defects there).
 *   - runMigrations creates spi_boards / spi_zones / spi_sheets / spi_sheet_magazines / spi_topology_audit
 *     with the same columns and indexes as the AOI tables, and seeds the SPI topology like AOI's
 *   - line=spi saves / reads / lists / deletes in spi_boards and never touches boards (and the other way round)
 *   - SPI Number Code: SPI-P1-YY-MM-001 even when AOI already used codes this month; own running number
 *   - SPI topology is separate (a zone added in spi_zones does not show on AOI)
 *   - no line / an unknown value (or "SPI") -> aoi
 *   - an SPI save never writes aoi_programs
 *   - Add Magazine with line=spi writes spi_sheet_magazines only
 *   - Zone & Shelf manager (api/topology.php) with line=spi reads and writes spi_zones / spi_sheets /
 *     spi_topology_audit and counts spi_boards; without line it stays on the AOI tables
 *
 * Throwaway database aoi_test_<run>_spi only (dropped at the end); Master_AoI is never touched.
 * Needs DB_HOST / DB_PORT / DB_USER / DB_PASS with CREATE / DROP DATABASE (root in docker-compose).
 *
 *   docker exec php_app_web sh -c 'cd /var/www/html/master_aoi && php tests/defects-api-test.php'
 */

declare(strict_types=1);

if (php_sapi_name() !== 'cli') {
    http_response_code(403);
    exit('CLI only');
}

$root    = dirname(__DIR__);
$runId   = date('His') . bin2hex(random_bytes(2));
$testDb  = "aoi_test_{$runId}_defects";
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
$log    = (string)tempnam(sys_get_temp_dir(), 'aoi-test-defects-');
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
    foreach (['uq_code', 'uq_sheet_shelf', 'spi_uq_code', 'spi_uq_sheet_shelf'] as $idx) {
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

/** Column definitions of a table, comparable between boards and spi_boards */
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

echo "Defects API tests · MySQL " . (getenv('DB_HOST') ?: 'db') . " · $testDb" . PHP_EOL;

try {
    $pdo = db();
    $sheetRow = $pdo->query("SELECT sheet_key, shelf_prefix FROM sheets WHERE zone_key = " . $pdo->quote(DEFAULT_ZONE) . ' AND is_active = 1 ORDER BY sort_order LIMIT 1')->fetch();
    $sheet  = (string)$sheetRow['sheet_key'];
    $prefix = (string)$sheetRow['shelf_prefix'];
    $zone   = DEFAULT_ZONE;

    $port = 18000 + random_int(0, 1999);
    $server = proc_open([PHP_BINARY, '-d', "session.save_path=$sessDir", '-S', "127.0.0.1:$port", '-t', $root],
        [0 => ['file', '/dev/null', 'r'], 1 => ['file', $log, 'a'], 2 => ['file', $log, 'a']], $pipes, $root, array_merge(getenv(), ['AOI_DB_NAME' => $testDb]));
    $base = '';
    for ($i = 0; $i < 50 && $base === ''; $i++) {
        $sock = @fsockopen('127.0.0.1', $port, $errno, $errstr, 0.2);
        if ($sock) { fclose($sock); $base = "http://127.0.0.1:$port"; } else { usleep(100000); }
    }
    check('test server started', $base !== '');
    if ($base === '') { throw new RuntimeException('test server did not start'); }

    $user = new WebClient($base);
    $csrf = (string)($user->get('/api/bootstrap.php?page=board')['json']['data']['csrfToken'] ?? '');
    check('token', $csrf !== '');
    $form = static fn(string $shelf, string $status, string $defects): array => [
        'csrf' => $csrf, 'zone' => $zone, 'sheet' => $sheet, 'shelf' => $shelf, 'product' => 'P-1',
        'side' => 'F-Side', 'board_type' => BOARD_TYPES[0], 'board_status' => $status, 'pcs' => '', 'defects' => $defects,
    ];
    $save = static function (string $q, array $f) use ($user): int { $r = $user->post("/api/save.php$q", $f); return (int)($r['json']['id'] ?? 0); };
    $defectsOf = static fn(string $table, int $id): string => (string)$pdo->query("SELECT defects FROM $table WHERE id = $id")->fetchColumn();

    $statusOf = static fn(int $id): string => (string)$pdo->query("SELECT status FROM boards WHERE id = $id")->fetchColumn();
    $d  = $save('', $form("{$prefix}1", 'D', '1,5'));
    $gd = $save('', $form("{$prefix}2", 'GD', '2,OTHER:scratch'));
    $g  = $save('', $form("{$prefix}3", 'G', ''));
    check('boards saved', $d > 0 && $gd > 0 && $g > 0);

    $post = static fn(array $b, string $q = '') => $user->postJson("/api/defects.php$q", $b + ['csrf' => $csrf]);

    $r = $post(['id' => $d, 'code' => 7, 'on' => true]);
    check('add code 7 → success, sorted 1,5,7', ($r['json']['success'] ?? false) === true && $defectsOf('boards', $d) === '1,5,7' && ($r['json']['defects'] ?? []) === [1, 5, 7], $r['body']);
    $r = $post(['id' => $d, 'code' => 7, 'on' => true]);
    check('add the same code again → unchanged', $defectsOf('boards', $d) === '1,5,7');
    $r = $post(['id' => $d, 'code' => 1, 'on' => false]);
    check('remove code 1 → 5,7', ($r['json']['success'] ?? false) === true && $defectsOf('boards', $d) === '5,7', $r['body']);
    $r = $post(['id' => $d, 'other' => true, 'other_text' => '  รอยขีด   ที่มุม ']);
    check('Other + remark → 5,7,OTHER:รอยขีด ที่มุม (spaces tidied)', ($r['json']['other'] ?? false) === true && $defectsOf('boards', $d) === '5,7,OTHER:รอยขีด ที่มุม' && ($r['json']['other_text'] ?? '') === 'รอยขีด ที่มุม', $r['body']);
    $r = $post(['id' => $d, 'other' => true, 'other_text' => '']);
    check('Other without text → OTHER', $defectsOf('boards', $d) === '5,7,OTHER');
    $r = $post(['id' => $d, 'other' => false]);
    check('remove Other → 5,7', $defectsOf('boards', $d) === '5,7' && ($r['json']['other'] ?? true) === false);

    $post(['id' => $d, 'code' => 5, 'on' => false]);
    $r = $post(['id' => $d, 'code' => 7, 'on' => false]);
    check('removing the last defect asks first → 422 needs_confirm, nothing changes', $r['status'] === 422 && ($r['json']['needs_confirm'] ?? false) === true && $defectsOf('boards', $d) === '7' && $statusOf($d) === 'D', $r['body']);
    $r = $post(['id' => $d, 'code' => 7, 'on' => false, 'confirm_good' => true]);
    check('confirmed → board becomes G with no defects', ($r['json']['success'] ?? false) === true && ($r['json']['status'] ?? '') === 'G' && $defectsOf('boards', $d) === '' && $statusOf($d) === 'G', $r['body']);
    $r = $post(['id' => $d, 'code' => 1, 'on' => true]);
    check('a board that became G takes no defects → 422', $r['status'] === 422 && $defectsOf('boards', $d) === '');
    $d = $save('', $form("{$prefix}4", 'D', '7'));
    $r = $post(['id' => $d, 'code' => 99, 'on' => true]);
    check('unknown code → 422', $r['status'] === 422 && $defectsOf('boards', $d) === '7');
    $r = $post(['id' => $d, 'other' => true, 'other_text' => str_repeat('ก', 201)]);
    check('remark over 200 characters → 422', $r['status'] === 422 && $defectsOf('boards', $d) === '7');
    $r = $post(['id' => $g, 'code' => 1, 'on' => true]);
    check('a G board takes no defects → 422', $r['status'] === 422 && $defectsOf('boards', $g) === '');
    $r = $post(['id' => 999999, 'code' => 1, 'on' => true]);
    check('missing board → 404', $r['status'] === 404);
    $r = $post(['id' => 0, 'code' => 1, 'on' => true]);
    check('no id → 400', $r['status'] === 400);
    $r = $user->postJson('/api/defects.php', ['id' => $gd, 'code' => 1, 'on' => true, 'csrf' => 'wrong']);
    check('wrong CSRF → 403, nothing changes', $r['status'] === 403 && $defectsOf('boards', $gd) === '2,OTHER:scratch');
    $r = $user->request('GET', '/api/defects.php');
    check('GET → 405', $r['status'] === 405);
    $r = $post(['id' => $gd, 'code' => 1, 'on' => true]);
    check('G+D board keeps its remark: 1,2,OTHER:scratch', $defectsOf('boards', $gd) === '1,2,OTHER:scratch', $r['body']);

    // SPI / Dummy boards carry no defects: the endpoint refuses them and changes nothing
    $sid = $save('?line=spi', $form("{$prefix}1", 'D', '3'));
    $r = $post(['id' => $sid, 'code' => 4, 'on' => true], '?line=spi');
    check('line=spi → 422, spi_boards unchanged', $r['status'] === 422 && ($r['json']['success'] ?? true) === false && $defectsOf('spi_boards', $sid) === '3', $r['body']);
    $r = $post(['id' => $sid, 'code' => 4, 'on' => true], '?line=dummy');
    check('line=dummy → 422', $r['status'] === 422);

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
