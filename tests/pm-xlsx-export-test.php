<?php
/**
 * Automated Test Suite for QF-P1-PDS-1277-1.xlsx Template-Cloning PM Exporter
 *
 * Run via CLI:
 *   php tests/pm-xlsx-export-test.php
 */

declare(strict_types=1);

if (php_sapi_name() !== 'cli') {
    http_response_code(403);
    exit('CLI only');
}

require_once __DIR__ . '/../includes/pm-xlsx-export.php';

$passed = 0;
$failed = 0;

function ok(string $label, bool $cond, string $detail = ''): void
{
    global $passed, $failed;
    if ($cond) {
        $passed++;
        echo "  PASS  {$label}\n";
    } else {
        $failed++;
        echo "  FAIL  {$label}" . ($detail !== '' ? " -> {$detail}" : '') . "\n";
    }
}

function openXlsxBytes(string $bytes): array
{
    $tmp = tempnam(sys_get_temp_dir(), 'pm_xlsx_test_');
    file_put_contents($tmp, $bytes);
    $zip = new ZipArchive();
    $res = $zip->open($tmp);
    if ($res !== true) {
        @unlink($tmp);
        throw new RuntimeException('Failed to open generated xlsx zip');
    }
    $entries = [];
    for ($i = 0; $i < $zip->numFiles; $i++) {
        $name = $zip->getNameIndex($i);
        $entries[$name] = $zip->getFromIndex($i);
    }
    $zip->close();
    @unlink($tmp);
    return $entries;
}

function makeSampleRows(int $count): array
{
    $sheets = ['CD300', 'A150_Gen', 'B200_Gen', 'C250_Gen'];
    $rows = [];
    for ($i = 1; $i <= $count; $i++) {
        $rows[] = [
            'board_id'         => $i,
            'code'             => sprintf('AOI-P1-25-01-%03d', $i),
            'product'          => $i === 2 ? 'PROD & <TEST> ไทย' : sprintf('MODEL-%03d', $i),
            'sheet'            => $sheets[($i - 1) % count($sheets)],
            'created_at'       => '2025-01-15 09:00:00',
            'last_pm_at'       => ($i % 2 === 1) ? '2025-04-10 14:30:00' : null,
            'next_due_display' => '07/25',
        ];
    }
    return $rows;
}

function allXmlValid(array $entries): bool
{
    foreach ($entries as $name => $content) {
        if (substr($name, -4) === '.xml' || substr($name, -5) === '.rels') {
            $dom = new DOMDocument();
            if (!@$dom->loadXML($content)) {
                echo "        Invalid XML in {$name}\n";
                return false;
            }
        }
    }
    return true;
}

$origEntries = openXlsxBytes((string)file_get_contents(PM_XLSX_TEMPLATE_PATH));

echo "1. Empty Export (0 rows -> 1 clean blank page):\n";
$e0 = openXlsxBytes(buildPmXlsxFromTemplate([]));
ok('All XML entries well-formed (0 rows)', allXmlValid($e0));
ok('Dimension is A1:K40', strpos($e0['xl/worksheets/sheet1.xml'], '<dimension ref="A1:K40"/>') !== false);
ok('No rowBreaks on single page', strpos($e0['xl/worksheets/sheet1.xml'], '<rowBreaks') === false);
ok('Process :  AOI written in A2', strpos($e0['xl/worksheets/sheet1.xml'], 'Process :  AOI') !== false);
ok('Print_Area stays REV.1!$A$1:$K$40', strpos($e0['xl/workbook.xml'], 'REV.1!$A$1:$K$40') !== false);

echo "\n2. Exact Single-Page Boundary (33 rows -> 1 page, 40 rows):\n";
$e33 = openXlsxBytes(buildPmXlsxFromTemplate(makeSampleRows(33)));
ok('All XML entries well-formed (33 rows)', allXmlValid($e33));
ok('Dimension is A1:K40', strpos($e33['xl/worksheets/sheet1.xml'], '<dimension ref="A1:K40"/>') !== false);
ok('No rowBreaks at 33 rows', strpos($e33['xl/worksheets/sheet1.xml'], '<rowBreaks') === false);
ok('42 merged cells preserved', strpos($e33['xl/worksheets/sheet1.xml'], '<mergeCells count="42">') !== false);
ok('Special XML chars & Thai escaped properly', strpos($e33['xl/worksheets/sheet1.xml'], 'PROD &amp; &lt;TEST&gt; ไทย') !== false);
ok('Row 6 contains MODEL-001, CD300, 15/01/25, 10/04/25, 07/25',
    strpos($e33['xl/worksheets/sheet1.xml'], '<c r="B6" s="27" t="inlineStr"><is><t>MODEL-001</t></is></c>') !== false
    && strpos($e33['xl/worksheets/sheet1.xml'], '<c r="G6" s="9" t="inlineStr"><is><t>CD300</t></is></c>') !== false
    && strpos($e33['xl/worksheets/sheet1.xml'], '<c r="H6" s="9" t="inlineStr"><is><t>15/01/25</t></is></c>') !== false
    && strpos($e33['xl/worksheets/sheet1.xml'], '<c r="I6" s="9" t="inlineStr"><is><t>10/04/25</t></is></c>') !== false
    && strpos($e33['xl/worksheets/sheet1.xml'], '<c r="J6" s="9" t="inlineStr"><is><t>07/25</t></is></c>') !== false
);
ok('Row 7 (no last_pm_at) leaves I7 empty with style s="9"', strpos($e33['xl/worksheets/sheet1.xml'], '<c r="I7" s="9"/>') !== false);
ok('Row 38 has item #33 (MODEL-033)', strpos($e33['xl/worksheets/sheet1.xml'], '<c r="B38" s="27" t="inlineStr"><is><t>MODEL-033</t></is></c>') !== false);

