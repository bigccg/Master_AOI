<?php
/**
 * Automated Test Suite for AOI Preventive Maintenance (PM) Helper & Logic
 *
 * Run via CLI:
 *   php tests/pm-test.php
 *
 * Uses SQLite :memory: so production Master_AoI is never touched.
 */

declare(strict_types=1);

if (php_sapi_name() !== 'cli') {
    http_response_code(403);
    exit('CLI only');
}

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/pm-data.php';

$passed = 0;
$failed = 0;

function ok(string $label, bool $cond, string $detail = ''): void
{
    global $passed, $failed;
    if ($cond) {
        $passed++;
        echo "  PASS  {$label}\n";
    } else {
        $failed++;
        echo "  FAIL  {$label}" . ($detail !== '' ? " -> {$detail}" : '') . "\n";
    }
}

function makeTestDb(): PDO
{
    $pdo = new PDO('sqlite::memory:', null, null, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    runMigrations($pdo);
    return $pdo;
}

function insertBoard(PDO $pdo, array $row): int
{
    $st = $pdo->prepare('
        INSERT INTO boards (zone, sheet, code, shelf, shelf_no, product, board_type, status, pcs_status, side, defects, mag_slot, created_at)
        VALUES (:zone, :sheet, :code, :shelf, :shelf_no, :product, :board_type, :status, :pcs_status, :side, :defects, :mag_slot, :created_at)
    ');
    $st->execute([
        ':zone'       => $row['zone'] ?? 'General',
        ':sheet'      => $row['sheet'] ?? 'B200_Gen',
        ':code'       => $row['code'],
        ':shelf'      => $row['shelf'] ?? 'B1',
        ':shelf_no'   => $row['shelf_no'] ?? 1,
        ':product'    => $row['product'] ?? 'PROD-001',
        ':board_type' => $row['board_type'] ?? 'ES3261A',
        ':status'     => $row['status'] ?? 'G',
        ':pcs_status' => $row['pcs_status'] ?? '',
        ':side'       => $row['side'] ?? 'F-Side',
        ':defects'    => $row['defects'] ?? '',
        ':mag_slot'   => $row['mag_slot'] ?? 'Magazine 1st · Slot 1',
        ':created_at' => $row['created_at'],
    ]);
    return (int)$pdo->lastInsertId();
}

$tz = new DateTimeZone(CODE_TZ);

echo "1. Month-to-Month Arithmetic & Year Rollover:\n";
ok('01/25 + 3m = 04/25', pmAddMonthsYm('2025-01', 3) === '2025-04');
ok('04/25 + 3m = 07/25', pmAddMonthsYm('2025-04', 3) === '2025-07');
ok('07/25 + 3m = 10/25', pmAddMonthsYm('2025-07', 3) === '2025-10');
ok('10/25 + 3m = 01/26 (year wrap)', pmAddMonthsYm('2025-10', 3) === '2026-01');
ok('12/25 + 3m = 03/26 (12 -> 3 wrap)', pmAddMonthsYm('2025-12', 3) === '2026-03');
ok('11/25 + 3m = 02/26', pmAddMonthsYm('2025-11', 3) === '2026-02');
ok('Format display 2025-04 -> 04/25', pmFormatDisplayYm('2025-04') === '04/25');
ok('Format display 2026-03 -> 03/26', pmFormatDisplayYm('2026-03') === '03/26');

echo "\n2. Initial Due YM from created_at (ignores day of month, including 31st):\n";
ok('2025-01-31 -> 2025-04 (never drifts to May)', pmInitialDueYm('2025-01-31 23:59:59', 'AOI-P1-25-01-001') === '2025-04');
ok('2025-08-31 -> 2025-11', pmInitialDueYm('2025-08-31 12:00:00', 'AOI-P1-25-08-002') === '2025-11');
ok('2025-12-28 -> 2026-03', pmInitialDueYm('2025-12-28 08:00:00', 'AOI-P1-25-12-003') === '2026-03');
ok('Fallback to code YY-MM when created_at empty', pmInitialDueYm('', 'AOI-P1-25-01-009') === '2025-04');
ok('Fallback to legacy AOI-YY-MM code when created_at empty', pmInitialDueYm('', 'AOI-25-12-001') === '2026-03');

echo "\n3. Exact 7-Day Advance Warning Boundary (due = 2025-04):\n";
$d8Before = pmEvaluateSchedule('2025-04', new DateTimeImmutable('2025-03-24 10:00:00', $tz));
ok('8 days before (2025-03-24) -> normal, export disabled', $d8Before['pm_status'] === 'normal' && $d8Before['export_enabled'] === false && $d8Before['days_until_due'] === 8);

$d7Before = pmEvaluateSchedule('2025-04', new DateTimeImmutable('2025-03-25 00:00:00', $tz));
ok('7 days before (2025-03-25) -> due_soon, export enabled', $d7Before['pm_status'] === 'due_soon' && $d7Before['export_enabled'] === true && $d7Before['days_until_due'] === 7);

$d1Before = pmEvaluateSchedule('2025-04', new DateTimeImmutable('2025-03-31 23:59:00', $tz));
ok('1 day before (2025-03-31) -> due_soon, export enabled', $d1Before['pm_status'] === 'due_soon' && $d1Before['export_enabled'] === true && $d1Before['days_until_due'] === 1);

$dFirst = pmEvaluateSchedule('2025-04', new DateTimeImmutable('2025-04-01 00:00:00', $tz));
ok('1st of due month (2025-04-01) -> due_this_month, export enabled', $dFirst['pm_status'] === 'due_this_month' && $dFirst['export_enabled'] === true);

$dLast = pmEvaluateSchedule('2025-04', new DateTimeImmutable('2025-04-30 23:59:00', $tz));
ok('Last day of due month (2025-04-30) -> due_this_month, export enabled', $dLast['pm_status'] === 'due_this_month' && $dLast['export_enabled'] === true);

$dOver1 = pmEvaluateSchedule('2025-04', new DateTimeImmutable('2025-05-01 00:00:00', $tz));
ok('1st of next month (2025-05-01) -> overdue (1 day), export enabled', $dOver1['pm_status'] === 'overdue' && $dOver1['export_enabled'] === true && $dOver1['days_overdue'] === 1);

echo "\n4. Next Cycle Calculation on Completion (Preserves 3-Month Phase):\n";
ok('Early during 7d window (2025-03-26 for 2025-04) -> 2025-07', pmComputeNextDueAfterComplete('2025-04', new DateTimeImmutable('2025-03-26', $tz)) === '2025-07');
ok('On-time (2025-04-15 for 2025-04) -> 2025-07', pmComputeNextDueAfterComplete('2025-04', new DateTimeImmutable('2025-04-15', $tz)) === '2025-07');
ok('Dec wrap (2025-12-10 for 2025-12) -> 2026-03', pmComputeNextDueAfterComplete('2025-12', new DateTimeImmutable('2025-12-10', $tz)) === '2026-03');
ok('Multi-cycle overdue catch-up (2025-04 done on 2026-12-10) -> 2027-01', pmComputeNextDueAfterComplete('2025-04', new DateTimeImmutable('2026-12-10', $tz)) === '2027-01');
ok('Multi-cycle overdue catch-up (2025-12 done on 2026-12-10) -> 2027-03', pmComputeNextDueAfterComplete('2025-12', new DateTimeImmutable('2026-12-10', $tz)) === '2027-03');

echo "\n5. Database Integration: All Statuses, Disabled Zone vs Disabled Sheet, KPI Scoping:\n";
if (!in_array('sqlite', PDO::getAvailableDrivers(), true)) {
    echo "  SKIP  PDO SQLite driver not installed in local CLI PHP (run inside XAMPP/Docker PHP to execute DB integration checks)\n";
    echo "\n----------------------------------------------\n";
    echo "Total: " . ($passed + $failed) . " | Passed: {$passed} | Failed: {$failed}\n";
    exit($failed > 0 ? 1 : 0);
}
$pdo = makeTestDb();
$now = new DateTimeImmutable('2026-03-26 10:00:00', $tz); // 6 days before 2026-04-01

// Enable AIXZ with a sheet, and create a disabled zone 'OldZone' with a sheet
$pdo->exec("INSERT INTO sheets (sheet_key, zone_key, label, shelf_prefix, dot_color, sort_order, is_active, created_at) VALUES ('AX100', 'AIXZ', 'AX100', 'AX', 'bg-sky-500', 10, 1, '2026-01-01 00:00:00')");
$pdo->exec("INSERT INTO zones (zone_key, label, short_label, sort_order, is_active, created_at) VALUES ('OldZone', 'Old Zone', 'Old', 90, 0, '2025-01-01 00:00:00')");
$pdo->exec("INSERT INTO sheets (sheet_key, zone_key, label, shelf_prefix, dot_color, sort_order, is_active, created_at) VALUES ('OLD1', 'OldZone', 'OLD1', 'O', 'bg-slate-500', 10, 1, '2025-01-01 00:00:00')");
// Disable CD300 sheet inside active General zone (its boards MUST still appear)
$pdo->exec("UPDATE sheets SET is_active = 0 WHERE sheet_key = 'CD300'");
topology($pdo, true);

$idG    = insertBoard($pdo, ['code' => 'AOI-P1-25-10-001', 'product' => 'MODEL-OVER', 'status' => 'G',  'shelf' => 'B1',  'shelf_no' => 1, 'created_at' => '2025-10-15 09:00:00']); // due 2026-01 -> overdue
$idD    = insertBoard($pdo, ['code' => 'AOI-P1-25-12-001', 'product' => 'MODEL-DUE',  'status' => 'D',  'shelf' => 'B2',  'shelf_no' => 2, 'created_at' => '2025-12-20 09:00:00']); // due 2026-03 -> due_this_month
$idGD   = insertBoard($pdo, ['code' => 'AOI-P1-26-01-001', 'product' => 'MODEL-SOON', 'status' => 'GD', 'shelf' => 'B3',  'shelf_no' => 3, 'created_at' => '2026-01-31 09:00:00']); // due 2026-04 -> due_soon (6d)
$idBare = insertBoard($pdo, ['code' => 'AOI-P1-26-02-001', 'product' => 'MODEL-BARE', 'status' => '',   'pcs_status' => 'Bare', 'sheet' => 'CD300', 'shelf' => 'CD1', 'shelf_no' => 1, 'created_at' => '2026-02-10 09:00:00']); // disabled sheet in active zone, due 2026-05 -> normal
$idAixz = insertBoard($pdo, ['code' => 'AOI-P1-26-01-002', 'product' => 'MODEL-AIXZ', 'zone' => 'AIXZ', 'sheet' => 'AX100', 'status' => '', 'pcs_status' => 'Bad Mark', 'shelf' => 'AX1', 'shelf_no' => 1, 'created_at' => '2026-01-05 09:00:00']); // due 2026-04 -> due_soon
$idOld  = insertBoard($pdo, ['code' => 'AOI-P1-25-01-001', 'product' => 'MODEL-OLD',  'zone' => 'OldZone', 'sheet' => 'OLD1', 'status' => 'G', 'shelf' => 'O1', 'shelf_no' => 1, 'created_at' => '2025-01-05 09:00:00']); // disabled zone -> excluded from ALL

$listAll = fetchPmList($pdo, ['zone' => 'ALL'], 'urgency', 'asc', 50, 0, $now);
ok('ALL returns 5 boards (includes G, D, GD, Bare on disabled sheet, Bad Mark; excludes disabled zone)', $listAll['total'] === 5, 'got ' . $listAll['total']);
ok('KPI total=5, overdue=1, due_this_month=1, due_soon=2, normal=1, action_needed=4',
    $listAll['kpi']['total'] === 5
    && $listAll['kpi']['overdue'] === 1
    && $listAll['kpi']['due_this_month'] === 1
    && $listAll['kpi']['due_soon'] === 2
    && $listAll['kpi']['normal'] === 1
    && $listAll['kpi']['action_needed'] === 4
);
ok('Default urgency sort places overdue first, then due_this_month, due_soon, normal',
    $listAll['data'][0]['pm_status'] === 'overdue'
    && $listAll['data'][1]['pm_status'] === 'due_this_month'
    && $listAll['data'][2]['pm_status'] === 'due_soon'
    && $listAll['data'][4]['pm_status'] === 'normal'
);

$listAixz = fetchPmList($pdo, ['zone' => 'AIXZ'], 'urgency', 'asc', 50, 0, $now);
ok('Zone-scoped KPI (AIXZ) has total=1, due_soon=1', $listAixz['kpi']['total'] === 1 && $listAixz['kpi']['due_soon'] === 1);

$summary = fetchPmSummaryCounts($pdo, $now);
ok('Global summary matches ALL active zones (action_needed=4, overdue=1)', $summary['action_needed'] === 4 && $summary['overdue'] === 1 && $summary['total'] === 5);

echo "\n6. Export Hook, Completion, Operator Sync, and Strict LIFO Undo:\n";
$expNormal = buildPmExportPayload($pdo, $idBare, $now);
ok('Export blocked for normal board (422)', $expNormal['success'] === false && $expNormal['status_code'] === 422);

$expSoon = buildPmExportPayload($pdo, $idGD, $now);
ok('Export allowed for due_soon board with template_pending=true',
    $expSoon['success'] === true
    && $expSoon['template_pending'] === true
    && $expSoon['document']['board']['product'] === 'MODEL-SOON'
    && $expSoon['document']['pm']['cycle_display'] === '04/26'
);

$earlyFail = recordPmCompletion($pdo, $idBare, 'Somchai', 'too early', false, $now);
ok('Normal user cannot complete normal-status board early (422)', $earlyFail['success'] === false && $earlyFail['status_code'] === 422);

$earlyAdmin = recordPmCompletion($pdo, $idBare, 'AdminUser', 'early ok', true, $now);
ok('Admin allow_early completes normal board (2026-05 -> 2026-08)', $earlyAdmin['success'] === true && $earlyAdmin['row']['next_due_ym'] === '2026-08');

$comp1 = recordPmCompletion($pdo, $idGD, 'Somchai', 'Cleaned lens', false, $now);
ok('Completing due_soon (2026-04 on 2026-03-26) advances to 2026-07 (07/26)',
    $comp1['success'] === true
    && $comp1['row']['next_due_ym'] === '2026-07'
    && $comp1['row']['next_due_display'] === '07/26'
    && $comp1['row']['pm_status'] === 'normal'
);
$opExists = (bool)$pdo->query("SELECT 1 FROM aoi_operators WHERE name = 'Somchai'")->fetchColumn();
ok('Operator Somchai auto-saved into aoi_operators', $opExists);

// Complete a second time via Admin allow_early to test LIFO undo
$comp2 = recordPmCompletion($pdo, $idGD, 'Somchai', 'Second PM', true, $now);
ok('Second completion advances 2026-07 -> 2026-10', $comp2['success'] === true && $comp2['row']['next_due_ym'] === '2026-10');

$hist = fetchBoardPmHistory($pdo, $idGD);
ok('History returns 2 logs newest first with is_latest flag',
    $hist['success'] === true
    && count($hist['logs']) === 2
    && $hist['logs'][0]['is_latest'] === true
    && $hist['logs'][1]['is_latest'] === false
);

$delOld = deletePmLog($pdo, (int)$hist['logs'][1]['id'], $now);
ok('Deleting non-latest log rejected (422 Strict LIFO)', $delOld['success'] === false && $delOld['status_code'] === 422);

$delLatest = deletePmLog($pdo, (int)$hist['logs'][0]['id'], $now);
ok('Deleting latest log succeeds and reverts next_due_ym to 2026-07',
    $delLatest['success'] === true && $delLatest['row']['next_due_ym'] === '2026-07'
);

$delFirst = deletePmLog($pdo, (int)$hist['logs'][1]['id'], $now);
ok('Deleting remaining log reverts next_due_ym back to initial 2026-04 (due_soon)',
    $delFirst['success'] === true
    && $delFirst['row']['next_due_ym'] === '2026-04'
    && $delFirst['row']['pm_status'] === 'due_soon'
);

echo "\n----------------------------------------------\n";
echo "Total: " . ($passed + $failed) . " | Passed: {$passed} | Failed: {$failed}\n";
exit($failed > 0 ? 1 : 0);
