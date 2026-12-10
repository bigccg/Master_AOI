<?php
/**
 * AOI PM Excel (.xlsx) Export via Template-Cloning of QF-P1-PDS-1277-1.xlsx
 *
 * Pure-PHP implementation requiring ONLY standard PHP + zlib (gzinflate / gzdeflate / crc32)
 * — zero dependency on ext-zip (ZipArchive) and zero temp files, so it runs identically on
 * Docker PHP, XAMPP (PHP 7.x/8.x), and CLI.
 *
 * Clones the exact OOXML structure, styles, fonts (Angsana New + Wingdings 2), borders,
 * merged cells, column widths, row heights, margins, and A4 portrait 95% print setup from
 * `assets/templates/QF-P1-PDS-1277-1.xlsx` (`REV.1`, A1:K40, 33 data rows per form page).
 *
 * When rows exceed 33 items, clones full 40-row form pages vertically (A41:K80, A81:K120, ...)
 * with explicit ECMA-376 `<rowBreaks>` every 40 rows and expands `_xlnm.Print_Area` so every
 * printed page matches the original QF-P1-PDS-1277 REV.1 form 100%.
 */

declare(strict_types=1);

const PM_XLSX_TEMPLATE_PATH = __DIR__ . '/../assets/templates/QF-P1-PDS-1277-1.xlsx';
const PM_XLSX_ROWS_PER_PAGE = 33;
const PM_XLSX_FORM_HEIGHT   = 40;

/**
 * Strip illegal XML 1.0 control characters and escape special XML entities.
 */
function pmXlsxEscape(string $value): string
{
    $clean = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value);
    if ($clean === null) {
        $clean = $value;
    }
    return htmlspecialchars($clean, ENT_XML1 | ENT_QUOTES, 'UTF-8');
}

/**
 * Build a SpreadsheetML inlineStr cell preserving its exact template style index.
 */
function pmXlsxInlineCell(string $ref, int $styleIdx, string $value): string
{
    if ($value === '') {
        return '<c r="' . $ref . '" s="' . $styleIdx . '"/>';
    }
    $escaped  = pmXlsxEscape($value);
    $preserve = (preg_match('/^\s|\s$/u', $value) === 1) ? ' xml:space="preserve"' : '';
    return '<c r="' . $ref . '" s="' . $styleIdx . '" t="inlineStr"><is><t' . $preserve . '>' . $escaped . '</t></is></c>';
}

/**
 * Format a datetime/date string ('YYYY-MM-DD ...') as 'DD/MM/YY' for Issue Master date & Last PM columns.
 */
function pmXlsxFormatDate(?string $dateStr): string
{
    $raw = trim((string)$dateStr);
    if ($raw === '') {
        return '';
    }
    if (preg_match('/^(\d{4})-(\d{2})-(\d{2})/', $raw, $m)) {
        return $m[3] . '/' . $m[2] . '/' . substr($m[1], 2, 2);
    }
    return $raw;
}

/**
 * Shift row index and every cell reference inside a single template `<row>...</row>` XML block by +$offset.
 */
function pmXlsxShiftRowXml(string $rowXml, int $offset): string
{
    if ($offset === 0) {
        return $rowXml;
    }
    $shifted = preg_replace_callback('/(<row\s+[^>]*\br=")(\d+)(")/', static function (array $m) use ($offset): string {
        return $m[1] . ((int)$m[2] + $offset) . $m[3];
    }, $rowXml, 1);

    if ($shifted === null) {
        $shifted = $rowXml;
    }

    $shifted = preg_replace_callback('/(<c\s+[^>]*\br=")([A-Z]+)(\d+)(")/', static function (array $m) use ($offset): string {
        return $m[1] . $m[2] . ((int)$m[3] + $offset) . $m[4];
    }, $shifted);

    return $shifted !== null ? $shifted : $rowXml;
}

/**
 * Shift a mergeCell range ref (e.g. 'B6:D6' or 'J40:K40') by +$offset rows.
 */
function pmXlsxShiftRangeRef(string $ref, int $offset): string
{
    if ($offset === 0) {
        return $ref;
    }
    $shifted = preg_replace_callback('/([A-Z]+)(\d+)/', static function (array $m) use ($offset): string {
        return $m[1] . ((int)$m[2] + $offset);
    }, $ref);
    return $shifted !== null ? $shifted : $ref;
}

