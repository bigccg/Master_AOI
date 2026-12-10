<?php
/**
 * API Endpoint: page bootstrap for the React views — the PHP state AOI's pages hand to their JS (window.*).
 * GET /api/bootstrap.php?page=board&zone=...&sheet=...  -> components/layout/scripts.php (zone / sheet resolved by includes/request.php)
 * GET /api/bootstrap.php?page=programs                   -> components/programs/scripts.php
 * Returns JSON: { success: true, data: { csrfToken, isAdmin, ... } }
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/admin-auth.php';
require_once __DIR__ . '/../includes/pm-data.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'ไม่อนุญาตให้เรียกด้วยเมธอดนี้ (รองรับเฉพาะ GET) / Method not allowed (GET required).'], JSON_UNESCAPED_UNICODE);
    exit;
}

$view = qs('page', 'board');   // read before includes/request.php, which reuses $page for the table page number

if ($view === 'programs') {
    require_once __DIR__ . '/../includes/programs-data.php';
    $pdo  = db();
    $data = [
        'csrfToken'          => csrf(),
        'isAdmin'            => isAdmin(),
        'defectLabels'       => DEFECT_LABELS,
        'otherNoClass'       => OTHER_NO_CLASS,
        'perPage'            => PER_PAGE,
        'programStages'      => PROGRAM_STAGES,
        'programMachines'    => PROGRAM_MACHINES,
        'programStageStatus' => PROGRAM_STAGE_STATUS,
        'programSides'       => PROGRAM_SIDES,
        'programOwners'      => fetchProgramOwners($pdo),
        'programOperators'   => fetchProgramOperatorOptions($pdo),
        'pmSummary'          => fetchPmSummaryCounts($pdo),
    ];
} elseif ($view === 'pm') {
    require_once __DIR__ . '/../includes/programs-data.php';
    $pdo  = db();
    $data = [
        'csrfToken'   => csrf(),
        'isAdmin'     => isAdmin(),
        'defectLabels'=> DEFECT_LABELS,
        'otherNoClass'=> OTHER_NO_CLASS,
        'perPage'     => PER_PAGE,
        'topology'    => topologyForJs(),
        'pmOperators' => fetchProgramOperatorOptions($pdo),
        'pmSummary'   => fetchPmSummaryCounts($pdo),
    ];
} elseif ($view === 'board') {
    require __DIR__ . '/../includes/request.php';   // $zone, $sheet, $pdo, $isAdmin exactly as AOI index.php resolves them
    try {
        $nextCode = nextNumberCode($pdo);
    } catch (RuntimeException $e) {
        $nextCode = '';   // as includes/page-data.php: the month's Number Codes are used up
    }
    $data = [
        'csrfToken'    => csrf(),
        'isAdmin'      => (bool)$isAdmin,
        'zone'         => $zone,
        'sheet'        => $sheet,
        'nextCode'     => $nextCode,
        'topology'     => topologyForJs(),
        'defectLabels' => DEFECT_LABELS,
        'otherNoClass' => OTHER_NO_CLASS,
        'perPage'      => PER_PAGE,
        'pmSummary'    => fetchPmSummaryCounts($pdo),
    ];
} else {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Unknown page (board, programs or pm).'], JSON_UNESCAPED_UNICODE);
    exit;
}

// JSON_HEX_TAG / _AMP as AOI's inline <script>: admin-entered labels stay inert wherever the JSON ends up
echo json_encode(['success' => true, 'data' => $data], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP);
