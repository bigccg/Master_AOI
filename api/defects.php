<?php
/**
 * API Endpoint: change only the Defects of one board (Defect Matrix ticks)
 * POST /api/defects.php[?line=spi|dummy]
 * Body (JSON): { id: int, csrf: string, code?: int, on?: bool, other?: bool, other_text?: string, confirm_good?: bool }
 *   - code + on:        add (on = true) or remove (on = false) one defect code
 *   - other (+ text):   other = true sets OTHER / OTHER:<other_text>, other = false removes it
 * The same rules as a board save: only D / G+D boards carry defects. Taking the last one away turns the
 * board into G (Master Good), so it is refused with needs_confirm = true (422) unless confirm_good is set.
 * Returns: { success, message, id, status, defects: int[], other: bool, other_text: string }
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'errors' => ['Method not allowed (POST required)']], JSON_UNESCAPED_UNICODE);
    exit;
}

$input = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($input)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'errors' => ['Invalid JSON']], JSON_UNESCAPED_UNICODE);
    exit;
}

if (!hash_equals(csrf(), (string)($input['csrf'] ?? ''))) {
    http_response_code(403);
    echo json_encode(['success' => false, 'errors' => ['เซสชันหมดอายุหรือโทเค็นความปลอดภัยไม่ถูกต้อง กรุณารีเฟรชหน้าเว็บแล้วลองใหม่ / Invalid session or security token. Please refresh and retry.']], JSON_UNESCAPED_UNICODE);
    exit;
}

$fail = static function (int $status, string $msg) {   // never returns (exit); no "never" type so PHP 7.4 runs it
    http_response_code($status);
    echo json_encode(['success' => false, 'errors' => [$msg]], JSON_UNESCAPED_UNICODE);
    exit;
};

if (dataLine() !== 'aoi') {
    $fail(422, 'บอร์ด SPI / Dummy ไม่มีข้อบกพร่อง (Defect) แก้ได้เฉพาะบอร์ด AOI / SPI and Dummy boards carry no defects; only AOI boards can be changed here.');
}

$id = (int)($input['id'] ?? 0);
if ($id <= 0) {
    $fail(400, 'Invalid ID');
}

$pdo = db();
$st  = $pdo->prepare('SELECT id, code, status, defects FROM ' . tbl('boards') . ' WHERE id = ?');
$st->execute([$id]);
$row = $st->fetch();
if (!$row) {
    $fail(404, 'ไม่พบรายการบอร์ด เนื่องจากรายการอาจถูกลบไปแล้ว กรุณารีเฟรชตารางแล้วลองใหม่ / Record not found. It may have been deleted.');
}
if (!in_array((string)$row['status'], ['D', 'GD'], true)) {
    $fail(422, 'แก้ Defects ไม่ได้ เนื่องจากบอร์ดสถานะ G ต้องไม่มีข้อบกพร่อง / Defects can only be edited on D / G+D boards.');
}

$cur       = parseDefects((string)$row['defects']);
$codes     = $cur['codes'];
$hasOther  = (bool)$cur['other'];
$otherText = (string)$cur['other_text'];

if (array_key_exists('code', $input)) {
    $code = (int)$input['code'];
    if (!isset(DEFECT_LABELS[$code])) {
        $fail(422, "รหัส Defects \"$code\" ไม่ถูกต้อง / Invalid Defect code \"$code\".");
    }
    $on = !empty($input['on']);
    if ($on && !in_array($code, $codes, true)) {
        $codes[] = $code;
        sort($codes);
    } elseif (!$on) {
        $codes = array_values(array_filter($codes, static fn (int $c): bool => $c !== $code));
    }
}
if (array_key_exists('other', $input)) {
    $hasOther  = !empty($input['other']);
    $otherText = $hasOther ? trim(preg_replace('/\s+/u', ' ', (string)($input['other_text'] ?? '')) ?? '') : '';
    if (mb_strlen($otherText) > 200) {
        $fail(422, 'รายละเอียด Other ยาวเกิน 200 ตัวอักษร / Other detail is longer than 200 characters.');
    }
}

$parts = array_map('strval', $codes);
if ($hasOther) {
    $parts[] = $otherText !== '' ? 'OTHER:' . $otherText : 'OTHER';
}
$raw = implode(',', $parts);
$status = (string)$row['status'];
if ($raw === '') {
    if (empty($input['confirm_good'])) {
        http_response_code(422);
        echo json_encode([
            'success'       => false,
            'needs_confirm' => true,
            'errors'        => ['นำ Defects ออกทั้งหมดแล้วบอร์ดจะเปลี่ยนเป็น G (Master Good) ต้องยืนยันก่อน / Removing every defect turns the board into G (Master Good). Please confirm.'],
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $check  = ['normalized' => '', 'codes' => [], 'other' => false, 'other_text' => ''];
    $status = 'G';
} else {
    $check = validateAndNormalizeDefects($raw);
    if (!$check['valid']) {
        $fail(422, 'รูปแบบ Defects ไม่ถูกต้อง / Invalid Defects.');
    }
}

$pdo->prepare('UPDATE ' . tbl('boards') . ' SET defects = ?, status = ? WHERE id = ?')->execute([$check['normalized'], $status, $id]);

echo json_encode([
    'success'    => true,
    'message'    => 'อัปเดต Defects ของ ' . $row['code'] . ' เรียบร้อยแล้ว / Defects of ' . $row['code'] . ' updated.',
    'id'         => $id,
    'status'     => $status,
    'defects'    => $check['codes'],
    'other'      => $check['other'],
    'other_text' => $check['other_text'],
], JSON_UNESCAPED_UNICODE);