/**
 * Pure-PHP ZIP parser: reads all entries from raw ZIP bytes without requiring ext-zip (ZipArchive).
 * Keeps raw compressed payload, method, CRC32, and sizes so untouched entries can be copied verbatim.
 *
 * @return array<int, array{
 *   name: string,
 *   method: int,
 *   time: int,
 *   date: int,
 *   crc: int,
 *   comp_size: int,
 *   uncomp_size: int,
 *   comp_data: string
 * }>
 */
function pmZipReadEntries(string $zipBytes): array
{
    $len = strlen($zipBytes);
    if ($len < 22) {
        throw new RuntimeException('Invalid ZIP archive (file too short).');
    }

    // Locate End of Central Directory (EOCD) signature PK\x05\x06 scanning backward (up to 64KB comment)
    $minPos  = max(0, $len - 65557);
    $eocdPos = false;
    for ($p = $len - 22; $p >= $minPos; $p--) {
        if ($zipBytes[$p] === 'P' && substr($zipBytes, $p, 4) === "\x50\x4b\x05\x06") {
            $commentLen = unpack('v', substr($zipBytes, $p + 20, 2))[1];
            if ($p + 22 + $commentLen === $len) {
                $eocdPos = $p;
                break;
            }
        }
    }
    if ($eocdPos === false) {
        throw new RuntimeException('Invalid ZIP archive (EOCD record not found).');
    }

    $eocd     = unpack('vtotal/Vcd_size/Vcd_offset', substr($zipBytes, $eocdPos + 10, 10));
    $cdTotal  = (int)$eocd['total'];
    $cdOffset = (int)$eocd['cd_offset'];

    $entries = [];
    $pos     = $cdOffset;
    for ($i = 0; $i < $cdTotal; $i++) {
        if ($pos + 46 > $len || substr($zipBytes, $pos, 4) !== "\x50\x4b\x01\x02") {
            throw new RuntimeException('Corrupt ZIP Central Directory header.');
        }
        $hdr = unpack(
            'vver_made/vver_need/vflags/vmethod/vtime/vdate/Vcrc/Vcomp_size/Vuncomp_size/vname_len/vextra_len/vcomment_len/vdisk/vint_attr/Vext_attr/Vlocal_offset',
            substr($zipBytes, $pos + 4, 42)
        );
        $name        = substr($zipBytes, $pos + 46, (int)$hdr['name_len']);
        $localOffset = (int)$hdr['local_offset'];
        $compSize    = (int)$hdr['comp_size'];

        if ($localOffset + 30 > $len || substr($zipBytes, $localOffset, 4) !== "\x50\x4b\x03\x04") {
            throw new RuntimeException("Corrupt ZIP local file header for {$name}.");
        }
        $lh        = unpack('vname_len/vextra_len', substr($zipBytes, $localOffset + 26, 4));
        $dataStart = $localOffset + 30 + (int)$lh['name_len'] + (int)$lh['extra_len'];
        $compData  = substr($zipBytes, $dataStart, $compSize);

        $entries[] = [
            'name'        => $name,
            'method'      => (int)$hdr['method'],
            'time'        => (int)$hdr['time'],
            'date'        => (int)$hdr['date'],
            'crc'         => (int)$hdr['crc'],
            'comp_size'   => $compSize,
            'uncomp_size' => (int)$hdr['uncomp_size'],
            'comp_data'   => $compData,
        ];

        $pos += 46 + (int)$hdr['name_len'] + (int)$hdr['extra_len'] + (int)$hdr['comment_len'];
    }

    return $entries;
}

/**
 * Inflate a single parsed ZIP entry to its uncompressed bytes.
 *
 * @param array{method: int, comp_data: string, name: string} $entry
 */
function pmZipInflateEntry(array $entry): string
{
    if ($entry['method'] === 0) {
        return $entry['comp_data'];
    }
    if ($entry['method'] === 8) {
        $raw = @gzinflate($entry['comp_data']);
        if (!is_string($raw)) {
            throw new RuntimeException("Failed to inflate ZIP entry {$entry['name']}.");
        }
        return $raw;
    }
    throw new RuntimeException("Unsupported ZIP compression method {$entry['method']} for {$entry['name']}.");
}

/**
 * Pure-PHP ZIP builder: serializes entries into standards-compliant ZIP bytes.
 *
 * @param array<int, array{
 *   name: string,
 *   method: int,
 *   time: int,
 *   date: int,
 *   crc: int,
 *   comp_size: int,
 *   uncomp_size: int,
 *   comp_data: string
 * }> $entries
 */
