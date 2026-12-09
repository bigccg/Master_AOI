<?php
/**
 * Replaces the AOI line's data with the "Shelf Master AOI" Excel files.
 *
 *   python3 scripts/shelf-files-to-json.py "<folder>" /tmp/shelf.json
 *   AOI_DB_NAME=aoi_import_trial php scripts/import-shelf-files.php /tmp/shelf.json            # trial database
 *   AOI_DB_NAME=Master_AoI       php scripts/import-shelf-files.php /tmp/shelf.json --real     # the real one
 *
 * For each line in the JSON (aoi, spi, dummy): wipes boards, sheets (Shelf tabs + Magazines) and the topology audit
 * (the AOI line also its programs, program audit and data snapshots), inserts the sheets and boards, and builds the
 * programs of the AOI Defect boards. Zones, operators and backup settings are kept. One transaction per line: a
 * failure leaves that line as it was.
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

$json = $argv[1] ?? '';
$real = in_array('--real', $argv, true);
$target = (string)(getenv('AOI_DB_NAME') ?: 'Master_AoI');
if (!is_file($json)) {
    fwrite(STDERR, "usage: php scripts/import-shelf-files.php <shelf.json> [--real]\n");
    exit(2);
}
if (strcasecmp($target, 'Master_AoI') === 0 && !$real) {
    fwrite(STDERR, "Refusing: the target is the real Master_AoI. Pass --real to confirm, or set AOI_DB_NAME to a trial database.\n");
    exit(2);
}
$data = json_decode((string)file_get_contents($json), true, 512, JSON_THROW_ON_ERROR);
$pdo = db();
echo "Target database: $target" . PHP_EOL;

$palette = ['bg-sky-500', 'bg-emerald-500', 'bg-amber-400', 'bg-violet-600', 'bg-lime-500', 'bg-blue-500'];
$now = date('Y-m-d H:i:s');

/**
 * Replaces one data line: clears its boards, Shelf tabs, Magazines and topology audit (the AOI line also its programs,
 * program audit and snapshots), then inserts $sheets and $boards. One transaction per line.
 */
function importLine(PDO $pdo, string $line, array $sheets, array $boards, array $palette, string $now): void
{
    $t = static fn(string $base): string => lineTable($line, $base);
    $existing = [];
    foreach ($pdo->query('SELECT sheet_key, label, dot_color FROM ' . $t('sheets')) as $r) {
        $existing[$r['sheet_key']] = $r;
    }
    $pdo->beginTransaction();
    try {
        $clear = [$t('boards'), $t('sheet_magazines'), $t('sheets'), $t('topology_audit')];
        if ($line === 'aoi') {
            array_push($clear, 'aoi_program_audit', 'aoi_programs', 'aoi_data_snapshots');
        }
        foreach ($clear as $table) {
            echo "  [$line] cleared $table (" . $pdo->exec("DELETE FROM $table") . ' rows)' . PHP_EOL;
        }
        $zoneOrder = [];
        $maxShelf = [];
        foreach ($boards as $b) {
            $maxShelf[$b['sheet']] = max($maxShelf[$b['sheet']] ?? 0, (int)$b['shelf_no']);
        }
        $insSheet = $pdo->prepare('INSERT INTO ' . $t('sheets') . ' (sheet_key, zone_key, label, shelf_prefix, dot_color, sort_order, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)');
        $insMag = $pdo->prepare('INSERT INTO ' . $t('sheet_magazines') . ' (sheet, magazines) VALUES (?, ?)');
        foreach ($sheets as $i => $s) {
            $zoneOrder[$s['zone']] = ($zoneOrder[$s['zone']] ?? 0) + 10;
            $old = $existing[$s['key']] ?? null;
            $insSheet->execute([$s['key'], $s['zone'], $old['label'] ?? $s['key'], $s['prefix'], $old['dot_color'] ?? $palette[$i % count($palette)], $zoneOrder[$s['zone']], $now]);
            // the size in the name (CA150, P1_350) is the capacity; never fewer Magazines than the shelves in use need
            $cap = preg_match('/(\d{3})/', $s['key'], $m) ? (int)ceil((int)$m[1] / MAGAZINE_SIZE) : 1;
            $insMag->execute([$s['key'], max(1, $cap, (int)ceil(($maxShelf[$s['key']] ?? 0) / MAGAZINE_SIZE))]);
        }
        $ins = $pdo->prepare('INSERT INTO ' . $t('boards') . ' (zone, sheet, code, shelf, shelf_no, product, board_type, status, pcs_status, created_at, side, defects, mag_slot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        foreach ($boards as $b) {
            $defects = (string)$b['defects'];
            if ($defects !== '') {
                $chk = validateAndNormalizeDefects($defects);
                if (!$chk['valid']) {
                    throw new RuntimeException("invalid defects '$defects' on {$b['code']}");
                }
                $defects = $chk['normalized'];
            }
            $ins->execute([
                $b['zone'], $b['sheet'], $b['code'], $b['shelf'], $b['shelf_no'], $b['product'], $b['board_type'], $b['status'],
                $b['pcs_status'], $b['created_at'] ?? $now, $b['side'], $defects === '' ? null : $defects, magazineSlotText($b['sheet'], (int)$b['shelf_no']),
            ]);
        }
        $pdo->commit();
        echo "  [$line] inserted " . count($sheets) . ' sheets, ' . count($boards) . ' boards' . PHP_EOL;
    } catch (Throwable $e) {
        $pdo->rollBack();
        fwrite(STDERR, "FAILED on the $line line, nothing changed there: " . $e->getMessage() . PHP_EOL);
        exit(1);
    }
}

importLine($pdo, 'aoi', $data['sheets'], $data['boards'], $palette, $now);
foreach (['spi', 'dummy'] as $line) {
    if (!empty($data['lines'][$line]['boards'])) {
        importLine($pdo, $line, $data['lines'][$line]['sheets'], $data['lines'][$line]['boards'], $palette, $now);
    }
}

$made = syncProgramsFromMasterBoards($pdo);
echo "  programs created from Defect boards: $made" . PHP_EOL;
echo "Done." . PHP_EOL;
