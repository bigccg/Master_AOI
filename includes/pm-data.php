<?php
/**
 * AOI Preventive Maintenance (PM) Data, Schedule Calculation & Logging Helpers
 *
 * Strictly operates on the AOI data line (`boards`, `zones`, `sheets`) and `aoi_pm_logs`.
 * Month-to-month 3-month cycle (ignoring day of month), 7-day advance warning before the 1st of next_due_ym.
 * PHP 7.x+ compatible; works with both MySQL and SQLite.
 */

declare(strict_types=1);

const PM_CYCLE_MONTHS = 3;
const PM_WARN_DAYS    = 7;

/**
 * Current timestamp in factory timezone (Asia/Bangkok).
 */
function pmNow(?DateTimeImmutable $now = null): DateTimeImmutable
{
    $tz = new DateTimeZone(CODE_TZ);
    if ($now !== null) {
        return $now->setTimezone($tz);
    }
    return new DateTimeImmutable('now', $tz);
}

/**
 * Pure calendar-month addition on 'YYYY-MM' (never touches day-of-month, so 31st dates never drift).
 */
function pmAddMonthsYm(string $ym, int $months): string
{
    if (!preg_match('/^(\d{4})-(0[1-9]|1[0-2])$/', $ym, $m)) {
        throw new InvalidArgumentException("Invalid YYYY-MM value: {$ym}");
    }
    $year  = (int)$m[1];
    $month = (int)$m[2];
    $idx   = ($year * 12) + ($month - 1) + $months;
    $newY  = intdiv($idx, 12);
    $newM  = ($idx % 12) + 1;
    if ($newM <= 0) {
        $newY -= 1;
        $newM += 12;
    }
    return sprintf('%04d-%02d', $newY, $newM);
}

/**
 * Format 'YYYY-MM' as 'MM/YY' (e.g. '2025-04' -> '04/25').
 */
function pmFormatDisplayYm(string $ym): string
{
    if (!preg_match('/^(\d{4})-(0[1-9]|1[0-2])$/', $ym, $m)) {
        return $ym;
    }
    return $m[2] . '/' . substr($m[1], 2, 2);
}

/**
 * Extract the base 'YYYY-MM' of a board from its created_at (ignoring day of month),
 * falling back to YY-MM inside board code, then current month.
 */
function pmExtractBaseYm(?string $createdAt, string $code = '', ?DateTimeImmutable $now = null): string
{
    $raw = trim((string)$createdAt);
    if (preg_match('/^(\d{4})-(0[1-9]|1[0-2])/', $raw, $m) && (int)$m[1] >= 2000) {
        return $m[1] . '-' . $m[2];
    }
    $codeTrim = strtoupper(trim($code));
    if (preg_match('/^(?:AOI-P1|AOI)-(\d{2})-(0[1-9]|1[0-2])-\d{3}$/', $codeTrim, $cm)) {
        return sprintf('20%s-%s', $cm[1], $cm[2]);
    }
    return pmNow($now)->format('Y-m');
}

/**
 * Initial PM due month for a board with no PM logs yet: base month + 3 months.
 */
function pmInitialDueYm(?string $createdAt, string $code = '', ?DateTimeImmutable $now = null): string
{
    return pmAddMonthsYm(pmExtractBaseYm($createdAt, $code, $now), PM_CYCLE_MONTHS);
}

/**
 * Compute next_due_ym when completing PM for $currentDueYm, preserving the board's exact 3-month phase
 * (e.g. 1->4->7->10->1 or 12->3->6->9->12) and advancing past today's month if multi-cycle overdue.
 */
function pmComputeNextDueAfterComplete(string $currentDueYm, ?DateTimeImmutable $now = null): string
{
    $todayYm = pmNow($now)->format('Y-m');
    $next    = pmAddMonthsYm($currentDueYm, PM_CYCLE_MONTHS);
    while ($next <= $todayYm) {
        $next = pmAddMonthsYm($next, PM_CYCLE_MONTHS);
    }
    return $next;
}

/**
 * Evaluate alert status, countdown/overdue days, and Export eligibility for a given next_due_ym ('YYYY-MM').
 *
 * @return array{
 *   next_due_ym: string,
 *   next_due_display: string,
 *   pm_status: string,
 *   urgency_rank: int,
 *   days_until_due: int,
 *   days_overdue: int,
 *   warn_start_date: string,
 *   due_start_date: string,
 *   export_enabled: bool
 * }
 */
