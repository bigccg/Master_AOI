<?php
/**
 * API Endpoint: Frontend Bootstrap Payload for Astro + React
 * GET /api/bootstrap.php
 * Returns CSRF token, admin state, topology, constants, next Number Code, and program technician options.
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/admin-auth.php';
require_once __DIR__ . '/../includes/programs-data.php';
require_once __DIR__ . '/../includes/backup-manager.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    http_response_code(405);
    echo json_encode(['success' => false, 'errors' => ['Method not allowed (GET required).']], JSON_UNESCAPED_UNICODE);
    exit;
}

$pdo = db();

// Ensure current month's automatic data snapshot exists once the database has board records
try {
    if ((bool)$pdo->query('SELECT 1 FROM boards LIMIT 1')->fetchColumn()) {
        ensureMonthlyAutoSnapshot($pdo);
    }
} catch (Throwable $e) {
    // Non-fatal: never block normal bootstrap
}

$nextCode = '';
try {
    $nextCode = nextNumberCode($pdo);
} catch (RuntimeException $e) {
    $nextCode = '';
}

echo json_encode([
    'success'          => true,
    'csrf'             => csrf(),
    'is_admin'         => isAdmin(),
    'admin_configured' => adminConfigured(),
    'admin_auth'       => adminAuthMeta(),
    'line_name'        => LINE_NAME,
    'shift_label'      => SHIFT_LABEL,
    'magazine_size'    => MAGAZINE_SIZE,
    'magazine_limit'   => MAGAZINE_LIMIT,
    'rack_per_page'    => RACK_PER_PAGE,
    'per_page'         => PER_PAGE,
    'next_code'        => $nextCode,
    'topology'         => topologyForJs(),
    'constants'        => [
        'board_types'          => BOARD_TYPES,
        'board_sides'          => BOARD_SIDES,
        'other_options'        => OTHER_OPTIONS,
        'other_no_class'       => OTHER_NO_CLASS,
        'defect_labels'        => DEFECT_LABELS,
        'sheet_dot_palette'    => SHEET_DOT_PALETTE,
        'program_stages'       => PROGRAM_STAGES,
        'program_stage_status' => PROGRAM_STAGE_STATUS,
        'program_machines'     => PROGRAM_MACHINES,
        'program_sides'        => PROGRAM_SIDES,
    ],
    'programs'         => [
        'owners'    => fetchProgramOwners($pdo),
        'operators' => fetchProgramOperatorOptions($pdo),
    ],
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