function pmZipBuildBytes(array $entries): string
{
    $localParts = [];
    $cdParts    = [];
    $offset     = 0;

    foreach ($entries as $e) {
        $name    = $e['name'];
        $nameLen = strlen($name);
        $method  = (int)$e['method'];
        $time    = (int)$e['time'];
        $date    = (int)$e['date'];
        $crc     = (int)$e['crc'];
        $cLen    = (int)$e['comp_size'];
        $uLen    = (int)$e['uncomp_size'];
        $cData   = $e['comp_data'];

        // Local File Header (PK\x03\x04) — flags=0 (no data descriptor; exact sizes & CRC known)
        $localHeader = "\x50\x4b\x03\x04"
            . pack('vvvvvVVVvv', 20, 0, $method, $time, $date, $crc, $cLen, $uLen, $nameLen, 0)
            . $name;
        $localParts[] = $localHeader . $cData;

        // Central Directory Header (PK\x01\x02)
        $cdParts[] = "\x50\x4b\x01\x02"
            . pack('vvvvvvVVVvvvvvVV', 20, 20, 0, $method, $time, $date, $crc, $cLen, $uLen, $nameLen, 0, 0, 0, 0, 0, $offset)
            . $name;

        $offset += strlen($localHeader) + $cLen;
    }

    $localBlob = implode('', $localParts);
    $cdBlob    = implode('', $cdParts);
    $count     = count($entries);

    // End of Central Directory (PK\x05\x06)
    $eocd = "\x50\x4b\x05\x06"
        . pack('vvvvVVv', 0, 0, $count, $count, strlen($cdBlob), strlen($localBlob), 0);

    return $localBlob . $cdBlob . $eocd;
}

/**
 * Generate the complete binary `.xlsx` bytes for a list of hydrated PM rows using the QF-P1-PDS-1277-1.xlsx template.
 *
 * @param array<int, array<string, mixed>> $rows Hydrated PM rows from fetchPmList() / fetchSinglePmRow()
 * @param string $processLabel Label written into cell A2 ("Process :  <label>"), default "AOI"
 * @param string $templatePath Path to original QF-P1-PDS-1277-1.xlsx template
 * @return string Raw binary contents of the generated .xlsx file
 */
function buildPmXlsxFromTemplate(
    array $rows,
    string $processLabel = 'AOI',
    string $templatePath = PM_XLSX_TEMPLATE_PATH
): string {
    if (!function_exists('gzinflate') || !function_exists('gzdeflate')) {
        throw new RuntimeException('PHP zlib extension (gzinflate/gzdeflate) is required for PM Excel export.');
    }
    if (!is_file($templatePath) || !is_readable($templatePath)) {
        throw new RuntimeException('PM Excel template file not found: ' . $templatePath);
    }

    $templateBytes = file_get_contents($templatePath);
    if (!is_string($templateBytes)) {
        throw new RuntimeException('Unable to read PM Excel template file.');
    }

    $entries     = pmZipReadEntries($templateBytes);
    $sheetIdx    = null;
    $workbookIdx = null;
    foreach ($entries as $idx => $entry) {
        if ($entry['name'] === 'xl/worksheets/sheet1.xml') {
            $sheetIdx = $idx;
        } elseif ($entry['name'] === 'xl/workbook.xml') {
            $workbookIdx = $idx;
        }
    }
    if ($sheetIdx === null || $workbookIdx === null) {
        throw new RuntimeException('Invalid PM Excel template: missing sheet1.xml or workbook.xml.');
    }

    $sheetXml    = pmZipInflateEntry($entries[$sheetIdx]);
    $workbookXml = pmZipInflateEntry($entries[$workbookIdx]);

    $newSheetXml    = pmXlsxBuildSheetXml($sheetXml, $rows, $processLabel);
    $pageCount      = max(1, (int)ceil(count($rows) / PM_XLSX_ROWS_PER_PAGE));
    $lastRow        = $pageCount * PM_XLSX_FORM_HEIGHT;
    $newWorkbookXml = pmXlsxUpdateWorkbookPrintArea($workbookXml, $lastRow);

    // Replace only the two modified XML entries; keep all other entries (styles, sharedStrings, theme, media, printerSettings) byte-for-byte intact
    $sheetComp = gzdeflate($newSheetXml, 6);
    $wbComp    = gzdeflate($newWorkbookXml, 6);
    if (!is_string($sheetComp) || !is_string($wbComp)) {
        throw new RuntimeException('Failed to compress generated PM worksheet XML.');
    }

    $entries[$sheetIdx]['method']      = 8;
    $entries[$sheetIdx]['crc']         = crc32($newSheetXml);
    $entries[$sheetIdx]['comp_size']   = strlen($sheetComp);
    $entries[$sheetIdx]['uncomp_size'] = strlen($newSheetXml);
    $entries[$sheetIdx]['comp_data']   = $sheetComp;

    $entries[$workbookIdx]['method']      = 8;
    $entries[$workbookIdx]['crc']         = crc32($newWorkbookXml);
    $entries[$workbookIdx]['comp_size']   = strlen($wbComp);
    $entries[$workbookIdx]['uncomp_size'] = strlen($newWorkbookXml);
    $entries[$workbookIdx]['comp_data']   = $wbComp;

    return pmZipBuildBytes($entries);
}