function pmEvaluateSchedule(string $nextDueYm, ?DateTimeImmutable $now = null): array
{
    $tz         = new DateTimeZone(CODE_TZ);
    $today      = new DateTimeImmutable(pmNow($now)->format('Y-m-d') . ' 00:00:00', $tz);
    $dueStart   = new DateTimeImmutable($nextDueYm . '-01 00:00:00', $tz);
    $dueEndExcl = new DateTimeImmutable(pmAddMonthsYm($nextDueYm, 1) . '-01 00:00:00', $tz);
    $warnStart  = $dueStart->modify('-' . PM_WARN_DAYS . ' days');

    $daysUntilDue = 0;
    $daysOverdue  = 0;

    if ($today >= $dueEndExcl) {
        $status      = 'overdue';
        $urgencyRank = 0;
        $lastDueDay  = $dueEndExcl->modify('-1 day');
        $daysOverdue = max(1, (int)$lastDueDay->diff($today)->days);
    } elseif ($today >= $dueStart) {
        $status      = 'due_this_month';
        $urgencyRank = 1;
    } elseif ($today >= $warnStart) {
        $status       = 'due_soon';
        $urgencyRank  = 2;
        $daysUntilDue = max(1, (int)$today->diff($dueStart)->days);
    } else {
        $status       = 'normal';
        $urgencyRank  = 3;
        $daysUntilDue = max(1, (int)$today->diff($dueStart)->days);
    }

    return [
        'next_due_ym'      => $nextDueYm,
        'next_due_display' => pmFormatDisplayYm($nextDueYm),
        'pm_status'        => $status,
        'urgency_rank'     => $urgencyRank,
        'days_until_due'   => $daysUntilDue,
        'days_overdue'     => $daysOverdue,
        'warn_start_date'  => $warnStart->format('Y-m-d'),
        'due_start_date'   => $dueStart->format('Y-m-d'),
        'export_enabled'   => $status !== 'normal',
    ];
}

/**
 * AOI topology zones helper (always uses the AOI data line regardless of ?line=).
 */
function pmAoiTopology(PDO $pdo): array
{
    return loadTopology($pdo, 'aoi');
}

/**
 * Active AOI zone keys that have at least one sheet (matching Master Board's All Zones).
 * @return string[]
 */
function pmActiveAoiZones(PDO $pdo): array
{
    $topo = pmAoiTopology($pdo);
    $out  = [];
    foreach ($topo['zones'] as $key => $z) {
        if (!empty($z['is_active']) && !empty($z['sheets'])) {
            $out[] = (string)$key;
        }
    }
    return $out;
}

/**
 * Fetch and hydrate a single AOI board's PM row by board_id, or null if not found.
 */
function fetchSinglePmRow(PDO $pdo, int $boardId, ?DateTimeImmutable $now = null): ?array
{
    $boardsTbl = lineTable('aoi', 'boards');
    $sql = "
        SELECT
            b.id AS board_id, b.zone, b.sheet, b.code, b.shelf, b.shelf_no,
            b.product, b.side, b.board_type, b.status, b.pcs_status, b.created_at,
            l.next_due_ym AS log_next_due_ym,
            l.completed_at AS last_pm_at,
            l.completed_by AS last_pm_by,
            l.note AS last_pm_note,
            COALESCE(agg.pm_count, 0) AS pm_count
        FROM {$boardsTbl} b
        LEFT JOIN (
            SELECT board_id, MAX(id) AS latest_id, COUNT(*) AS pm_count
            FROM aoi_pm_logs
            WHERE board_id = :bid1
            GROUP BY board_id
        ) agg ON agg.board_id = b.id
        LEFT JOIN aoi_pm_logs l ON l.id = agg.latest_id
        WHERE b.id = :bid2
        LIMIT 1
    ";
    $st = $pdo->prepare($sql);
    $st->execute([':bid1' => $boardId, ':bid2' => $boardId]);
    $raw = $st->fetch(PDO::FETCH_ASSOC);
    if (!$raw) {
        return null;
    }
    $topo = pmAoiTopology($pdo);
    return pmHydrateRow($raw, $topo, $now);
}

/**
 * Hydrate raw board + latest PM log SQL row into the API response row shape.
 */
