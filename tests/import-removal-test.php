<?php
/**
 * Verifies the Excel Import system has been removed cleanly while Export (.xlsx) stays intact.
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/xlsx-writer.php';

$root = dirname(__DIR__);
$failures = 0;

function check(string $label, bool $ok, string $detail = ''): void
{
    global $failures;
    if ($ok) {
        echo "  PASS: $label\n";
    } else {
        $failures++;
        echo "  FAIL: $label" . ($detail !== '' ? " ($detail)" : '') . "\n";
    }
}

$removedFiles = [
    'api/import_template.php',
    'api/import_preview.php',
    'api/import_commit.php',
    'includes/import-template.php',
    'includes/import-validate.php',
    'includes/xlsx-reader.php',
    'components/import-station.php',
    'assets/js/components/import-station.js',
    'assets/css/components/import-station.css',
    'tests/import-test.php',
];

foreach ($removedFiles as $rel) {
    check("Removed $rel", !file_exists($root . '/' . $rel), 'file still exists');
}

$allConsts = get_defined_constants(true)['user'] ?? [];
$importConsts = array_values(array_filter(array_keys($allConsts), static fn(string $name): bool => strpos($name, 'IMPORT_') === 0));
check('Zero IMPORT_* constants defined', empty($importConsts), implode(', ', $importConsts));

$mem = new PDO('sqlite::memory:');
$mem->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$mem->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
runMigrations($mem);
topology($mem, true);

$bytes = buildXlsxWorkbookBytes([buildMasterBoardsSheet([], 'test')]);
check('xlsx-writer generates valid ZIP/XLSX bytes', strncmp($bytes, "PK\x03\x04", 4) === 0 && strlen($bytes) > 200);

exit($failures === 0 ? 0 : 1);
