<?php
/**
 * API Endpoint: Fetch PM Completion History for an AOI Board
 * GET /api/pm_history.php?board_id=<id>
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
        'errors'  => ['ไม่อนุญาตให้เรียกด้วยเมธอดนี้ (รองรับเฉพาะ GET) / Method not allowed (GET required).'],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$boardId = (int)qs('board_id', '0');
if ($boardId <= 0) {
    http_response_code(422);
    echo json_encode([
        'success' => false,
        'errors'  => ['กรุณาระบุ board_id ที่ถูกต้อง / Valid board_id is required.'],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$pdo = db();
$res = fetchBoardPmHistory($pdo, $boardId);
if (!$res['success']) {
    http_response_code($res['status_code'] ?? 404);
    echo json_encode([
        'success' => false,
        'errors'  => $res['errors'],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

echo json_encode([
    'success' => true,
    'board'   => $res['board'],
    'logs'    => $res['logs'],
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