function pmHydrateRow(array $r, array $topo, ?DateTimeImmutable $now = null): array
{
    $zoneKey   = (string)($r['zone'] ?? DEFAULT_ZONE);
    $zoneLabel = $topo['zones'][$zoneKey]['label'] ?? $zoneKey;
    $createdAt = (string)($r['created_at'] ?? '');
    $code      = (string)($r['code'] ?? '');
    $baseYm    = pmExtractBaseYm($createdAt, $code, $now);

    $logNext = trim((string)($r['log_next_due_ym'] ?? ''));
    if (preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $logNext)) {
        $nextDueYm = $logNext;
    } else {
        $nextDueYm = pmAddMonthsYm($baseYm, PM_CYCLE_MONTHS);
    }

    $eval = pmEvaluateSchedule($nextDueYm, $now);

    return [
        'board_id'         => (int)$r['board_id'],
        'code'             => $code,
        'product'          => (string)($r['product'] ?? ''),
        'zone'             => $zoneKey,
        'zone_label'       => (string)$zoneLabel,
        'sheet'            => (string)($r['sheet'] ?? ''),
        'shelf'            => (string)($r['shelf'] ?? ''),
        'shelf_no'         => (int)($r['shelf_no'] ?? 0),
        'side'             => (string)($r['side'] ?? ''),
        'board_type'       => (string)($r['board_type'] ?? ''),
        'status'           => (string)($r['status'] ?? ''),
        'pcs_status'       => (string)($r['pcs_status'] ?? ''),
        'created_at'       => $createdAt,
        'base_ym'          => $baseYm,
        'base_display'     => pmFormatDisplayYm($baseYm),
        'last_pm_at'       => !empty($r['last_pm_at']) ? (string)$r['last_pm_at'] : null,
        'last_pm_by'       => !empty($r['last_pm_by']) ? (string)$r['last_pm_by'] : null,
        'last_pm_note'     => isset($r['last_pm_note']) && $r['last_pm_note'] !== null ? (string)$r['last_pm_note'] : null,
        'pm_count'         => (int)($r['pm_count'] ?? 0),
        'next_due_ym'      => $eval['next_due_ym'],
        'next_due_display' => $eval['next_due_display'],
        'pm_status'        => $eval['pm_status'],
        'urgency_rank'     => $eval['urgency_rank'],
        'days_until_due'   => $eval['days_until_due'],
        'days_overdue'     => $eval['days_overdue'],
        'warn_start_date'  => $eval['warn_start_date'],
        'due_start_date'   => $eval['due_start_date'],
        'export_enabled'   => $eval['export_enabled'],
    ];
}

/**
 * Fetch hydrated PM rows for the given AOI zone keys.
 */
function fetchPmRowsForZones(PDO $pdo, array $zones, array $topo, ?DateTimeImmutable $now = null): array
{
    if (empty($zones)) {
        return [];
    }
    [$zoneSql, $params] = zoneInClause($zones, 'b.zone', ':pmz');
    $boardsTbl = lineTable('aoi', 'boards');
    $sql = "
        SELECT
            b.id AS board_id, b.zone, b.sheet, b.code, b.shelf, b.shelf_no,
            b.product, b.side, b.board_type, b.status, b.pcs_status, b.created_at,
            l.next_due_ym AS log_next_due_ym,
            l.completed_at AS last_pm_at,
            l.completed_by AS last_pm_by,
            l.note AS last_pm_note,
            COALESCE(agg.pm_count, 0) AS pm_count
        FROM {$boardsTbl} b
        LEFT JOIN (
            SELECT board_id, MAX(id) AS latest_id, COUNT(*) AS pm_count
            FROM aoi_pm_logs
            GROUP BY board_id
        ) agg ON agg.board_id = b.id
        LEFT JOIN aoi_pm_logs l ON l.id = agg.latest_id
        WHERE {$zoneSql}
    ";
    $st = $pdo->prepare($sql);
    $st->execute($params);
    $rows = [];
    while ($r = $st->fetch(PDO::FETCH_ASSOC)) {
        $rows[] = pmHydrateRow($r, $topo, $now);
    }
    return $rows;
}

/**
 * Aggregate KPI counts from hydrated PM rows.
 */
