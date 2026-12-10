<?php
/**
 * API Endpoint: Record PM Completion for an AOI Board
 * POST /api/pm_complete.php
 * Body (JSON or Form POST): { csrf, board_id, completed_by, note?, allow_early? }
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

$pdo         = db();
$boardId     = (int)($input['board_id'] ?? 0);
$completedBy = (string)($input['completed_by'] ?? '');
$note        = (string)($input['note'] ?? '');
$wantEarly   = !empty($input['allow_early']) && $input['allow_early'] !== '0' && $input['allow_early'] !== 'false';
$allowEarly  = $wantEarly && isAdmin();

$res = recordPmCompletion($pdo, $boardId, $completedBy, $note, $allowEarly);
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
    'log'        => $res['log'],
    'row'        => $res['row'],
    'pm_summary' => $res['pm_summary'],
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
