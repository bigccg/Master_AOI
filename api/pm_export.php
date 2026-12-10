<?php
/**
 * API Endpoint: Export PM Sign-Off Document (QF-P1-PDS-1277 REV.1 .xlsx & JSON preview)
 *
 * Modes:
 *   1. Bulk Excel export (combined all/filtered/action_needed items, auto multi-page 33 rows/sheet):
 *      GET /api/pm_export.php?mode=bulk&scope=all|action_needed|filtered&zone=...&status=...&due_month=...&q=...&sort=...&dir=...
 *   2. Single-board Excel export (locked until 7-day advance warning window):
 *      GET /api/pm_export.php?board_id=<id>&format=xlsx
 *   3. Single-board JSON preview (used by PmExportModal before downloading .xlsx):
 *      GET /api/pm_export.php?board_id=<id>[&format=json]
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/pm-data.php';
require_once __DIR__ . '/../includes/pm-xlsx-export.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'errors'  => ['ไม่อนุญาตให้เรียกด้วยเมธอดนี้ (รองรับเฉพาะ GET) / Method not allowed (GET required).'],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$pdo    = db();
$mode   = strtolower(trim(qs('mode', '')));
$format = strtolower(trim(qs('format', 'json')));

/**
 * Stream binary .xlsx response with safe filename and no-cache headers.
 */
function streamPmXlsxResponse(string $bytes, string $filename): void
{
    $safeName = preg_replace('/[^A-Za-z0-9._-]/', '_', $filename);
    if (!is_string($safeName) || $safeName === '') {
        $safeName = 'QF-P1-PDS-1277_AOI_PM.xlsx';
    }
    if (!headers_sent()) {
        header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        header('Content-Disposition: attachment; filename="' . $safeName . '"');
        header('Content-Length: ' . strlen($bytes));
        header('Cache-Control: no-store, no-cache, must-revalidate');
        header('Pragma: no-cache');
        header('X-Content-Type-Options: nosniff');
    }
    echo $bytes;
    exit;
}

// ──────────────────────────────────────────────
// 1. Bulk Export (.xlsx combined document)
// ──────────────────────────────────────────────
if ($mode === 'bulk') {
    $scope = strtolower(trim(qs('scope', 'all')));
    if (!in_array($scope, ['all', 'action_needed', 'filtered'], true)) {
        $scope = 'all';
    }

    $allowedSort = ['urgency', 'next_due', 'code', 'product', 'shelf', 'last_pm'];
    $sort = qs('sort', 'urgency');
    if (!in_array($sort, $allowedSort, true)) {
        $sort = 'urgency';
    }
    $dir = (strtolower(qs('dir', 'asc')) === 'desc') ? 'desc' : 'asc';

    if ($scope === 'all') {
        $filters = [
            'search'    => '',
            'zone'      => 'ALL',
            'status'    => 'ALL',
            'due_month' => 'ALL',
        ];
    } elseif ($scope === 'action_needed') {
        $filters = [
            'search'    => '',
            'zone'      => trim(qs('zone', 'ALL')),
            'status'    => 'ACTION_NEEDED',
            'due_month' => 'ALL',
        ];
    } else {
        $dueMonth = trim(qs('due_month', 'ALL'));
        if ($dueMonth !== 'ALL' && !preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $dueMonth)) {
            $dueMonth = 'ALL';
        }
        $filters = [
            'search'    => trim(qs('q', qs('search'))),
            'zone'      => trim(qs('zone', 'ALL')),
            'status'    => trim(qs('status', 'ALL')),
            'due_month' => $dueMonth,
        ];
    }

    $listRes = fetchPmList($pdo, $filters, $sort, $dir, MAX_ALL_ROWS, 0);
    $rows    = $listRes['data'];

    try {
        $bytes = buildPmXlsxFromTemplate($rows, 'AOI');
    } catch (Throwable $e) {
        if (!headers_sent()) {
            header('Content-Type: application/json; charset=utf-8');
        }
        http_response_code(500);
        echo json_encode([
            'success' => false,
            'errors'  => ['ไม่สามารถสร้างไฟล์ Excel เอกสาร PM ได้: ' . $e->getMessage()],
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $stamp    = pmNow()->format('Ymd_His');
    $suffix   = $scope === 'action_needed' ? 'Due7d' : ($scope === 'filtered' ? 'Filtered' : 'All');
    $filename = "QF-P1-PDS-1277_AOI_PM_{$suffix}_{$stamp}.xlsx";
    streamPmXlsxResponse($bytes, $filename);
}

// ──────────────────────────────────────────────
// 2 & 3. Single-Board Export (.xlsx or JSON preview)
// ──────────────────────────────────────────────
$boardId = (int)qs('board_id', '0');
if ($boardId <= 0) {
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }
    http_response_code(422);
    echo json_encode([
        'success' => false,
        'errors'  => ['กรุณาระบุ board_id ที่ถูกต้อง หรือใช้ mode=bulk / Valid board_id or mode=bulk is required.'],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$res = buildPmExportPayload($pdo, $boardId);
if (!$res['success']) {
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }
    http_response_code($res['status_code'] ?? 422);
    echo json_encode([
        'success' => false,
        'errors'  => $res['errors'],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($format === 'xlsx') {
    $row = fetchSinglePmRow($pdo, $boardId);
    try {
        $bytes = buildPmXlsxFromTemplate($row !== null ? [$row] : [], 'AOI');
    } catch (Throwable $e) {
        if (!headers_sent()) {
            header('Content-Type: application/json; charset=utf-8');
        }
        http_response_code(500);
        echo json_encode([
            'success' => false,
            'errors'  => ['ไม่สามารถสร้างไฟล์ Excel เอกสาร PM ได้: ' . $e->getMessage()],
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $codePart = preg_replace('/[^A-Za-z0-9_-]/', '_', (string)($row['code'] ?? ('board_' . $boardId)));
    $stamp    = pmNow()->format('Ymd');
    streamPmXlsxResponse($bytes, "QF-P1-PDS-1277_{$codePart}_{$stamp}.xlsx");
}

if (!headers_sent()) {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
}

echo json_encode([
    'success'          => true,
    'template_pending' => false,
    'message'          => 'พร้อมดาวน์โหลดเอกสารฟอร์ม QF-P1-PDS-1277 REV.1 (.xlsx) สำหรับนำไปเซ็น / Ready to download QF-P1-PDS-1277 REV.1 (.xlsx) sign-off sheet.',
    'document'         => $res['document'],
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