function pmComputeKpiFromRows(array $rows): array
{
    $kpi = [
        'total'          => count($rows),
        'overdue'        => 0,
        'due_this_month' => 0,
        'due_soon'       => 0,
        'normal'         => 0,
        'action_needed'  => 0,
    ];
    foreach ($rows as $r) {
        $st = $r['pm_status'];
        if (isset($kpi[$st])) {
            $kpi[$st]++;
        }
        if ($st !== 'normal') {
            $kpi['action_needed']++;
        }
    }
    return $kpi;
}

/**
 * Global AOI PM summary counts across all active AOI zones (used by api/bootstrap.php for Sidebar badge).
 */
function fetchPmSummaryCounts(PDO $pdo, ?DateTimeImmutable $now = null): array
{
    $topo  = pmAoiTopology($pdo);
    $zones = pmActiveAoiZones($pdo);
    $rows  = fetchPmRowsForZones($pdo, $zones, $topo, $now);
    return pmComputeKpiFromRows($rows);
}

/**
 * Fetch filtered, sorted, paginated PM list + zone-scoped KPI & due_months options.
 */
function fetchPmList(
    PDO $pdo,
    array $filters = [],
    string $sort = 'urgency',
    string $dir = 'asc',
    int $limit = 50,
    int $offset = 0,
    ?DateTimeImmutable $now = null
): array {
    $topo = pmAoiTopology($pdo);

    $zoneParam = trim((string)($filters['zone'] ?? 'ALL'));
    if ($zoneParam === '' || strtoupper($zoneParam) === 'ALL') {
        $zoneView  = 'ALL';
        $zoneScope = pmActiveAoiZones($pdo);
    } elseif (isset($topo['zones'][$zoneParam])) {
        $zoneView  = $zoneParam;
        $zoneScope = [$zoneParam];
    } else {
        $zoneView  = 'ALL';
        $zoneScope = pmActiveAoiZones($pdo);
    }

    // All rows within the selected zone scope -> drives zone-scoped KPI and due_months dropdown
    $zoneRows = fetchPmRowsForZones($pdo, $zoneScope, $topo, $now);
    $kpi      = pmComputeKpiFromRows($zoneRows);

    // Build due_months dropdown options from zoneRows (ordered ascending by YYYY-MM)
    $monthMap = [];
    foreach ($zoneRows as $r) {
        $ym = $r['next_due_ym'];
        if (!isset($monthMap[$ym])) {
            $monthMap[$ym] = [
                'value' => $ym,
                'label' => $r['next_due_display'],
                'count' => 0,
            ];
        }
        $monthMap[$ym]['count']++;
    }
    ksort($monthMap);
    $dueMonths = array_values($monthMap);

    // Apply search, pm_status, and due_month filters
    $search   = mb_strtolower(trim((string)($filters['search'] ?? ($filters['q'] ?? ''))), 'UTF-8');
    $statusF  = trim((string)($filters['status'] ?? 'ALL'));
    $dueMonth = trim((string)($filters['due_month'] ?? 'ALL'));

    $filtered = [];
    foreach ($zoneRows as $r) {
        if ($statusF === 'ACTION_NEEDED') {
            if ($r['pm_status'] === 'normal') {
                continue;
            }
        } elseif (in_array($statusF, ['overdue', 'due_this_month', 'due_soon', 'normal'], true)) {
            if ($r['pm_status'] !== $statusF) {
                continue;
            }
        }

        if ($dueMonth !== '' && strtoupper($dueMonth) !== 'ALL') {
            if ($r['next_due_ym'] !== $dueMonth) {
                continue;
            }
        }

        if ($search !== '') {
            $haystack = mb_strtolower($r['product'] . ' ' . $r['code'] . ' ' . $r['shelf'] . ' ' . $r['sheet'], 'UTF-8');
            if (mb_strpos($haystack, $search, 0, 'UTF-8') === false) {
                continue;
            }
        }

        $filtered[] = $r;
    }

    // Sort
    $mult = (strtolower($dir) === 'desc') ? -1 : 1;
    usort($filtered, static function (array $a, array $b) use ($sort, $mult): int {
        switch ($sort) {
            case 'next_due':
                $cmp = strcmp($a['next_due_ym'], $b['next_due_ym']);
                break;
            case 'code':
                $cmp = strcmp($a['code'], $b['code']);
                break;
            case 'product':
                $cmp = strcasecmp($a['product'], $b['product']);
                break;
            case 'shelf':
                $cmp = strcmp($a['sheet'], $b['sheet']);
                if ($cmp === 0) {
                    $cmp = $a['shelf_no'] <=> $b['shelf_no'];
                }
                break;
            case 'last_pm':
                $cmp = strcmp((string)($a['last_pm_at'] ?? ''), (string)($b['last_pm_at'] ?? ''));
                break;
            case 'urgency':
            default:
                $cmp = $a['urgency_rank'] <=> $b['urgency_rank'];
                if ($cmp === 0) {
                    $cmp = strcmp($a['next_due_ym'], $b['next_due_ym']);
                }
                break;
        }
        if ($cmp !== 0) {
            return $cmp * $mult;
        }
        $c2 = strcmp($a['next_due_ym'], $b['next_due_ym']);
        if ($c2 !== 0) {
            return $c2;
        }
        return strcmp($a['code'], $b['code']);
    });

    $total  = count($filtered);
    $limit  = max(1, $limit);
    $offset = max(0, $offset);
    $pages  = max(1, (int)ceil($total / $limit));
    $page   = (int)floor($offset / $limit) + 1;
    $slice  = array_slice($filtered, $offset, $limit);

    return [
        'success'    => true,
        'today'      => pmNow($now)->format('Y-m-d'),
        'zone'       => $zoneView,
        'kpi'        => $kpi,
        'due_months' => $dueMonths,
        'data'       => $slice,
        'total'      => $total,
        'page'       => $page,
        'pages'      => $pages,
    ];
}

