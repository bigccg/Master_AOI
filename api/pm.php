<?php
/**
 * API Endpoint: AOI Preventive Maintenance (PM) List, KPI & Due Month Options
 * GET /api/pm.php?q=...&zone=...&status=...&due_month=...&sort=...&dir=...&page=...&limit=...
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/pm-data.php';

if (!headers_sent()) {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'error'   => 'ไม่อนุญาตให้เรียกด้วยเมธอดนี้ (รองรับเฉพาะ GET) / Method not allowed (GET required).',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$pdo = db();

$search   = trim(qs('q', qs('search')));
$zoneF    = trim(qs('zone', 'ALL'));
$statusF  = trim(qs('status', 'ALL'));
$dueMonth = trim(qs('due_month', 'ALL'));
if ($dueMonth !== 'ALL' && !preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $dueMonth)) {
    $dueMonth = 'ALL';
}

$allowedSort = ['urgency', 'next_due', 'code', 'product', 'shelf', 'last_pm'];
$sort = qs('sort', 'urgency');
if (!in_array($sort, $allowedSort, true)) {
    $sort = 'urgency';
}
$dir = (strtolower(qs('dir', 'asc')) === 'desc') ? 'desc' : 'asc';

$rawLimit = qs('limit', '50');
$isAll    = strtolower($rawLimit) === 'all';
$limit    = $isAll ? MAX_ALL_ROWS : max(1, min(500, (int)$rawLimit));
$page     = max(1, (int)qs('page', '1'));
$offset   = max(0, (int)qs('offset', (string)(($page - 1) * $limit)));

$res = fetchPmList($pdo, [
    'search'    => $search,
    'zone'      => $zoneF,
    'status'    => $statusF,
    'due_month' => $dueMonth,
], $sort, $dir, $limit, $offset);

echo json_encode($res, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