echo "\n3. Multi-Page Overflow (34 rows -> 2 identical 40-row pages with Page Break):\n";
$e34 = openXlsxBytes(buildPmXlsxFromTemplate(makeSampleRows(34)));
ok('All XML entries well-formed (34 rows)', allXmlValid($e34));
ok('Dimension expanded to A1:K80', strpos($e34['xl/worksheets/sheet1.xml'], '<dimension ref="A1:K80"/>') !== false);
ok('Print_Area expanded to REV.1!$A$1:$K$80', strpos($e34['xl/workbook.xml'], 'REV.1!$A$1:$K$80') !== false);
ok('84 merged cells (42 x 2 pages)', strpos($e34['xl/worksheets/sheet1.xml'], '<mergeCells count="84">') !== false);
ok('Page 2 header merges shifted (B44:D45, J80:K80)',
    strpos($e34['xl/worksheets/sheet1.xml'], '<mergeCell ref="B44:D45"/>') !== false
    && strpos($e34['xl/worksheets/sheet1.xml'], '<mergeCell ref="J80:K80"/>') !== false
);
ok('Explicit manual rowBreak at row 40', strpos($e34['xl/worksheets/sheet1.xml'], '<rowBreaks count="1" manualBreakCount="1"><brk id="40" max="16383" man="1"/></rowBreaks>') !== false);
ok('Page 2 row 41 has List Master title (sharedString 11)', strpos($e34['xl/worksheets/sheet1.xml'], '<c r="A41" s="2" t="s"><v>11</v></c>') !== false);
ok('Page 2 row 46 has No. 34 and MODEL-034',
    strpos($e34['xl/worksheets/sheet1.xml'], '<c r="A46" s="26"><v>34</v></c>') !== false
    && strpos($e34['xl/worksheets/sheet1.xml'], '<c r="B46" s="27" t="inlineStr"><is><t>MODEL-034</t></is></c>') !== false
);
ok('Page 2 row 79-80 has Remark (12), REF (13), QF-P1-PDS-1277 REV.1 (18)',
    strpos($e34['xl/worksheets/sheet1.xml'], '<c r="A79" s="6" t="s"><v>12</v></c>') !== false
    && strpos($e34['xl/worksheets/sheet1.xml'], '<c r="A80" s="11" t="s"><v>13</v></c>') !== false
    && strpos($e34['xl/worksheets/sheet1.xml'], '<c r="J80" s="30" t="s"><v>18</v></c>') !== false
);

echo "\n4. 100 Rows (4 pages) & 100% Byte-for-Byte Template Preservation:\n";
$e100 = openXlsxBytes(buildPmXlsxFromTemplate(makeSampleRows(100)));
ok('All XML entries well-formed (100 rows)', allXmlValid($e100));
ok('Dimension A1:K160 and Print_Area REV.1!$A$1:$K$160',
    strpos($e100['xl/worksheets/sheet1.xml'], '<dimension ref="A1:K160"/>') !== false
    && strpos($e100['xl/workbook.xml'], 'REV.1!$A$1:$K$160') !== false
);
ok('3 manual page breaks at 40, 80, 120',
    strpos($e100['xl/worksheets/sheet1.xml'], '<rowBreaks count="3" manualBreakCount="3"><brk id="40" max="16383" man="1"/><brk id="80" max="16383" man="1"/><brk id="120" max="16383" man="1"/></rowBreaks>') !== false
);
ok('styles.xml identical byte-for-byte to original template', $e100['xl/styles.xml'] === $origEntries['xl/styles.xml']);
ok('sharedStrings.xml identical byte-for-byte to original template', $e100['xl/sharedStrings.xml'] === $origEntries['xl/sharedStrings.xml']);
ok('theme1.xml identical byte-for-byte to original template', $e100['xl/theme/theme1.xml'] === $origEntries['xl/theme/theme1.xml']);
ok('printerSettings1.bin identical byte-for-byte to original template', $e100['xl/printerSettings/printerSettings1.bin'] === $origEntries['xl/printerSettings/printerSettings1.bin']);

echo "\n----------------------------------------------\n";
echo "Total: " . ($passed + $failed) . " | Passed: {$passed} | Failed: {$failed}\n";
exit($failed > 0 ? 1 : 0);