/**
 * Record PM completion for an AOI board and advance next_due_ym by +3 months (preserving 3-month cycle).
 */
function recordPmCompletion(
    PDO $pdo,
    int $boardId,
    string $completedBy,
    string $note = '',
    bool $allowEarly = false,
    ?DateTimeImmutable $now = null
): array {
    $completedBy = trim($completedBy);
    $note        = trim($note);

    if ($boardId <= 0) {
        return [
            'success'     => false,
            'status_code' => 422,
            'errors'      => ['รหัสบอร์ดไม่ถูกต้อง / Invalid board_id.'],
        ];
    }
    if ($completedBy === '' || mb_strlen($completedBy, 'UTF-8') > 50) {
        return [
            'success'     => false,
            'status_code' => 422,
            'errors'      => ['กรุณาระบุชื่อผู้ทำ PM (ไม่เกิน 50 ตัวอักษร) / Please enter operator name (max 50 characters).'],
        ];
    }
    if (mb_strlen($note, 'UTF-8') > 500) {
        return [
            'success'     => false,
            'status_code' => 422,
            'errors'      => ['หมายเหตุยาวเกินกำหนด (สูงสุด 500 ตัวอักษร) / Note is too long (max 500 characters).'],
        ];
    }

    $current = fetchSinglePmRow($pdo, $boardId, $now);
    if ($current === null) {
        return [
            'success'     => false,
            'status_code' => 404,
            'errors'      => ['ไม่พบข้อมูลบอร์ดที่ระบุในระบบ AOI / AOI board not found.'],
        ];
    }

    if (!$current['export_enabled'] && !$allowEarly) {
        return [
            'success'     => false,
            'status_code' => 422,
            'errors'      => [
                'ยังไม่ถึงช่วงเวลาแจ้งเตือน PM ล่วงหน้า 7 วัน (เปิดให้ทำตั้งแต่วันที่ ' . $current['warn_start_date']
                . ') / This board is not within the 7-day PM window yet (opens ' . $current['warn_start_date'] . ').',
            ],
        ];
    }

    $nowDt     = pmNow($now);
    $nowStr    = $nowDt->format('Y-m-d H:i:s');
    $dueYm     = $current['next_due_ym'];
    $nextDueYm = pmComputeNextDueAfterComplete($dueYm, $nowDt);
    $ip        = (string)($_SERVER['REMOTE_ADDR'] ?? '');

    $ins = $pdo->prepare('
        INSERT INTO aoi_pm_logs (board_id, board_code, product, due_ym, next_due_ym, completed_by, note, ip_address, completed_at)
        VALUES (:bid, :code, :product, :due_ym, :next_due_ym, :by, :note, :ip, :at)
    ');
    $ins->execute([
        ':bid'         => $boardId,
        ':code'        => $current['code'],
        ':product'     => $current['product'],
        ':due_ym'      => $dueYm,
        ':next_due_ym' => $nextDueYm,
        ':by'          => $completedBy,
        ':note'        => $note !== '' ? $note : null,
        ':ip'          => $ip,
        ':at'          => $nowStr,
    ]);
    $logId = (int)$pdo->lastInsertId();

    // Auto-register operator name in shared aoi_operators dropdown
    try {
        $driver   = (string)$pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
        $insertKw = ($driver === 'sqlite') ? 'INSERT OR IGNORE' : 'INSERT IGNORE';
        $opSt     = $pdo->prepare("{$insertKw} INTO aoi_operators (name, created_at) VALUES (:name, :now)");
        $opSt->execute([':name' => $completedBy, ':now' => $nowStr]);
    } catch (Throwable $_) {
        // Non-fatal
    }

    $updatedRow = fetchSinglePmRow($pdo, $boardId, $nowDt);
    $summary    = fetchPmSummaryCounts($pdo, $nowDt);

    return [
        'success'     => true,
        'status_code' => 200,
        'message'     => sprintf(
            'บันทึกทำ PM บอร์ด %s เรียบร้อยแล้ว (รอบถัดไป %s) / PM recorded for %s (Next due %s).',
            $current['code'],
            pmFormatDisplayYm($nextDueYm),
            $current['code'],
            pmFormatDisplayYm($nextDueYm)
        ),
        'log'         => [
            'id'               => $logId,
            'board_id'         => $boardId,
            'board_code'       => $current['code'],
            'product'          => $current['product'],
            'due_ym'           => $dueYm,
            'due_display'      => pmFormatDisplayYm($dueYm),
            'next_due_ym'      => $nextDueYm,
            'next_due_display' => pmFormatDisplayYm($nextDueYm),
            'completed_by'     => $completedBy,
            'note'             => $note !== '' ? $note : null,
            'completed_at'     => $nowStr,
            'is_latest'        => true,
        ],
        'row'        => $updatedRow,
        'pm_summary' => $summary,
    ];
}

/**
 * Fetch PM completion history for a board (newest first, with is_latest flag on the newest row).
 */
function fetchBoardPmHistory(PDO $pdo, int $boardId, ?DateTimeImmutable $now = null): array
{
    $row = fetchSinglePmRow($pdo, $boardId, $now);
    if ($row === null) {
        return [
            'success'     => false,
            'status_code' => 404,
            'errors'      => ['ไม่พบข้อมูลบอร์ดที่ระบุในระบบ AOI / AOI board not found.'],
        ];
    }

    $st = $pdo->prepare('
        SELECT id, board_id, board_code, product, due_ym, next_due_ym, completed_by, note, completed_at
        FROM aoi_pm_logs
        WHERE board_id = :bid
        ORDER BY id DESC
    ');
    $st->execute([':bid' => $boardId]);
    $rawLogs = $st->fetchAll(PDO::FETCH_ASSOC);

    $logs = [];
    foreach ($rawLogs as $idx => $l) {
        $logs[] = [
            'id'               => (int)$l['id'],
            'board_id'         => (int)$l['board_id'],
            'board_code'       => (string)$l['board_code'],
            'product'          => (string)$l['product'],
            'due_ym'           => (string)$l['due_ym'],
            'due_display'      => pmFormatDisplayYm((string)$l['due_ym']),
            'next_due_ym'      => (string)$l['next_due_ym'],
            'next_due_display' => pmFormatDisplayYm((string)$l['next_due_ym']),
            'completed_by'     => (string)$l['completed_by'],
            'note'             => $l['note'] !== null ? (string)$l['note'] : null,
            'completed_at'     => (string)$l['completed_at'],
            'is_latest'        => ($idx === 0),
        ];
    }

    return [
        'success'     => true,
        'status_code' => 200,
        'board'       => $row,
        'logs'        => $logs,
    ];
}

/**
 * Strict LIFO Undo: delete only the latest PM log row for its board (Admin-only at API layer).
 */
function deletePmLog(PDO $pdo, int $logId, ?DateTimeImmutable $now = null): array
{
    if ($logId <= 0) {
        return [
            'success'     => false,
            'status_code' => 422,
            'errors'      => ['รหัสประวัติ PM ไม่ถูกต้อง / Invalid log_id.'],
        ];
    }

    $st = $pdo->prepare('SELECT id, board_id, board_code, due_ym FROM aoi_pm_logs WHERE id = :id LIMIT 1');
    $st->execute([':id' => $logId]);
    $log = $st->fetch(PDO::FETCH_ASSOC);
    if (!$log) {
        return [
            'success'     => false,
            'status_code' => 404,
            'errors'      => ['ไม่พบรายการประวัติ PM ที่ระบุ / PM log record not found.'],
        ];
    }

    $boardId = (int)$log['board_id'];
    $maxSt   = $pdo->prepare('SELECT MAX(id) FROM aoi_pm_logs WHERE board_id = :bid');
    $maxSt->execute([':bid' => $boardId]);
    $latestId = (int)$maxSt->fetchColumn();

    if ($latestId !== $logId) {
        return [
            'success'     => false,
            'status_code' => 422,
            'errors'      => ['ลบได้เฉพาะประวัติ PM ล่าสุดของบอร์ดนี้เท่านั้น เพื่อรักษาความต่อเนื่องของประวัติตรวจสอบ / Only the latest PM record for this board can be undone to preserve the audit trail.'],
        ];
    }

    $del = $pdo->prepare('DELETE FROM aoi_pm_logs WHERE id = :id');
    $del->execute([':id' => $logId]);

    $updatedRow = fetchSinglePmRow($pdo, $boardId, $now);
    $summary    = fetchPmSummaryCounts($pdo, $now);

    return [
        'success'     => true,
        'status_code' => 200,
        'message'     => sprintf('ยกเลิกประวัติ PM ล่าสุดของบอร์ด %s เรียบร้อยแล้ว / Latest PM log for %s undone.', (string)$log['board_code'], (string)$log['board_code']),
        'board_id'    => $boardId,
        'row'         => $updatedRow,
        'pm_summary'  => $summary,
    ];
}

/**
 * Export hook payload for signing document (template_pending = true until the real .xlsx/.pdf template is added).
 */
function buildPmExportPayload(PDO $pdo, int $boardId, ?DateTimeImmutable $now = null): array
{
    $row = fetchSinglePmRow($pdo, $boardId, $now);
    if ($row === null) {
        return [
            'success'     => false,
            'status_code' => 404,
            'errors'      => ['ไม่พบข้อมูลบอร์ดที่ระบุในระบบ AOI / AOI board not found.'],
        ];
    }

    if (!$row['export_enabled']) {
        return [
            'success'     => false,
            'status_code' => 422,
            'errors'      => [
                'ยังไม่สามารถ Export เอกสาร PM ได้ เนื่องจากยังไม่เข้าช่วงแจ้งเตือนล่วงหน้า 7 วัน (เปิดให้ Export ตั้งแต่วันที่ '
                . $row['warn_start_date'] . ') / Export is locked until the 7-day advance window opens on ' . $row['warn_start_date'] . '.',
            ],
        ];
    }

    $nowDt = pmNow($now);

    return [
        'success'          => true,
        'status_code'      => 200,
        'template_pending' => true,
        'message'          => 'เตรียมข้อมูลสำหรับเอกสารเซ็น PM เรียบร้อยแล้ว (เทมเพลตไฟล์เอกสารสำหรับเซ็นจะพัฒนาต่อในขั้นถัดไป) / PM sign-off document data is ready (document file template coming next).',
        'document'         => [
            'generated_at'   => $nowDt->format('Y-m-d H:i:s'),
            'board'          => [
                'board_id'   => $row['board_id'],
                'code'       => $row['code'],
                'product'    => $row['product'],
                'zone'       => $row['zone'],
                'zone_label' => $row['zone_label'],
                'sheet'      => $row['sheet'],
                'shelf'      => $row['shelf'],
                'side'       => $row['side'],
                'board_type' => $row['board_type'],
                'status'     => $row['status'],
                'pcs_status' => $row['pcs_status'],
                'created_at' => $row['created_at'],
            ],
            'pm'             => [
                'cycle_ym'      => $row['next_due_ym'],
                'cycle_display' => $row['next_due_display'],
                'pm_status'     => $row['pm_status'],
                'days_until_due'=> $row['days_until_due'],
                'days_overdue'  => $row['days_overdue'],
                'last_pm_at'    => $row['last_pm_at'],
                'last_pm_by'    => $row['last_pm_by'],
                'pm_count'      => $row['pm_count'],
            ],
            'signoff_fields' => ['Prepared By', 'Checked By', 'Approved By'],
        ],
    ];
}