/**
 * Rebuild `xl/worksheets/sheet1.xml` with N cloned 40-row form pages, populated data rows,
 * shifted merged cells, and explicit `<rowBreaks>` every 40 rows.
 *
 * @param array<int, array<string, mixed>> $rows
 */
function pmXlsxBuildSheetXml(string $templateSheetXml, array $rows, string $processLabel = 'AOI'): string
{
    $sdOpenPos  = strpos($templateSheetXml, '<sheetData>');
    $sdClosePos = strpos($templateSheetXml, '</sheetData>');
    $mcOpenPos  = strpos($templateSheetXml, '<mergeCells');
    $mcClosePos = strpos($templateSheetXml, '</mergeCells>');

    if ($sdOpenPos === false || $sdClosePos === false || $mcOpenPos === false || $mcClosePos === false) {
        throw new RuntimeException('Unexpected template sheet1.xml structure.');
    }

    $prefix         = substr($templateSheetXml, 0, $sdOpenPos);
    $sheetDataInner = substr($templateSheetXml, $sdOpenPos + strlen('<sheetData>'), $sdClosePos - ($sdOpenPos + strlen('<sheetData>')));
    $betweenSdAndMc = substr($templateSheetXml, $sdClosePos + strlen('</sheetData>'), $mcOpenPos - ($sdClosePos + strlen('</sheetData>')));
    $mergeBlock     = substr($templateSheetXml, $mcOpenPos, ($mcClosePos + strlen('</mergeCells>')) - $mcOpenPos);
    $suffix         = substr($templateSheetXml, $mcClosePos + strlen('</mergeCells>'));

    $tplRows = [];
    if (preg_match_all('/<row\b[^>]*\br="(\d+)"[^>]*>.*?<\/row>/s', $sheetDataInner, $rowMatches, PREG_SET_ORDER)) {
        foreach ($rowMatches as $rm) {
            $tplRows[(int)$rm[1]] = $rm[0];
        }
    }
    foreach ([1, 2, 3, 4, 5, 39, 40] as $reqRow) {
        if (!isset($tplRows[$reqRow])) {
            throw new RuntimeException("Template sheet1.xml missing required row {$reqRow}.");
        }
    }

    $tplMerges = [];
    if (preg_match_all('/<mergeCell\s+ref="([^"]+)"\s*\/>/', $mergeBlock, $mMatches)) {
        $tplMerges = $mMatches[1];
    }

    $totalRows = count($rows);
    $pageCount = max(1, (int)ceil($totalRows / PM_XLSX_ROWS_PER_PAGE));
    $lastRow   = $pageCount * PM_XLSX_FORM_HEIGHT;

    $prefixUpdated = preg_replace('/<dimension\s+ref="[^"]+"\s*\/>/', '<dimension ref="A1:K' . $lastRow . '"/>', $prefix, 1);
    if ($prefixUpdated === null) {
        $prefixUpdated = $prefix;
    }

    $allRowsXml   = [];
    $allMergesXml = [];
    $processText  = 'Process :  ' . trim($processLabel !== '' ? $processLabel : 'AOI');

    for ($p = 0; $p < $pageCount; $p++) {
        $offset = $p * PM_XLSX_FORM_HEIGHT;

        // Rows 1..5 (Header + Table column headers)
        for ($r = 1; $r <= 5; $r++) {
            $rowXml = pmXlsxShiftRowXml($tplRows[$r], $offset);
            if ($r === 2) {
                $targetRef       = 'A' . (2 + $offset);
                $replacementCell = pmXlsxInlineCell($targetRef, 18, $processText);
                $rowXml          = preg_replace_callback(
                    '/<c\s+r="' . $targetRef . '"[^>]*>.*?<\/c>/',
                    static function () use ($replacementCell): string {
                        return $replacementCell;
                    },
                    $rowXml,
                    1
                ) ?? $rowXml;
            }
            $allRowsXml[] = $rowXml;
        }

        // Rows 6..38 (33 data rows per page)
        for ($i = 0; $i < PM_XLSX_ROWS_PER_PAGE; $i++) {
            $rNum      = $offset + 6 + $i;
            $globalIdx = ($p * PM_XLSX_ROWS_PER_PAGE) + $i;
            $globalNo  = $globalIdx + 1;
            $item      = $rows[$globalIdx] ?? null;

            $product   = $item !== null ? (string)($item['product'] ?? '') : '';
            $sizeBoard = $item !== null ? (string)($item['sheet'] ?? '') : '';
            $issueDate = $item !== null ? pmXlsxFormatDate((string)($item['created_at'] ?? '')) : '';
            $lastPm    = $item !== null ? pmXlsxFormatDate(isset($item['last_pm_at']) ? (string)$item['last_pm_at'] : '') : '';
            $nextPm    = $item !== null ? (string)($item['next_due_display'] ?? '') : '';

            $allRowsXml[] =
                '<row r="' . $rNum . '" spans="1:11" s="4" customFormat="1" ht="22.5" customHeight="1">'
                . '<c r="A' . $rNum . '" s="26"><v>' . $globalNo . '</v></c>'
                . pmXlsxInlineCell('B' . $rNum, 27, $product)
                . '<c r="C' . $rNum . '" s="28"/>'
                . '<c r="D' . $rNum . '" s="29"/>'
                . '<c r="E' . $rNum . '" s="9"/>'
                . '<c r="F' . $rNum . '" s="9"/>'
                . pmXlsxInlineCell('G' . $rNum, 9, $sizeBoard)
                . pmXlsxInlineCell('H' . $rNum, 9, $issueDate)
                . pmXlsxInlineCell('I' . $rNum, 9, $lastPm)
                . pmXlsxInlineCell('J' . $rNum, 9, $nextPm)
                . '<c r="K' . $rNum . '" s="9"/>'
                . '</row>';
        }

        // Rows 39..40 (Footer: Remark with Wingdings 2 checkmarks, REF., QF-P1-PDS-1277 REV.1)
        for ($r = 39; $r <= 40; $r++) {
            $allRowsXml[] = pmXlsxShiftRowXml($tplRows[$r], $offset);
        }

        // Merged cells for this page
        foreach ($tplMerges as $mRef) {
            $allMergesXml[] = '<mergeCell ref="' . pmXlsxShiftRangeRef($mRef, $offset) . '"/>';
        }
    }

    $mergeXml = '<mergeCells count="' . count($allMergesXml) . '">' . implode('', $allMergesXml) . '</mergeCells>';

    // Insert horizontal page breaks right before </worksheet> (after <pageSetup>) when multi-page
    $suffixUpdated = $suffix;
    if ($pageCount > 1) {
        $brks = [];
        for ($p = 1; $p < $pageCount; $p++) {
            $brkRow = $p * PM_XLSX_FORM_HEIGHT;
            $brks[] = '<brk id="' . $brkRow . '" max="16383" man="1"/>';
        }
        $brkCount      = count($brks);
        $rowBreaksXml  = '<rowBreaks count="' . $brkCount . '" manualBreakCount="' . $brkCount . '">' . implode('', $brks) . '</rowBreaks>';
        $suffixUpdated = str_replace('</worksheet>', $rowBreaksXml . '</worksheet>', $suffixUpdated);
    }

    return $prefixUpdated
        . '<sheetData>' . implode('', $allRowsXml) . '</sheetData>'
        . $betweenSdAndMc
        . $mergeXml
        . $suffixUpdated;
}

/**
 * Expand `_xlnm.Print_Area` of `REV.1` (localSheetId="0") from `$A$1:$K$40` to `$A$1:$K$<lastRow>`.
 */
function pmXlsxUpdateWorkbookPrintArea(string $workbookXml, int $lastRow): string
{
    $updated = preg_replace_callback(
        '/(<definedName\s+name="_xlnm\.Print_Area"\s+localSheetId="0">)REV\.1!\$A\$1:\$K\$\d+(<\/definedName>)/',
        static function (array $m) use ($lastRow): string {
            return $m[1] . 'REV.1!$A$1:$K$' . $lastRow . $m[2];
        },
        $workbookXml,
        1
    );
    return $updated !== null ? $updated : $workbookXml;
}
