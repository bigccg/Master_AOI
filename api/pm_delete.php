<?php
/**
 * API Endpoint: Undo / Delete Latest PM Log Record (Admin Only, Strict LIFO)
 * POST /api/pm_delete.php
 * Body (JSON or Form POST): { csrf, log_id }
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/admin-auth.php';
require_once __DIR__ . '/../includes/pm-data.php';

if (!headers_sent()) {
    header('Content-Type: application/json; charset=utf-8');
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'errors'  => ['ไม่อนุญาตให้เรียกด้วยเมธอดนี้ (รองรับเฉพาะ POST) / Method not allowed (POST required).'],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

requireAdminJson();

$input   = $_POST;
$rawBody = file_get_contents('php://input');
if (!empty($rawBody)) {
    $json = json_decode($rawBody, true);
    if (is_array($json)) {
        $input = array_merge($input, $json);
    }
}

$csrfToken = (string)($input['csrf'] ?? '');
if (!hash_equals(csrf(), $csrfToken)) {
    http_response_code(403);
    echo json_encode([
        'success' => false,
        'errors'  => ['เซสชันหมดอายุหรือโทเค็นความปลอดภัยไม่ถูกต้อง กรุณารีเฟรชหน้าเว็บแล้วลองใหม่ / Invalid CSRF token. Please refresh the page and retry.'],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$pdo   = db();
$logId = (int)($input['log_id'] ?? 0);
$res   = deletePmLog($pdo, $logId);

if (!$res['success']) {
    http_response_code($res['status_code'] ?? 422);
    echo json_encode([
        'success' => false,
        'errors'  => $res['errors'],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

echo json_encode([
    'success'    => true,
    'message'    => $res['message'],
    'board_id'   => $res['board_id'],
    'row'        => $res['row'],
    'pm_summary' => $res['pm_summary'],
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
