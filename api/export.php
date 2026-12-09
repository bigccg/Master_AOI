<?php
/**
 * API Endpoint: Export Station download / live preview — what AOI serves from index.php via includes/export.php.
 * GET /api/export.php?export_preview=1&zones=...&sheets=...    -> JSON counts + period / zone / sheet metadata
 * GET /api/export.php?export=1&format=xlsx|csv&zones=...&...    -> .xlsx workbook or CSV attachment
 * Query = AOI export-station.js buildExportStationQueryParams(); zone / sheet / filters fall back as in includes/request.php.
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/admin-auth.php';

if (!isset($_GET['export']) && !isset($_GET['export_preview'])) {
    http_response_code(400);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['success' => false, 'error' => 'Missing export or export_preview.'], JSON_UNESCAPED_UNICODE);
    exit;
}

require __DIR__ . '/../includes/request.php';   // $pdo, $zone, $sheet, filters, sort — as AOI index.php
require __DIR__ . '/../includes/export.php';    // answers ?export_preview=1 / ?export=1 and exits
