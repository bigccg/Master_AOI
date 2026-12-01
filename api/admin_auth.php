<?php
/**
 * API Endpoint: Administrator Authentication via AJAX
 * Handles login, ip_login, logout, and session status checks without page reloads.
 *
 * GET  /api/admin_auth.php                   -> returns { success: true, is_admin, configured, admin_auth, csrf }
 * POST /api/admin_auth.php (action=login)    -> password login
 * POST /api/admin_auth.php (action=ip_login) -> restore IP auto-login for allowed IP in ip_or_password mode
 * POST /api/admin_auth.php (action=logout)   -> signs out (including IP-based session)
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/admin-auth.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    echo json_encode([
        'success'    => true,
        'is_admin'   => isAdmin(),
        'configured' => adminConfigured(),
        'admin_auth' => adminAuthMeta(),
        'csrf'       => csrf(),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($method !== 'POST') {
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'error'   => 'ไม่อนุญาตให้เรียกด้วยเมธอดนี้ (รองรับเฉพาะ GET และ POST) / Method not allowed.',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// Support JSON input or Form POST
$input = $_POST;
$rawBody = file_get_contents('php://input');
if (!empty($rawBody) && ($json = json_decode($rawBody, true)) && is_array($json)) {
    $input = array_merge($input, $json);
}

$action = (string)($input['action'] ?? 'login');
$token  = (string)($input['csrf'] ?? '');

if (!hash_equals(csrf(), $token)) {
    http_response_code(403);
    echo json_encode([
        'success'    => false,
        'error'      => ADMIN_FORM_EXPIRED_ERROR,
        'csrf'       => csrf(),
        'is_admin'   => isAdmin(),
        'admin_auth' => adminAuthMeta(),
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'logout') {
    adminSignOut();
    echo json_encode([
        'success'    => true,
        'is_admin'   => false,
        'admin_auth' => adminAuthMeta(),
        'message'    => 'ออกจากระบบผู้ดูแลเรียบร้อยแล้ว / Signed out successfully.',
        'csrf'       => csrf(),
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'ip_login') {
    if (isClientIpAllowed() && adminConfig()['mode'] === 'ip_or_password') {
        if (!headers_sent()) {
            session_regenerate_id(true);
        }
        unset($_SESSION['aoi_admin_ip_signed_out']);
        $_SESSION['aoi_admin'] = ['since' => time(), 'seen' => time(), 'fp' => adminHashFingerprint()];
        echo json_encode([
            'success'    => true,
            'is_admin'   => true,
            'admin_auth' => adminAuthMeta(),
            'message'    => 'เข้าสู่ระบบผู้ดูแลสำเร็จ / Signed in as administrator.',
            'csrf'       => csrf(),
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    http_response_code(403);
    echo json_encode([
        'success'    => false,
        'error'      => ADMIN_IP_NOT_ALLOWED_ERROR,
        'is_admin'   => isAdmin(),
        'admin_auth' => adminAuthMeta(),
        'csrf'       => csrf(),
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'login') {
    $password = (string)($input['password'] ?? '');
    if (trim($password) === '') {
        http_response_code(422);
        echo json_encode([
            'success'    => false,
            'error'      => ADMIN_EMPTY_PASSWORD_ERROR,
            'is_admin'   => false,
            'admin_auth' => adminAuthMeta(),
            'csrf'       => csrf(),
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $lockLeft = adminLockLeft();
    if ($lockLeft > 0) {
        http_response_code(429);
        echo json_encode([
            'success'    => false,
            'error'      => adminLockedMessage($lockLeft),
            'locked'     => $lockLeft,
            'is_admin'   => false,
            'admin_auth' => adminAuthMeta(),
            'csrf'       => csrf(),
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $res = adminSignIn($password);
    if ($res['ok']) {
        echo json_encode([
            'success'    => true,
            'is_admin'   => true,
            'admin_auth' => adminAuthMeta(),
            'message'    => 'เข้าสู่ระบบผู้ดูแลสำเร็จ / Signed in as administrator.',
            'csrf'       => csrf(),
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $status = !adminConfigured() ? 503 : (($res['locked'] ?? 0) > 0 ? 429 : 401);
    http_response_code($status);
    echo json_encode([
        'success'    => false,
        'error'      => $res['error'],
        'locked'     => $res['locked'] ?? 0,
        'is_admin'   => false,
        'admin_auth' => adminAuthMeta(),
        'csrf'       => csrf(),
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

http_response_code(400);
echo json_encode([
    'success'    => false,
    'error'      => 'คำสั่งไม่ถูกต้อง / Invalid action.',
    'is_admin'   => isAdmin(),
    'admin_auth' => adminAuthMeta(),
    'csrf'       => csrf(),
], JSON_UNESCAPED_UNICODE);
