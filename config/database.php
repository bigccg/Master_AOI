<?php
/**
 * Configuration & Database Connection
 * AOI Inspection & Shelf Management System
 */

declare(strict_types=1);

if (session_status() === PHP_SESSION_NONE) {
    // HttpOnly (no script access) + SameSite=Lax (not sent on cross-site POSTs); strict mode refuses session ids
    // the server never issued. The administrator sign-in (includes/admin-auth.php) relies on this cookie.
    ini_set('session.use_strict_mode', '1');
    session_set_cookie_params([
        'httponly' => true,
        'samesite' => 'Lax',
        'secure'   => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    ]);
    session_start();
}

// PHP 7.x compatibility polyfills
if (!function_exists('str_contains')) {
    function str_contains(string $haystack, string $needle): bool {
        return $needle === '' || strpos($haystack, $needle) !== false;
    }
}
if (!function_exists('str_starts_with')) {
    function str_starts_with(string $haystack, string $needle): bool {
        return $needle === '' || strncmp($haystack, $needle, strlen($needle)) === 0;
    }
}
if (!function_exists('str_ends_with')) {
    function str_ends_with(string $haystack, string $needle): bool {
        return $needle === '' || $needle === substr($haystack, -strlen($needle));
    }
}

// ──────────────────────────────────────────────
// Constants
// ──────────────────────────────────────────────
const LINE_NAME     = 'Line AOI-01';
const SHIFT_LABEL   = 'Shift Day (08:00 - 20:00)';

// Magazine = physical rack unit of 50 shelves. Every sheet starts with 1 Magazine (shelf 1-50);
// when all shelves are taken ("Magazine is Max") another Magazine (+50 shelves) can be added after a Confirm.
const MAGAZINE_SIZE  = 50;
const MAGAZINE_LIMIT = 99;    // safety cap only (Shelf 1-4950); the Rack Map pages through them, 6 Magazines per page
const RACK_PER_PAGE  = 6;     // Magazines shown per Rack Map page
const PER_PAGE       = 10;    // Default page size (also used as fallback)
const MAX_ALL_ROWS   = 5000;  // Hard safety cap when limit=all

// Default + protected zone: links without a valid ?zone= open it, and it can never be disabled or deleted.
const DEFAULT_ZONE   = 'General';

// View-only pseudo zone "ทุกโซน / All Zones": ?zone=ALL lists every enabled zone that has shelves.
// It is never stored in boards.zone and never accepted by normalizeZone() (saving always needs a real zone).
const ALL_ZONES      = 'ALL';

// ──────────────────────────────────────────────
// DEPRECATED: first-run seed of the Zone & Sheet tables
// ──────────────────────────────────────────────
// Zones and sheets live in the `zones` / `sheets` tables, managed by administrators in
// "จัดการโซนและชีต / Manage Zones & Sheets" (api/topology.php). seedTopology() copies the constants below into
// those tables ONCE, while `zones` is still empty, and nothing else may read them: use topology(), zoneSheets(),
// sheetZone(), shelfPrefix() ... instead. Editing them changes nothing in a database that is already seeded.
const DEFAULT_SHEET  = 'B200_Gen';   // deprecated, unused: a zone's default sheet is now its first enabled sheet

const ZONES = [
    'General'    => ['CD300', 'A150_Gen', 'B200_Gen', 'C250_Gen'],
    'AIXZ'       => [],
    'Automotive' => [],
];

// Zone display metadata (Thai / English)
const ZONE_META = [
    'General'    => ['label' => 'ทั่วไป / General',    'short' => 'General'],
    'AIXZ'       => ['label' => 'AIXZ / โซน AIXZ',     'short' => 'AIXZ'],
    'Automotive' => ['label' => 'Automotive', 'short' => 'Automotive'],
];

// Sheet tabs: key => [label, dot color class]
const SHEETS = [
    'CD300'    => ['CD300',    'bg-lime-500'],
    'A150_Gen' => ['A150_Gen', 'bg-yellow-400'],
    'B200_Gen' => ['B200_Gen', 'bg-emerald-500'],
    'C250_Gen' => ['C250_Gen', 'bg-amber-400'],
];

// Shelf slot format: <sheet prefix><number>, e.g. CD1, A12, B26, C25
const SHELF_PREFIX = [
    'CD300'    => 'CD',
    'A150_Gen' => 'A',
    'B200_Gen' => 'B',
    'C250_Gen' => 'C',
];
// ── end of deprecated seed ──

// Sheet tab dot colours an administrator can pick: Tailwind classes the page already uses (the four seeded
// sheets' colours + the rack map's Bare / Bad Mark / fallback colours). sheets.dot_color only accepts these;
// any other value read from the table is rendered as SHEET_DOT_FALLBACK.
const SHEET_DOT_PALETTE = [
    'bg-lime-500'    => 'เขียวมะนาว / Lime',
    'bg-yellow-400'  => 'เหลือง / Yellow',
    'bg-emerald-500' => 'เขียวมรกต / Emerald',
    'bg-amber-400'   => 'อำพัน / Amber',
    'bg-sky-500'     => 'ฟ้า / Sky',
    'bg-blue-500'    => 'น้ำเงิน / Blue',
    'bg-violet-600'  => 'ม่วง / Violet',
    'bg-slate-500'   => 'เทา / Slate',
];
const SHEET_DOT_FALLBACK = 'bg-slate-500';

// Number Code format: AOI-P1-(YY)-(MM)-(000)
//   AOI-P1 = fixed prefix (Factory P1), YY/MM = year/month of entry,
//   000    = system-wide running number across all zones and sheets, restarts at 001 every month (Asia/Bangkok).
const CODE_PREFIX   = 'AOI-P1';
const CODE_TZ       = 'Asia/Bangkok';   // month boundary follows factory local time
const CODE_MAX_RUN  = 999;

// Data lines: 'aoi' (Master Board), 'spi' (Master SPI) and 'dummy' (Master Dummy: boards that only
// fool the machines), the same features on their own data sets.
// The request's ?line= picks one (dataLine()); these tables then come from spi_<table> /
// dummy_<table> (tbl()), every other table (aoi_programs, aoi_operators, ...) is shared. Each
// extra line has its own Number Code (SPI-P1-YY-MM-000, DUM-P1-YY-MM-000) with its own running
// number and lock.
const DATA_LINES       = ['aoi', 'spi', 'dummy'];
const LINE_TABLES      = ['boards', 'zones', 'sheets', 'sheet_magazines', 'topology_audit'];
const SPI_CODE_PREFIX  = 'SPI-P1';
const DUMMY_CODE_PREFIX = 'DUM-P1';

// Deferred unique indexes (runMigrations): while existing duplicates block uq_code / uq_sheet_shelf, their
// duplicate check and error_log run at most once per this many seconds (flag file in sys_get_temp_dir()).
const MIGRATION_RECHECK_SECONDS = 3600;

// UX Copy (What happened + Why + How to fix, Thai / English)
const ALL_SIZE_INSERT_ERROR = 'ไม่สามารถเพิ่มข้อมูลในแท็บรวมทุกขนาดได้ เนื่องจากต้องระบุ Shelf และชั้นวางปลายทาง กรุณาเลือกแท็บ Shelf ด้านบนก่อนกดเพิ่มข้อมูล / Cannot add a record from All Size Magazine because a target shelf is required. Please select a shelf tab first.';
const EMPTY_ZONE_INSERT_ERROR = 'ไม่สามารถเพิ่มข้อมูลได้ เนื่องจากโซนนี้ยังไม่มี Shelf ในระบบ กรุณาสลับไปโซนที่มี Shelf (เช่น General) และเลือก Shelf ก่อน / Cannot add a record because this zone has no shelves configured yet. Please switch to an active zone first.';
const INACTIVE_ZONE_INSERT_ERROR = 'ไม่สามารถเพิ่มข้อมูลได้ เนื่องจากโซนนี้ถูกปิดใช้งานโดยผู้ดูแลระบบ ข้อมูลเดิมยังดูและส่งออกได้ตามปกติ กรุณาสลับไปโซนอื่นที่เปิดใช้งาน / Cannot add a record because an administrator disabled this zone. Existing records can still be viewed and exported. Please switch to an active zone.';
const NO_ACTIVE_SHEET_INSERT_ERROR = 'ไม่สามารถเพิ่มข้อมูลได้ เนื่องจาก Shelf ทั้งหมดในโซนนี้ถูกปิดใช้งาน กรุณาสลับไปโซนที่มี Shelf เปิดใช้งาน หรือติดต่อผู้ดูแลระบบให้เปิดใช้งาน Shelf / Cannot add a record because every shelf in this zone is disabled. Switch to a zone with an active shelf, or ask an administrator to enable one.';
const INACTIVE_SHEET_INSERT_ERROR = 'ไม่สามารถเพิ่มข้อมูลใน Shelf นี้ได้ เนื่องจาก Shelf ถูกปิดใช้งานโดยผู้ดูแลระบบ ข้อมูลเดิมยังดู แก้ไข และส่งออกได้ตามปกติ กรุณาเลือก Shelf อื่นที่เปิดใช้งานจากแท็บด้านบน / Cannot add a record to this shelf because an administrator disabled it. Existing records can still be viewed, edited and exported. Please pick an active shelf tab above.';
const ALL_ZONES_INSERT_ERROR = 'ไม่สามารถเพิ่มข้อมูลในมุมมองทุกโซนได้ เนื่องจากต้องระบุโซนและ Shelf ปลายทาง กรุณาเลือกโซนและ Shelf ด้านบนก่อนกดเพิ่มข้อมูล / Cannot add a record from All Zones because a target zone and shelf are required. Please select a zone and a shelf first.';
const INACTIVE_SHEET_MAGAZINE_ERROR = 'เพิ่ม Magazine ไม่ได้ เนื่องจาก Shelf นี้ถูกปิดใช้งานโดยผู้ดูแลระบบ กรุณาเลือก Shelf ที่เปิดใช้งาน หรือติดต่อผู้ดูแลระบบให้เปิดใช้งาน Shelf ก่อน / Cannot add a Magazine because an administrator disabled this shelf. Pick an active shelf, or ask an administrator to enable it first.';
const CODE_MAX_RUN_ERROR = 'ออกรหัส Number Code ใหม่ไม่ได้ เนื่องจากรหัสรันรวมของระบบในเดือนนี้ครบ ' . CODE_MAX_RUN . ' รายการแล้ว กรุณารอขึ้นเดือนใหม่ (รีเซ็ตเป็น 001 อัตโนมัติ) หรือติดต่อผู้ดูแลระบบ / Cannot generate a new Number Code because the system-wide monthly limit (' . CODE_MAX_RUN . ') has been reached. Please wait for the next month or contact an administrator.';
const CODE_LOCK_BUSY_ERROR = 'ยังไม่ได้บันทึกรายการนี้ เนื่องจากระบบกำลังออก Number Code ให้ผู้ใช้งานอื่นอยู่ กรุณากดบันทึกอีกครั้ง / This record was not saved because the system is issuing a Number Code to another user. Please click Save again.';

// Excel Batch Import Limits & UX Copy (What happened + Why + How to fix, Thai / English)
const IMPORT_TEMPLATE_VERSION       = '1.0';
const IMPORT_DATA_SHEET_TITLE       = 'AOI_Import_Template';
const IMPORT_GUIDE_SHEET_TITLE      = 'วิธีใช้ (Guide)';
const IMPORT_META_SHEET_TITLE       = '_meta';
const IMPORT_MAX_FILE_BYTES         = 2097152;   // 2 MB max uploaded .xlsx file size
const IMPORT_MAX_UNCOMPRESSED_BYTES = 10485760;  // 10 MB max total uncompressed XML inside .xlsx (zip-bomb guard)
const IMPORT_MAX_ZIP_ENTRIES        = 100;       // max entries inside .xlsx archive
const IMPORT_MAX_ROWS               = 999;       // max rows allowed per import template
const IMPORT_DEFAULT_ROWS           = 50;        // default template row count
const IMPORT_ROW_OPTIONS            = [25, 50, 100, 200];

const IMPORT_CSRF_ERROR = 'ดำเนินการไม่สำเร็จ เนื่องจากเซสชันหมดอายุหรือโทเค็นความปลอดภัย (CSRF) ไม่ถูกต้อง กรุณารีเฟรชหน้าเว็บแล้วลองใหม่อีกครั้ง / Action refused because the security token (CSRF) is missing or invalid. Please refresh the page and try again.';
const IMPORT_METHOD_ERROR = 'ไม่อนุญาตให้เรียกด้วยเมธอดนี้ เนื่องจากระบบรองรับเฉพาะคำขอแบบ POST เท่านั้น กรุณาส่งข้อมูลผ่านหน้าต่าง Import Station / Method not allowed (POST required). Please submit from the Import Station window.';
const IMPORT_NO_FILE_ERROR = 'ไม่สามารถตรวจสอบไฟล์ได้ เนื่องจากยังไม่ได้เลือกไฟล์ Excel (.xlsx) กรุณาลากไฟล์มาวางหรือคลิกเลือกไฟล์แม่แบบก่อน / No file uploaded. Please select an Excel (.xlsx) template file first.';
const IMPORT_FILE_TOO_LARGE_ERROR = 'ไม่สามารถอ่านไฟล์ได้ เนื่องจากไฟล์มีขนาดใหญ่เกินกำหนด (สูงสุดไม่เกิน 2 MB) กรุณาใช้ไฟล์แม่แบบจากระบบที่มีเฉพาะข้อมูลบอร์ด / File exceeds the 2 MB size limit. Please upload a standard AOI Import Template file.';
const IMPORT_FILE_TYPE_ERROR = 'ไม่สามารถอ่านไฟล์ได้ เนื่องจากไฟล์ที่อัปโหลดไม่ใช่ไฟล์ Excel (.xlsx) ที่ถูกต้อง กรุณาดาวน์โหลดแม่แบบ .xlsx จากระบบแล้วบันทึกเป็นนามสกุล .xlsx เท่านั้น / Invalid file format: only genuine Excel (.xlsx) files are accepted. Please download the .xlsx template from this system.';
const IMPORT_INVALID_FILE_ERROR = IMPORT_FILE_TYPE_ERROR;
const IMPORT_XML_SECURITY_ERROR = 'ไม่สามารถอ่านไฟล์ได้ เนื่องจากพบโครงสร้าง XML ที่ไม่ปลอดภัยหรือผิดมาตรฐาน (เช่น DOCTYPE / ENTITY หรือไฟล์บีบอัดขนาดผิดปกติ) กรุณาดาวน์โหลดแม่แบบใหม่จากระบบ / File rejected due to unsafe or malformed XML structure (DOCTYPE/ENTITY or zip-bomb detected). Please download a fresh template from the system.';
const IMPORT_NOT_TEMPLATE_ERROR = 'ไม่สามารถนำเข้าไฟล์นี้ได้ เนื่องจากไฟล์ไม่ใช่แม่แบบ Import ของระบบ AOI (ไม่พบชีตข้อมูล _meta หรือคอลัมน์หัวตารางไม่ตรง) กรุณาดาวน์โหลดแม่แบบจากปุ่ม "ดาวน์โหลดแม่แบบ Excel" แล้วกรอกข้อมูลในไฟล์นั้น / Cannot import this file because it is not a valid AOI Import Template (missing _meta sheet or header columns). Please download a template from this system.';
const IMPORT_META_TAMPERED_ERROR = 'ไม่สามารถนำเข้าไฟล์นี้ได้ เนื่องจากข้อมูล Metadata (_meta) ของแม่แบบถูกแก้ไขหรือไม่สมบูรณ์ กรุณาดาวน์โหลดแม่แบบใหม่จากระบบโดยไม่แก้ไขชีตซ่อน / Cannot import this file because the template metadata (_meta) is invalid or was modified. Please download a fresh template without altering hidden sheets.';
const IMPORT_TAMPERED_META_ERROR = IMPORT_META_TAMPERED_ERROR;
const IMPORT_EMPTY_DATA_ERROR = 'ไม่พบข้อมูลบอร์ดใหม่ในไฟล์ เนื่องจากทุกแถวในแม่แบบยังว่างอยู่ กรุณากรอกข้อมูลอย่างน้อย 1 แถว (เริ่มจากแถวแรกสุด) แล้วอัปโหลดอีกครั้ง / No board records found in the file because all template rows are blank. Please fill in at least 1 row starting from the first row and upload again.';
const IMPORT_EMPTY_ROWS_ERROR = IMPORT_EMPTY_DATA_ERROR;
const IMPORT_TEMPLATE_EXPIRED_ERROR = 'แม่แบบนี้หมดอายุ เนื่องจากมีการบันทึกข้อมูลใหม่ในระบบแล้ว ทำให้รหัส Number Code เริ่มต้นในไฟล์ไม่ตรงกับลำดับปัจจุบันของระบบ กรุณาดาวน์โหลดแม่แบบใหม่แล้วนำข้อมูลไปวาง / This template has expired because new records were saved in the system. Please download a new template so Number Codes stay consecutive.';
const IMPORT_SELECT_ZONE_SHEET_ERROR = 'ไม่สามารถสร้างหรือนำเข้าแม่แบบในมุมมองรวม (All Zones / All Size Magazine) ได้ เนื่องจากแม่แบบต้องผูกกับโซนและชีตปลายทางที่ชัดเจน กรุณาเลือกโซนและชีตที่เปิดใช้งานก่อน / Cannot generate or import a template for All Zones / All Sheets. Please select an active Zone and Sheet first.';

// Data Backup & Restore (Data Time-Machine) configuration
const BACKUP_SCHEMA_VERSION           = '1';
const BACKUP_DEFAULT_RETENTION_MONTHS = 12;       // default months to retain monthly_auto snapshots
const BACKUP_MIN_RETENTION_MONTHS     = 1;        // minimum configurable retention months
const BACKUP_MAX_RETENTION_MONTHS     = 60;       // maximum configurable retention months (5 years)
const BACKUP_RETENTION_OPTIONS        = [1, 3, 6, 12, 18, 24, 36, 60];
const BACKUP_MAX_PRE_RESTORE_KEEP     = 10;       // max pre_restore safety snapshots kept
const BACKUP_MAX_UPLOAD_BYTES         = 10485760; // 10 MB max uploaded .json backup file size

const BACKUP_CSRF_ERROR = 'ดำเนินการไม่สำเร็จ เนื่องจากเซสชันหมดอายุหรือโทเค็นความปลอดภัย (CSRF) ไม่ถูกต้อง กรุณารีเฟรชหน้าเว็บแล้วลองใหม่อีกครั้ง / Action refused because the security token (CSRF) is missing or invalid. Please refresh the page and try again.';
const BACKUP_METHOD_ERROR = 'ไม่อนุญาตให้เรียกด้วยเมธอดนี้ เนื่องจากคำสั่งแก้ไขต้องส่งแบบ POST เท่านั้น กรุณาดำเนินการผ่านหน้าต่างระบบสำรองข้อมูล / Method not allowed (POST required). Please submit from the Data Backup Manager.';
const BACKUP_NOT_FOUND_ERROR = 'ไม่พบจุดสำรองข้อมูล (Snapshot) ที่ระบุ อาจถูกลบไปแล้วหรือรหัสไม่ถูกต้อง กรุณารีเฟรชรายการแล้วเลือกใหม่ / Snapshot not found. It may have been deleted; please refresh the list and try again.';
const BACKUP_INVALID_RETENTION_ERROR = 'ตั้งค่าจำนวนเดือนที่เก็บ Auto Backup ไม่สำเร็จ เนื่องจากค่าต้องอยู่ระหว่าง 1 ถึง 60 เดือน กรุณาเลือกจำนวนเดือนที่ถูกต้อง / Invalid retention period. Please choose between 1 and 60 months.';
const BACKUP_UPLOAD_EMPTY_ERROR = 'ไม่สามารถนำเข้าไฟล์สำรองข้อมูลได้ เนื่องจากยังไม่ได้เลือกไฟล์ (.json) หรือไฟล์ว่างเปล่า กรุณาเลือกไฟล์สำรองข้อมูลที่ดาวน์โหลดจากระบบ / No backup file uploaded or the file is empty. Please select a valid AOI backup (.json) file.';
const BACKUP_UPLOAD_TOO_LARGE_ERROR = 'ไม่สามารถนำเข้าไฟล์สำรองข้อมูลได้ เนื่องจากไฟล์มีขนาดใหญ่เกินกำหนด (สูงสุดไม่เกิน 10 MB) กรุณาใช้ไฟล์สำรองข้อมูลมาตรฐานจากระบบ / Backup file exceeds the 10 MB size limit.';
const BACKUP_UPLOAD_INVALID_JSON_ERROR = 'ไม่สามารถนำเข้าไฟล์สำรองข้อมูลได้ เนื่องจากโครงสร้างไฟล์ JSON ไม่ถูกต้องหรือไม่ใช่ไฟล์สำรองข้อมูลของระบบ AOI กรุณาใช้ไฟล์ .json ที่ดาวน์โหลดจากระบบนี้เท่านั้น / Invalid backup file format. Only genuine AOI Data Snapshot (.json) files exported from this system are accepted.';
const BACKUP_CHECKSUM_MISMATCH_ERROR = 'ไม่สามารถนำเข้าหรือกู้คืนข้อมูลได้ เนื่องจากลายเซ็นดิจิทัล (Checksum / HMAC) ของไฟล์ไม่ตรงกับข้อมูลภายใน ไฟล์อาจถูกแก้ไขหรือเสียหาย กรุณาใช้ไฟล์สำรองข้อมูลต้นฉบับที่ไม่ถูกดัดแปลง / Snapshot integrity check failed (checksum/signature mismatch). The backup data may have been modified or corrupted.';
const BACKUP_LOCK_BUSY_ERROR = 'ไม่สามารถกู้คืนข้อมูลได้ในขณะนี้ เนื่องจากระบบกำลังบันทึกหรือนำเข้าข้อมูลจากผู้ใช้อื่นอยู่ กรุณารอสักครู่แล้วกดกู้คืนใหม่อีกครั้ง / System is currently busy with another write or import operation. Please wait a moment and try restoring again.';

// Status styling map: status => [container classes, text class, label text]
const STATUS_STYLE = [
    'G'  => ['border-emerald-300 bg-emerald-50', 'text-emerald-700', 'G'],
    'D'  => ['border-red-300 bg-red-50',         'text-red-700',     'D'],
    'GD' => ['border-amber-300 bg-amber-50',     'text-amber-700',   'G+D'],
];

const BOARD_TYPES = ['ES3261A', 'Aluminum', 'L67068'];

const BOARD_SIDES = ['F-Side', 'B-Side'];

const OTHER_OPTIONS = ['Bare', 'Bad Mark'];

// Other values that have no Board Classification: G / D / G+D is saved empty and locked in the form
const OTHER_NO_CLASS = ['Bare', 'Bad Mark'];

// Single source of truth for AOI defect codes (code => label)
const DEFECT_LABELS = [
    1  => 'WRONG COMP.',
    2  => 'COMP. MISDIRECTION',
    3  => 'NON COMP.',
    4  => 'COMP. DAMAGE',
    5  => 'TOMBSTONE',
    6  => 'COMP. MISPOSITION',
    7  => 'COMP. LIFT',
    11 => 'INSUFFICIENT SOLDER',
    13 => 'SOLDER NOT MELT',
    14 => 'SOLDER ON COMP.',
    17 => 'SOLDER BALL',
    18 => 'SOLDER BRIDGE',
    20 => 'SOLDER OPEN',
];

// AOI Program Tracking Constants
const PROGRAM_STAGES = [
    1 => ['key' => 'stage_1', 'short' => 'Capture', 'label' => 'Capture P/D', 'th' => 'ถ่ายภาพชิ้นงาน P/D'],
    2 => ['key' => 'stage_2', 'short' => 'Good',    'label' => 'Make Good / Sheet', 'th' => 'สร้างแผ่น Good / Sheet'],
    3 => ['key' => 'stage_3', 'short' => 'G+D',     'label' => 'Master Good+Defect', 'th' => 'รวม Master G+D'],
    4 => ['key' => 'stage_4', 'short' => 'Test',    'label' => 'Run Test Program', 'th' => 'ทดสอบโปรแกรมเสร็จ'],
];

const PROGRAM_STAGE_STATUS = [
    0 => ['code' => 'not_started', 'label' => 'ยังไม่เริ่ม / Not Started', 'icon' => 'fa-regular fa-circle', 'color' => 'slate'],
    1 => ['code' => 'in_progress', 'label' => 'กำลังดำเนินการ / In Progress', 'icon' => 'fa-solid fa-circle-half-stroke', 'color' => 'amber'],
    2 => ['code' => 'complete',    'label' => 'เสร็จสมบูรณ์ / Complete',    'icon' => 'fa-solid fa-check', 'color' => 'emerald'],
    9 => ['code' => 'not_needed',  'label' => 'ไม่ต้องทำ / N/A',            'icon' => 'fa-solid fa-slash', 'color' => 'slate-strike'],
];

const PROGRAM_MACHINES = ['OMRON (2D)', 'YAMAHA (3D)', 'TRI INNOVATION'];
const PROGRAM_SIDES    = ['F-Side', 'B-Side'];

// ──────────────────────────────────────────────
// Data line (aoi | spi)
// ──────────────────────────────────────────────

/** Data line of this request: ?line=spi / ?line=dummy (GET or POST), anything else -> 'aoi'. Read once. */
function dataLine(): string
{
    static $line = null;
    if ($line === null) {
        $v    = $_GET['line'] ?? $_POST['line'] ?? 'aoi';
        $line = in_array($v, ['spi', 'dummy'], true) ? $v : 'aoi';
    }
    return $line;
}

/** Table $base of data line $line: <line>_<base> for the LINE_TABLES off the AOI line, else $base */
function lineTable(string $line, string $base): string
{
    return $line !== 'aoi' && in_array($base, LINE_TABLES, true) ? "{$line}_$base" : $base;
}

/** Table $base of this request's data line (see dataLine()) */
function tbl(string $base): string
{
    return lineTable(dataLine(), $base);
}

/** Number Code prefix of this request's data line: AOI-P1, SPI-P1 or DUM-P1 */
function codePrefix(): string
{
    return ['aoi' => CODE_PREFIX, 'spi' => SPI_CODE_PREFIX, 'dummy' => DUMMY_CODE_PREFIX][dataLine()];
}

/** Name of the MySQL lock that serializes Number Code generation of this request's data line */
function numberCodeLockName(): string
{
    return dataLine() . '_board_number_code';
}

// ──────────────────────────────────────────────
// Zone & Sheet Helpers (zones / sheets tables, see topology())
// ──────────────────────────────────────────────
//
// Enabled vs disabled (is_active = 0): a disabled zone or sheet keeps its records and still opens from a direct
// link or export (normalizeZone / resolveSheetInZone accept it), but it is left out of the zone selector and the
// sheet tabs and takes no new records or Magazines (zoneSheets() without $includeDisabled, insertBlockedReason()).
// A deleted key no longer exists, so links to it fall back as before: zone -> DEFAULT_ZONE, sheet -> 'ALL'.

/**
 * Zone & Sheet topology from the `zones` / `sheets` tables, the source of truth (seeded once by seedTopology()).
 * Read once per request and cached:
 *   'zones'  => [zoneKey  => ['key', 'label', 'short_label', 'sort_order', 'is_active', 'created_at', 'sheets' => [sheetKey, ...]]]
 *   'sheets' => [sheetKey => ['key', 'zone', 'label', 'prefix', 'dot', 'sort_order', 'is_active', 'created_at']]
 * Both maps follow sort_order and include disabled rows; the helpers below decide what a caller sees.
 *
 * $pdo picks the database. Helpers that take no handle read the database of the last call that passed one
 * (runMigrations() and saveBoardRecord() pass theirs, so code that works on a given handle - tests, CLI tools -
 * never falls through to db()); only with no handle at all is db() used. $refresh = true re-reads the tables,
 * e.g. after an administrator changed them.
 * Each data line has its own tables and its own cache entry: the request's line (dataLine()) is read.
 */
function topology(?PDO $pdo = null, bool $refresh = false): array
{
    static $source = null;
    static $cache  = [];   // data line => topology

    if ($pdo !== null && $pdo !== $source) {
        $source = $pdo;
        $cache  = [];
    }
    if ($source === null) {
        $source = db();   // the first db() call may already fill $cache through runMigrations()
    }
    $line = dataLine();
    if (!isset($cache[$line]) || $refresh) {
        $cache[$line] = loadTopology($source, $line);
    }
    return $cache[$line];
}

/** Read `zones` + `sheets` of data line $line into the shape described at topology() */
function loadTopology(PDO $pdo, string $line): array
{
    $topo = ['zones' => [], 'sheets' => []];
    foreach ($pdo->query('SELECT zone_key, label, short_label, sort_order, is_active, created_at FROM ' . lineTable($line, 'zones') . ' ORDER BY sort_order, zone_key') as $r) {
        $key = (string)$r['zone_key'];
        $topo['zones'][$key] = [
            'key'         => $key,
            'label'       => (string)$r['label'],
            'short_label' => (string)$r['short_label'],
            'sort_order'  => (int)$r['sort_order'],
            'is_active'   => (int)$r['is_active'] === 1,
            'created_at'  => (string)$r['created_at'],
            'sheets'      => [],
        ];
    }
    foreach ($pdo->query('SELECT sheet_key, zone_key, label, shelf_prefix, dot_color, sort_order, is_active, created_at FROM ' . lineTable($line, 'sheets') . ' ORDER BY sort_order, sheet_key') as $r) {
        $key  = (string)$r['sheet_key'];
        $zone = (string)$r['zone_key'];
        $dot  = (string)$r['dot_color'];
        $topo['sheets'][$key] = [
            'key'        => $key,
            'zone'       => $zone,
            'label'      => (string)$r['label'],
            'prefix'     => (string)$r['shelf_prefix'],
            'dot'        => isset(SHEET_DOT_PALETTE[$dot]) ? $dot : SHEET_DOT_FALLBACK,
            'sort_order' => (int)$r['sort_order'],
            'is_active'  => (int)$r['is_active'] === 1,
            'created_at' => (string)$r['created_at'],
        ];
        if (isset($topo['zones'][$zone])) {
            $topo['zones'][$zone]['sheets'][] = $key;
        }
    }
    return $topo;
}

/** Validate zone against the zones table (enabled or disabled, so direct links keep working); fallback to DEFAULT_ZONE */
function normalizeZone(?string $zone): string
{
    $zone = trim((string)$zone);
    return isset(topology()['zones'][$zone]) ? $zone : DEFAULT_ZONE;
}

/** Is $zone the "All Zones" view (?zone=ALL)? */
function isAllZones(?string $zone): bool
{
    return $zone === ALL_ZONES;
}

/** Zone of a page / API request: ALL_ZONES, or a real zone validated like normalizeZone() */
function normalizeZoneView(?string $zone): string
{
    return isAllZones(trim((string)$zone)) ? ALL_ZONES : normalizeZone($zone);
}

/**
 * Zones listed by the All Zones view, in zone order: enabled zones that have at least one sheet
 * (disabled sheets count: their records still show). Disabled zones are hidden from the selector, so they stay out too.
 * @return string[]
 */
function allZonesWithSheets(): array
{
    $out = [];
    foreach (topology()['zones'] as $key => $z) {
        if ($z['is_active'] && !empty($z['sheets'])) {
            $out[] = (string)$key;
        }
    }
    return $out;
}

/** Zones a view covers: every zone of the All Zones view, or just $zone */
function viewZones(string $zone): array
{
    return isAllZones($zone) ? allZonesWithSheets() : [$zone];
}

/**
 * SQL for "zone is one of $zones": ['zone IN (:zp0, :zp1)', [':zp0' => 'General', ...]].
 * No zones -> '1 = 0' (matches nothing).
 */
function zoneInClause(array $zones, string $column = 'zone', string $prefix = ':zp'): array
{
    if (!$zones) {
        return ['1 = 0', []];
    }
    $names  = [];
    $params = [];
    foreach (array_values($zones) as $i => $z) {
        $names[]                 = $prefix . $i;
        $params[$prefix . $i]    = (string)$z;
    }
    return [$column . ' IN (' . implode(', ', $names) . ')', $params];
}

/**
 * KPI numbers of the All Zones view (every zone from allZonesWithSheets(), all their sheets).
 * Same keys as the per-zone KPI block in includes/page-data.php / api/sheet_data.php.
 */
function allZonesKpi(PDO $pdo): array
{
    $zones = allZonesWithSheets();
    $cnt   = ['G' => 0, 'D' => 0, 'GD' => 0];
    $out   = [
        'zones' => $zones, 'cnt' => $cnt, 'total' => 0, 'pctG' => 0, 'magCount' => 0,
        'capacity' => 0, 'usedShelves' => 0, 'util' => 0, 'maxShelf' => 0,
        'shelfRangeText' => 'ยังไม่มี Shelf ในโซนนี้ / No shelves in this zone',
        'sheetKeys' => [], 'zoneCounts' => array_fill_keys($zones, 0),
    ];
    if (!$zones) {
        return $out;
    }

    [$zSql, $zParams] = zoneInClause($zones);
    $st = $pdo->prepare("SELECT status, COUNT(*) c FROM " . tbl('boards') . " WHERE $zSql GROUP BY status");
    $st->execute($zParams);
    foreach ($st as $r) {
        if (isset($cnt[$r['status']])) {
            $cnt[$r['status']] = (int)$r['c'];
        }
    }
    $st = $pdo->prepare("SELECT zone, COUNT(*) c FROM " . tbl('boards') . " WHERE $zSql GROUP BY zone");
    $st->execute($zParams);
    foreach ($st as $r) {
        if (isset($out['zoneCounts'][$r['zone']])) {
            $out['zoneCounts'][$r['zone']] = (int)$r['c'];
        }
    }

    $magCount = 1;
    $capacity = 0;
    $used     = 0;
    $prefixes = [];
    foreach ($zones as $z) {
        foreach (array_keys(zoneSheets($z, true)) as $shKey) {
            $out['sheetKeys'][] = $shKey;
            $prefixes[]         = shelfPrefix((string)$shKey);
            $shMag = magazineCount($pdo, (string)$shKey);
            $magCount = max($magCount, $shMag);
            $shCap    = $shMag * MAGAZINE_SIZE;
            $capacity += $shCap;
            $uSt = $pdo->prepare('SELECT COUNT(DISTINCT shelf_no) FROM ' . tbl('boards') . ' WHERE zone = ? AND sheet = ? AND shelf_no BETWEEN 1 AND ?');
            $uSt->execute([$z, $shKey, $shCap]);
            $used += (int)$uSt->fetchColumn();
        }
    }
    $maxSt = $pdo->prepare("SELECT COALESCE(MAX(shelf_no), 0) FROM " . tbl('boards') . " WHERE $zSql");
    $maxSt->execute($zParams);

    $total = array_sum($out['zoneCounts']);
    $capacity = max(1, $capacity);
    $out['cnt']            = $cnt;
    $out['total']          = $total;
    $out['pctG']           = $total ? (int)round($cnt['G'] / $total * 100) : 0;
    $out['magCount']       = $magCount;
    $out['capacity']       = $capacity;
    $out['usedShelves']    = $used;
    $out['util']           = min(100, (int)round($used / $capacity * 100));
    $out['maxShelf']       = (int)$maxSt->fetchColumn();
    $out['shelfRangeText'] = $total
        ? 'All Zones (' . count($zones) . ') · All Sheets (' . implode(', ', array_values(array_unique($prefixes))) . ')'
        : 'No boards yet';
    return $out;
}

/**
 * Sheets of $zone in tab order: [sheetKey => [label, dotClass], ...].
 * Enabled sheets only (tabs, Add Board, Magazine); $includeDisabled adds the disabled ones (direct links, All Size totals).
 */
function zoneSheets(string $zone, bool $includeDisabled = false): array
{
    $topo = topology();
    $out  = [];
    foreach ($topo['zones'][normalizeZone($zone)]['sheets'] ?? [] as $shKey) {
        $sh = $topo['sheets'][$shKey];
        if ($includeDisabled || $sh['is_active']) {
            $out[$shKey] = [$sh['label'], $sh['dot']];
        }
    }
    return $out;
}

/** Does $zone have at least one enabled sheet (or any sheet with $includeDisabled)? */
function zoneHasSheets(string $zone, bool $includeDisabled = false): bool
{
    return !empty(zoneSheets($zone, $includeDisabled));
}

/** Default concrete sheet for a zone (e.g. for $modalSheet): its first enabled sheet, or '' when it has none */
function defaultSheetForZone(string $zone): string
{
    return (string)array_key_first(zoneSheets($zone));
}

/**
 * Validate $sheet within $zone: 'ALL', or any sheet of that zone incl. disabled ones (their records stay reachable
 * by link / export). Anything else (deleted, unknown, another zone's sheet) falls back to $fallback.
 */
function resolveSheetInZone(string $zone, ?string $sheet, string $fallback = 'ALL'): string
{
    $sheet = trim((string)$sheet);
    if ($sheet === 'ALL') {
        return 'ALL';
    }
    return isset(zoneSheets($zone, true)[$sheet]) ? $sheet : $fallback;
}

/** Find which zone owns $sheet (defaults to DEFAULT_ZONE if unknown) */
function sheetZone(string $sheet): string
{
    return topology()['sheets'][$sheet]['zone'] ?? DEFAULT_ZONE;
}

/** Is $sheet a sheet in the sheets table (enabled or disabled)? */
function sheetExists(string $sheet): bool
{
    return $sheet !== '' && isset(topology()['sheets'][$sheet]);
}

function sheetIsActive(string $sheet): bool
{
    return (topology()['sheets'][$sheet]['is_active'] ?? false) === true;
}

function zoneIsActive(string $zone): bool
{
    return (topology()['zones'][$zone]['is_active'] ?? false) === true;
}

/** Zone display label, e.g. "ทั่วไป / General" */
function zoneLabel(string $zone): string
{
    if (isAllZones($zone)) {
        return 'ทุกโซน / All Zones';
    }
    return topology()['zones'][$zone]['label'] ?? $zone;
}

/** Zones offered in the zone selector: every enabled zone, plus $current while a direct link shows a disabled one */
function selectableZones(string $current): array
{
    $keys = [];
    foreach (topology()['zones'] as $key => $z) {
        if ($z['is_active'] || $key === $current) {
            $keys[] = (string)$key;
        }
    }
    return $keys;
}

/** Zone selector text: label + number of enabled shelves, e.g. "ทั่วไป / General (4 Shelf)" (JS: zoneOptionLabelJs) */
function zoneOptionLabel(string $zone): string
{
    $z = topology()['zones'][$zone] ?? null;
    if ($z === null) {
        return $zone;
    }
    $enabled = count(zoneSheets($zone));
    if (!$z['is_active']) {
        $suffix = ' (ปิดใช้งาน / Disabled)';
    } elseif ($enabled > 0) {
        $suffix = " ({$enabled} Shelf)";
    } else {
        $suffix = zoneHasSheets($zone, true) ? ' (ไม่มี Shelf ที่เปิดใช้งาน / No active shelves)' : ' (ยังไม่มี Shelf / No shelves)';
    }
    return $z['label'] . $suffix;
}

/**
 * Why a new record cannot be saved to $sheet in $zone, or '' when it can (JS: insertBlockedReasonJs).
 * Checked in the order a user can fix it: empty zone, disabled zone, no enabled sheet, disabled sheet, no sheet picked.
 */
function insertBlockedReason(string $zone, string $sheet): string
{
    if (isAllZones($zone)) {
        return ALL_ZONES_INSERT_ERROR;
    }
    $zone = normalizeZone($zone);
    if (!zoneHasSheets($zone, true)) {
        return EMPTY_ZONE_INSERT_ERROR;
    }
    if (!zoneIsActive($zone)) {
        return INACTIVE_ZONE_INSERT_ERROR;
    }
    if (!zoneHasSheets($zone)) {
        return NO_ACTIVE_SHEET_INSERT_ERROR;
    }
    if (isset(zoneSheets($zone, true)[$sheet]) && !sheetIsActive($sheet)) {
        return INACTIVE_SHEET_INSERT_ERROR;
    }
    if ($sheet === '' || $sheet === 'ALL' || !isset(zoneSheets($zone)[$sheet])) {
        return ALL_SIZE_INSERT_ERROR;
    }
    return '';
}

/** Label for KPI shelf range when viewing All Sheets in $zone, e.g. "All Sheets (CD, A, B, C)" (disabled sheets included) */
function allSheetsRangeLabel(string $zone): string
{
    $sheets = array_keys(zoneSheets($zone, true));
    if (empty($sheets)) {
        return 'All Sheets';
    }
    $prefixes = array_values(array_unique(array_map(static fn($sh): string => shelfPrefix((string)$sh), $sheets)));
    return 'All Sheets (' . implode(', ', $prefixes) . ')';
}

/**
 * Topology for the browser (window.TOPOLOGY in components/layout/scripts.php, api/topology.php responses).
 * Order travels in arrays (zoneOrder, zones[].sheets): JS objects would reorder integer-like keys.
 */
function topologyForJs(): array
{
    $topo  = topology();
    $zones = [];
    foreach ($topo['zones'] as $key => $z) {
        $zones[$key] = ['label' => $z['label'], 'short' => $z['short_label'], 'active' => $z['is_active'], 'sheets' => $z['sheets']];
    }
    $sheets = [];
    foreach ($topo['sheets'] as $key => $sh) {
        $sheets[$key] = ['label' => $sh['label'], 'dot' => $sh['dot'], 'prefix' => $sh['prefix'], 'zone' => $sh['zone'], 'active' => $sh['is_active']];
    }
    return [
        'defaultZone' => DEFAULT_ZONE,
        'zoneOrder'   => array_map('strval', array_keys($zones)),
        'zones'       => (object)$zones,
        'sheets'      => (object)$sheets,
    ];
}

// ──────────────────────────────────────────────
// General Helpers
// ──────────────────────────────────────────────

/**
 * Parse boards.defects column (e.g. "1,5,20,OTHER:รายละเอียด") into structured parts:
 * - codes: int[] of valid DEFECT_LABELS keys
 * - other: bool (true when OTHER or OTHER:<text> is present)
 * - other_text: string (detail text after OTHER:, or empty string)
 */
function parseDefects(?string $raw): array
{
    $raw = trim((string)$raw);
    if ($raw === '') {
        return ['codes' => [], 'other' => false, 'other_text' => ''];
    }

    $codes     = [];
    $hasOther  = false;
    $otherText = '';

    // updateDefectsInput() appends OTHER or OTHER:<text> at the end; extract it first in case <text> contains commas
    if (preg_match('/(?:^|,)OTHER:(.*)$/s', $raw, $m, PREG_OFFSET_CAPTURE)) {
        $hasOther  = true;
        $otherText = trim($m[1][0]);
        $raw       = substr($raw, 0, (int)$m[0][1]);
    }

    foreach (explode(',', $raw) as $part) {
        $part = trim($part);
        if ($part === '') continue;
        if ($part === 'OTHER') {
            $hasOther = true;
        } elseif (str_starts_with($part, 'OTHER:')) {
            $hasOther  = true;
            $otherText = trim(substr($part, 6));
        } elseif (ctype_digit($part)) {
            $code = (int)$part;
            if (isset(DEFECT_LABELS[$code]) && !in_array($code, $codes, true)) {
                $codes[] = $code;
            }
        }
    }

    return [
        'codes'      => $codes,
        'other'      => $hasOther,
        'other_text' => $otherText,
    ];
}

/** HTML escape */
function h(?string $s): string
{
    return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Read a GET param as a plain string (ignores array-style params like ?x[]=1) */
function qs(string $key, string $default = ''): string
{
    $v = $_GET[$key] ?? $default;
    return is_scalar($v) ? (string)$v : $default;
}

/** Build URL preserving current query + overrides */
function url(array $over = []): string
{
    $q = array_merge($_GET, $over);
    foreach ($q as $k => $v) {
        if ($v === null || $v === '') unset($q[$k]);
    }
    return '?' . http_build_query($q);
}

/** CSRF token (stored in session) */
function csrf(): string
{
    return $_SESSION['csrf'] ??= bin2hex(random_bytes(16));
}

/** Sort link generator */
function sortLink(string $col, string $cur, string $curDir): string
{
    $nextDir = ($cur === $col && $curDir === 'ASC') ? 'desc' : 'asc';
    return h(url(['sort' => $col, 'dir' => $nextDir, 'page' => null]));
}

/** 1 => 1st, 2 => 2nd, 3 => 3rd, 4 => 4th, 11 => 11th, 21 => 21st ... */
function ordinal(int $n): string
{
    $s = ['th', 'st', 'nd', 'rd'];
    $v = $n % 100;
    return $n . ($s[($v - 20) % 10] ?? $s[$v] ?? $s[0]);
}

/** Shelf range of Magazine $n (1-based): 1 => [1, 50], 2 => [51, 100], ... */
function magazineRange(int $n): array
{
    return [($n - 1) * MAGAZINE_SIZE + 1, $n * MAGAZINE_SIZE];
}

/** Heading text, e.g. "Magazine 2nd = 51-100" */
function magazineTitle(int $n): string
{
    [$a, $b] = magazineRange($n);
    return 'Magazine ' . ordinal($n) . " = $a-$b";
}

/**
 * Parse a period string 'YYYY-MM' into a [from, to) date range for created_at filtering.
 * Returns null for 'ALL' or invalid values. Works with both MySQL and SQLite.
 * @return ?array{string, string}  ['YYYY-MM-DD 00:00:00', 'YYYY-MM-DD 00:00:00']
 */
function periodRange(string $p): ?array
{
    if ($p === 'THIS') {
        $p = date('Y-m');
    }
    if ($p === 'ALL') {
        return null;
    }
    if (preg_match('/^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/', $p, $m)) {
        $y  = (int)$m[1];
        $mo = (int)$m[2];
        $d  = (int)$m[3];
        if (!checkdate($mo, $d, $y)) {
            return null;
        }
        $from = sprintf('%04d-%02d-%02d 00:00:00', $y, $mo, $d);
        $next = date('Y-m-d', mktime(0, 0, 0, $mo, $d + 1, $y));
        return [$from, $next . ' 00:00:00'];
    }
    if (!preg_match('/^(\d{4})-(0[1-9]|1[0-2])$/', $p, $m)) {
        return null;
    }
    $y  = (int)$m[1];
    $mo = (int)$m[2];
    $from = sprintf('%04d-%02d-01 00:00:00', $y, $mo);
    if ($mo === 12) {
        $to = sprintf('%04d-01-01 00:00:00', $y + 1);
    } else {
        $to = sprintf('%04d-%02d-01 00:00:00', $y, $mo + 1);
    }
    return [$from, $to];
}

/**
 * Available period options for the filter dropdown: months that actually have data
 * within the given zone (and optional sheet), ordered newest → oldest.
 * Each element: ['value' => 'YYYY-MM', 'label' => 'ต.ค. 2026', 'count' => 4]
 * Works with both MySQL and SQLite (uses string substr on created_at).
 * Supports both signatures: periodOptions(PDO $pdo, string $zone, string $sheet = 'ALL')
 * and periodOptions(string $zone, string $sheet = 'ALL', ?PDO $pdo = null).
 */
function periodOptions($a, $b = 'ALL', $c = null): array
{
    if ($a instanceof PDO) {
        $pdo   = $a;
        $zone  = (string)$b;
        $sheet = is_string($c) ? $c : 'ALL';
    } else {
        $pdo   = ($c instanceof PDO) ? $c : db();
        $zone  = (string)$a;
        $sheet = (string)$b;
    }
    if (isAllZones($zone)) {
        [$zoneSql, $params] = zoneInClause(allZonesWithSheets());
        $where = [$zoneSql];
    } else {
        $where  = ['zone = :zone'];
        $params = [':zone' => $zone];
    }
    if ($sheet !== 'ALL' && !isAllZones($zone)) {
        $where[]          = 'sheet = :sheet';
        $params[':sheet'] = $sheet;
    }
    $whereSql = implode(' AND ', $where);

    // SUBSTR works on both MySQL and SQLite for 'YYYY-MM-DD HH:MM:SS' strings
    // created_at > '1970-01-01' avoids SQLSTATE[HY000]: 1525 Incorrect DATETIME value: '' on MySQL strict mode
    $sql = "SELECT SUBSTR(created_at, 1, 7) AS ym, COUNT(*) AS cnt
            FROM " . tbl('boards') . "
            WHERE $whereSql AND created_at IS NOT NULL AND created_at > '1970-01-01'
            GROUP BY ym
            ORDER BY ym DESC";

    $st = $pdo->prepare($sql);
    $st->execute($params);

    // Thai abbreviated month names (1-indexed)
    $thaiMonths = [
        1 => 'ม.ค.', 2 => 'ก.พ.', 3 => 'มี.ค.', 4 => 'เม.ย.',
        5 => 'พ.ค.', 6 => 'มิ.ย.', 7 => 'ก.ค.', 8 => 'ส.ค.',
        9 => 'ก.ย.', 10 => 'ต.ค.', 11 => 'พ.ย.', 12 => 'ธ.ค.',
    ];

    $options = [];
    while ($r = $st->fetch()) {
        $ym = (string)$r['ym'];
        if (!preg_match('/^(\d{4})-(0[1-9]|1[0-2])$/', $ym, $m)) continue;
        $y   = (int)$m[1];
        $mo  = (int)$m[2];
        $options[] = [
            'value' => $ym,
            'label' => ($thaiMonths[$mo] ?? $m[2]) . " $y",
            'count' => (int)$r['cnt'],
        ];
    }
    return $options;
}

/**
 * Shelf filter value -> [from, to] shelf_no range, or null.
 * "M2" = Magazine 2nd (51-100); the old B1-B10 / B11-B20 / B21-B25 keys still work for existing links.
 */
function shelfFilterRange(string $f): ?array
{
    if (preg_match('/^M(\d{1,2})$/', $f, $m) && (int)$m[1] >= 1) return magazineRange((int)$m[1]);
    return ['B1-B10' => [1, 10], 'B11-B20' => [11, 20], 'B21-B25' => [21, 25]][$f] ?? null;
}

/**
 * Number of Magazines a sheet has (>= 1). Stored in sheet_magazines, but never less than what
 * the existing shelf numbers need (e.g. a record on shelf 60 implies 2 Magazines).
 */
function magazineCount(PDO $pdo, string $sheet): int
{
    if ($sheet === '' || !isset(topology($pdo)['sheets'][$sheet])) {
        return 0;
    }
    $st = $pdo->prepare('SELECT magazines FROM ' . tbl('sheet_magazines') . ' WHERE sheet = ?');
    $st->execute([$sheet]);
    $stored = (int)$st->fetchColumn();

    $st = $pdo->prepare('SELECT COALESCE(MAX(shelf_no), 0) FROM ' . tbl('boards') . ' WHERE sheet = ?');
    $st->execute([$sheet]);
    $needed = (int)ceil((int)$st->fetchColumn() / MAGAZINE_SIZE);

    return max(1, $stored, $needed);
}

/** Magazine / Slot text stored with a record, e.g. "Magazine 5th · Slot 10" */
function magazineSlotText(string $sheet, int $shelfNo): string
{
    $magazine = intdiv($shelfNo - 1, MAGAZINE_SIZE) + 1;
    $slot = (($shelfNo - 1) % MAGAZINE_SIZE) + 1;
    return 'Magazine ' . ordinal($magazine) . ' · Slot ' . $slot;
}

/** Magazine / Slot text of an existing row: clean UI display without technical sheet prefix */
function magazineSlotDisplay(array $row): string
{
    $val = !empty($row['mag_slot']) ? (string)$row['mag_slot'] : '';
    if ($val !== '') {
        // Strip sheet prefix if present, e.g. "B200_Gen Magazine 1st · Slot 9" -> "Magazine 1st · Slot 9"
        if (preg_match('/(Magazine\s+\w+\s*·\s*Slot\s+\d+)/u', $val, $m)) {
            return $m[1];
        }
        return $val;
    }
    $no = (int)($row['shelf_no'] ?? 0);
    return 'Magazine ' . ordinal(intdiv($no - 1, MAGAZINE_SIZE) + 1) . ' · Slot ' . ((($no - 1) % MAGAZINE_SIZE) + 1);
}

/** Shelf letter prefix of a sheet (sheets.shelf_prefix, e.g. AX for shelves AX1, AX2 ...), '' for an unknown sheet */
function shelfPrefix(string $sheet): string
{
    return topology()['sheets'][$sheet]['prefix'] ?? '';
}

/** Shelf number from a shelf slot of this sheet (AX12 => 12), case-insensitive & trimmed, or null if not valid */
function parseShelf(string $sheet, string $shelf): ?int
{
    if (!sheetExists($sheet)) return null;
    $shelf = strtoupper(trim($shelf));
    if (!preg_match('/^' . preg_quote(strtoupper(shelfPrefix($sheet)), '/') . '(\d{1,4})$/', $shelf, $m)) return null;
    return (int)$m[1] >= 1 ? (int)$m[1] : null;
}

/** Is $code a valid Number Code, e.g. AOI-P1-25-12-023 (running 001-999, month 01-12)? */
function isValidNumberCode(string $code): bool
{
    return (bool)preg_match('/^' . preg_quote(codePrefix(), '/') . '-\d{2}-(0[1-9]|1[0-2])-(?!000)\d{3}$/', $code);
}

/**
 * Next system-wide Number Code in the current month (Asia/Bangkok).
 * Running number is shared across ALL zones and ALL sheets and restarts at 001 each month.
 * Uses MAX()+1 across all rows in `boards` for that YY-MM prefix, so gaps left by deleting
 * a middle record are not refilled.
 *
 * @throws RuntimeException when the system already used 999 codes this month
 */
function nextNumberCode(PDO $pdo, ?DateTimeInterface $at = null): string
{
    $at ??= new DateTimeImmutable('now', new DateTimeZone(CODE_TZ));
    $prefix = sprintf('%s-%s-%s-', codePrefix(), $at->format('y'), $at->format('m'));

    $st = $pdo->prepare('SELECT MAX(CAST(SUBSTRING(code, ?) AS UNSIGNED)) FROM ' . tbl('boards') . ' WHERE code LIKE ?');
    $st->execute([strlen($prefix) + 1, $prefix . '___']);
    $next = (int)$st->fetchColumn() + 1;

    if ($next > CODE_MAX_RUN) {
        throw new RuntimeException(CODE_MAX_RUN_ERROR);
    }
    return $prefix . str_pad((string)$next, 3, '0', STR_PAD_LEFT);
}

/**
 * Detailed monthly sequence status for template generation and import validation.
 * @return array{
 *   prefix: string,
 *   month_prefix: string,
 *   year_month: string,
 *   next_num: int,
 *   next_run: int,
 *   remaining: int,
 *   remaining_in_month: int,
 *   next_code: ?string
 * }
 */
function nextNumberCodeInfo(PDO $pdo, ?DateTimeInterface $at = null): array
{
    $at ??= new DateTimeImmutable('now', new DateTimeZone(CODE_TZ));
    $ym          = $at->format('y') . '-' . $at->format('m');
    $monthPrefix = sprintf('%s-%s', codePrefix(), $ym);
    $prefix      = $monthPrefix . '-';

    $st = $pdo->prepare('SELECT MAX(CAST(SUBSTRING(code, ?) AS UNSIGNED)) FROM ' . tbl('boards') . ' WHERE code LIKE ?');
    $st->execute([strlen($prefix) + 1, $prefix . '___']);
    $nextNum   = (int)$st->fetchColumn() + 1;
    $remaining = max(0, CODE_MAX_RUN - $nextNum + 1);
    $nextCode  = $remaining > 0 ? ($prefix . str_pad((string)$nextNum, 3, '0', STR_PAD_LEFT)) : null;

    return [
        'prefix'             => $prefix,
        'month_prefix'       => $monthPrefix,
        'year_month'         => $ym,
        'next_num'           => $nextNum,
        'next_run'           => $nextNum,
        'remaining'          => $remaining,
        'remaining_in_month' => $remaining,
        'next_code'          => $nextCode,
    ];
}

/**
 * Acquire system-wide advisory lock for Number Code generation / Import commit.
 * On SQLite (single-file/in-memory), transactions already serialize writes so returns true.
 */
function acquireNumberCodeLock(PDO $pdo, int $timeoutSec = 5): bool
{
    $driver = (string)$pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
    if ($driver !== 'mysql') {
        return true;
    }
    $sec    = max(0, $timeoutSec);
    $lockSt = $pdo->query("SELECT GET_LOCK('" . numberCodeLockName() . "', {$sec})");
    return $lockSt !== false && ((int)$lockSt->fetchColumn() === 1);
}

/**
 * Release system-wide advisory lock for Number Code generation / Import commit.
 */
function releaseNumberCodeLock(PDO $pdo): void
{
    $driver = (string)$pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
    if ($driver !== 'mysql') {
        return;
    }
    try {
        $pdo->query("DO RELEASE_LOCK('" . numberCodeLockName() . "')");
    } catch (Throwable $_) {
        // Ignore release errors on disconnect
    }
}

/**
 * Validate and normalize a raw Defects string against DEFECT_LABELS and OTHER / OTHER:<detail>.
 *
 * @return array{valid: bool, normalized: string, codes: int[], other: bool, other_text: string, invalid: string[]}
 */
function validateAndNormalizeDefects(?string $raw): array
{
    $raw = trim((string)$raw);
    if ($raw === '') {
        return ['valid' => true, 'normalized' => '', 'codes' => [], 'other' => false, 'other_text' => '', 'invalid' => []];
    }

    $codes     = [];
    $hasOther  = false;
    $otherText = '';
    $invalid   = [];

    // Extract trailing OTHER:<detail> first in case <detail> contains commas
    if (preg_match('/(?:^|,)\s*OTHER\s*:(.*)$/is', $raw, $m, PREG_OFFSET_CAPTURE)) {
        $hasOther  = true;
        $otherText = trim($m[1][0]);
        $raw       = substr($raw, 0, (int)$m[0][1]);
    }

    foreach (explode(',', $raw) as $part) {
        $part = trim($part);
        if ($part === '') continue;

        if (strcasecmp($part, 'OTHER') === 0) {
            $hasOther = true;
        } elseif (stripos($part, 'OTHER:') === 0) {
            $hasOther  = true;
            $otherText = trim(substr($part, 6));
        } elseif (ctype_digit($part)) {
            $code = (int)$part;
            if (isset(DEFECT_LABELS[$code])) {
                if (!in_array($code, $codes, true)) {
                    $codes[] = $code;
                }
            } else {
                $invalid[] = $part;
            }
        } else {
            $invalid[] = $part;
        }
    }

    $parts = array_map('strval', $codes);
    if ($hasOther) {
        $parts[] = $otherText !== '' ? ('OTHER:' . $otherText) : 'OTHER';
    }
    $normalized = implode(',', $parts);
    $valid      = empty($invalid) && ($normalized !== '');

    return [
        'valid'      => $valid,
        'normalized' => $normalized,
        'codes'      => $codes,
        'other'      => $hasOther,
        'other_text' => $otherText,
        'invalid'    => $invalid,
    ];
}

/**
 * Shared Shelf & Rack validator used by both saveBoardRecord() and Excel Import.
 * Checks in strict order:
 *   1. Valid format matching the sheet's shelf_prefix (parseShelf)
 *   2. Exists in current Rack capacity: shelf_no <= magazineCount($pdo, $sheet) * MAGAZINE_SIZE
 *   3. Not occupied in `boards` at (sheet, shelf_no) (excluding $excludeId)
 *
 * @return array{
 *   valid: bool,
 *   reason: string,
 *   shelf: string,
 *   shelf_no: ?int,
 *   prefix: string,
 *   mag_count: int,
 *   capacity: int,
 *   occupied_by: ?array<string, mixed>,
 *   mag_slot: string,
 *   error: string
 * }
 */
function validateBoardShelf(PDO $pdo, string $sheet, string $rawShelf, ?int $excludeId = 0): array
{
    $excludeId = (int)($excludeId ?? 0);
    $sp        = shelfPrefix($sheet);
    $shelfTrim = strtoupper(trim($rawShelf));
    $shelfNo   = parseShelf($sheet, $shelfTrim);

    if ($shelfNo === null) {
        return [
            'valid'       => false,
            'reason'      => 'invalid_format',
            'shelf'       => $shelfTrim,
            'shelf_no'    => null,
            'prefix'      => $sp,
            'mag_count'   => 0,
            'capacity'    => 0,
            'occupied_by' => null,
            'mag_slot'    => '',
            'error'       => "เลือกชั้นวาง (Shelf) ไม่ถูกต้อง เนื่องจากชีต $sheet ใช้รหัสชั้นวางขึ้นต้นด้วย {$sp} กรุณาเลือกชั้นวางจากรายการ ({$sp}1, {$sp}2, ...) / Invalid Shelf for sheet $sheet. Please select {$sp}1, {$sp}2, etc.",
        ];
    }

    $shelf    = $sp . $shelfNo; // normalize e.g. CD05 -> CD5
    $magCount = magazineCount($pdo, $sheet);
    $limit    = $magCount * MAGAZINE_SIZE;
    $magSlot  = magazineSlotText($sheet, $shelfNo);

    if ($shelfNo > $limit) {
        return [
            'valid'       => false,
            'reason'      => 'exceeds_capacity',
            'shelf'       => $shelf,
            'shelf_no'    => $shelfNo,
            'prefix'      => $sp,
            'mag_count'   => $magCount,
            'capacity'    => $limit,
            'occupied_by' => null,
            'mag_slot'    => $magSlot,
            'error'       => "เลือกชั้นวาง $shelf ไม่ได้ เนื่องจากเกินความจุชั้นวางปัจจุบันของชีต $sheet (สูงสุด {$sp}{$limit}) กรุณากดเพิ่ม Magazine ที่ Rack Map ก่อน / Shelf $shelf exceeds current capacity ({$sp}{$limit}) for $sheet. Add a Magazine first.",
        ];
    }

    $taken = $pdo->prepare('SELECT id, code, shelf, shelf_no, mag_slot, product FROM ' . tbl('boards') . ' WHERE sheet = ? AND shelf_no = ? AND id <> ? LIMIT 1');
    $taken->execute([$sheet, $shelfNo, $excludeId]);
    $occ = $taken->fetch(PDO::FETCH_ASSOC);

    if ($occ) {
        $occMagSlot = magazineSlotDisplay($occ);
        $occ['mag_slot_display'] = $occMagSlot;
        $occCode = (string)($occ['code'] ?? '');
        return [
            'valid'       => false,
            'reason'      => 'occupied',
            'shelf'       => $shelf,
            'shelf_no'    => $shelfNo,
            'prefix'      => $sp,
            'mag_count'   => $magCount,
            'capacity'    => $limit,
            'occupied_by' => $occ,
            'mag_slot'    => $magSlot,
            'error'       => "บันทึกข้อมูลลงชั้นวาง $shelf ไม่ได้ เนื่องจากมีบอร์ดวางอยู่ในชั้นนี้แล้วในชีต $sheet (รหัส $occCode · $occMagSlot) กรุณาเลือกชั้นวางอื่นที่ว่างอยู่ / Shelf $shelf is already occupied in $sheet by $occCode ($occMagSlot). Please select an empty shelf.",
        ];
    }

    return [
        'valid'       => true,
        'reason'      => '',
        'shelf'       => $shelf,
        'shelf_no'    => $shelfNo,
        'prefix'      => $sp,
        'mag_count'   => $magCount,
        'capacity'    => $limit,
        'occupied_by' => null,
        'mag_slot'    => $magSlot,
        'error'       => '',
    ];
}

/**
 * Shared validator for board record attributes (Product Model, Side, Board Type, Status, Other, Defects).
 * Used by both saveBoardRecord() (web form, $strictMode = false) and Excel Import ($strictMode = true).
 *
 * @return array{
 *   valid: bool,
 *   product: string,
 *   side: string,
 *   board_type: string,
 *   status: string,
 *   pcs: string,
 *   defects: string,
 *   no_class: bool,
 *   errors: string[],
 *   field_errors: array<string, string>
 * }
 */
function validateBoardInput(array $input, bool $strictMode = false): array
{
    $product    = strtoupper(trim((string)($input['product'] ?? '')));
    $side       = trim((string)($input['side'] ?? ''));
    $type       = trim((string)($input['board_type'] ?? ''));
    $rawStatus  = trim((string)($input['board_status'] ?? ($input['status'] ?? '')));
    $pcs        = trim((string)($input['pcs'] ?? ($input['pcs_status'] ?? '')));
    $rawDefects = trim((string)($input['defects'] ?? ''));

    // Normalize "G+D" -> "GD" (Excel dropdown shows G+D; DB stores GD)
    $statusUpper = strtoupper($rawStatus);
    if ($statusUpper === 'G+D' || $statusUpper === 'GD') {
        $status = 'GD';
    } elseif ($statusUpper === 'G') {
        $status = 'G';
    } elseif ($statusUpper === 'D') {
        $status = 'D';
    } else {
        $status = $rawStatus;
    }

    $noClass = in_array($pcs, OTHER_NO_CLASS, true);
    $defects = $rawDefects;

    if (!$strictMode && $noClass) {
        $status  = '';
        $defects = '';
    }

    $errors      = [];
    $fieldErrors = [];

    if ($product === '' || mb_strlen($product, 'UTF-8') > 40 || strlen($product) > 40) {
        $msg = 'บันทึกไม่ได้ เนื่องจากยังไม่ได้กรอก Product Model (สูงสุดไม่เกิน 40 ตัวอักษร) กรุณาระบุรหัสรุ่นบอร์ด / Product Model is required (max 40 characters).';
        $errors[] = $msg;
        $fieldErrors['product'] = $msg;
    }

    if ($side === '' || !in_array($side, BOARD_SIDES, true)) {
        $msg = 'บันทึกไม่ได้ เนื่องจากยังไม่ได้เลือกด้านของบอร์ด (Side) กรุณาเลือก F-Side หรือ B-Side / Please select a Board Side (F-Side or B-Side).';
        $errors[] = $msg;
        $fieldErrors['side'] = $msg;
    }

    if ($type === '' || !in_array($type, BOARD_TYPES, true)) {
        $msg = 'บันทึกไม่ได้ เนื่องจากยังไม่ได้เลือกประเภทบอร์ด (Board Type) กรุณาเลือกประเภทบอร์ดจากรายการ / Please select a valid Board Type.';
        $errors[] = $msg;
        $fieldErrors['board_type'] = $msg;
    }

    if ($pcs !== '' && !in_array($pcs, OTHER_OPTIONS, true)) {
        $msg = 'ตัวเลือก Other ไม่ถูกต้อง กรุณาเลือก Bare, Bad Mark หรือเว้นว่างไว้ / Invalid Other value.';
        $errors[] = $msg;
        $fieldErrors['pcs_status'] = $msg;
    }

    if ($noClass) {
        if ($strictMode && ($rawStatus !== '' || $rawDefects !== '')) {
            $msg = "ระบุ Status หรือ Defects ร่วมกับ PCS P/D (Other) = \"$pcs\" ไม่ได้ เนื่องจากบอร์ดประเภท Bare และ Bad Mark ต้องเว้นช่อง Status และ Defects ให้ว่าง กรุณาลบค่าในช่อง Status และ Defects / Status and Defects must be empty when PCS P/D (Other) is \"$pcs\". Please clear Status and Defects.";
            $errors[] = $msg;
            if ($rawStatus !== '') {
                $fieldErrors['status'] = $msg;
            }
            if ($rawDefects !== '') {
                $fieldErrors['defects'] = $msg;
            }
        }
        $status  = '';
        $defects = '';
    } else {
        if (!in_array($status, ['G', 'D', 'GD'], true)) {
            $msg = 'บันทึกไม่ได้ เนื่องจากยังไม่ได้เลือกสถานะบอร์ด (Board Classification) กรุณาเลือก Master [G], Master [D] หรือ [G+D] Mixed / Please select a Board Classification.';
            $errors[] = $msg;
            $fieldErrors['status'] = $msg;
        }
    }

    if ($strictMode && $status === 'G' && $defects !== '') {
        $msg = 'ระบุรหัส Defects สำหรับบอร์ดสถานะ G (Master Good) ไม่ได้ เนื่องจากบอร์ดงานดีต้องไม่มีข้อบกพร่อง กรุณาเว้นช่อง Defects ให้ว่าง หรือเปลี่ยน Status เป็น D / G+D / Defects must be empty when Status is G (Master Good). Clear Defects or change Status to D / G+D.';
        $errors[] = $msg;
        $fieldErrors['defects'] = $msg;
    } elseif (in_array($status, ['D', 'GD'], true)) {
        if ($defects === '') {
            $msg = 'บันทึกไม่ได้ เนื่องจากบอร์ดสถานะ Defect ต้องระบุอาการเสีย กรุณาเลือกข้อบกพร่องอย่างน้อย 1 รายการในแผง Select Defects / Please select at least 1 defect for Defect classification.';
            $errors[] = $msg;
            $fieldErrors['defects'] = $msg;
        } else {
            $defCheck = validateAndNormalizeDefects($defects);
            if (!$defCheck['valid']) {
                $allowedCodes = implode(', ', array_keys(DEFECT_LABELS));
                $badList      = !empty($defCheck['invalid']) ? implode(', ', $defCheck['invalid']) : $defects;
                $msg = "รหัส Defects \"$badList\" ไม่ถูกต้อง เนื่องจากพบรหัสที่ไม่อยู่ในระบบ กรุณาระบุเฉพาะรหัสตัวเลขที่กำหนด ($allowedCodes) หรือ OTHER:รายละเอียด / Invalid Defect code(s) \"$badList\". Allowed codes: $allowedCodes or OTHER:<detail>.";
                $errors[] = $msg;
                $fieldErrors['defects'] = $msg;
            } else {
                $defects = $defCheck['normalized'];
            }
        }
    }

    return [
        'valid'        => empty($errors),
        'product'      => $product,
        'side'         => $side,
        'board_type'   => $type,
        'status'       => $status,
        'pcs'          => $pcs,
        'pcs_status'   => $pcs,
        'defects'      => $defects,
        'no_class'     => $noClass,
        'normalized'   => [
            'product'    => $product,
            'side'       => $side,
            'board_type' => $type,
            'status'     => $status,
            'pcs_status' => $pcs,
            'defects'    => $defects,
        ],
        'errors'       => $errors,
        'field_errors' => $fieldErrors,
    ];
}

/**
 * Shared validation, system-wide Number Code generation, and concurrency-safe INSERT/UPDATE for boards.
 * Used by both `api/save.php` (AJAX) and `includes/actions.php` (non-AJAX POST fallback).
 *
 * Concurrency strategy:
 * 1. Acquires MySQL advisory lock `GET_LOCK('aoi_board_number_code', 5)` (SPI: 'spi_board_number_code', numberCodeLockName()) so concurrent saves across any sheet/zone
 *    serialize their `nextNumberCode()` read + INSERT without colliding on the shared monthly sequence.
 *    If the lock is not granted (timeout = 0, error = NULL) nothing is inserted: returns status 503 + CODE_LOCK_BUSY_ERROR.
 * 2. Keeps a 5-attempt retry loop on MySQL error 1062 (duplicate key on `uq_code` / `uq_sheet_code`) as a second
 *    line of defense, plus an explicit app-level duplicate check on edit (when code changes) in case `uq_code` migration was deferred.
 *
 * @return array{
 *   success: bool,
 *   status_code: int,
 *   errors: string[],
 *   message: string,
 *   id: int,
 *   code: string,
 *   shelf: string,
 *   sheet: string,
 *   zone: string,
 *   edit_row: array<string, mixed>
 * }
 */
function saveBoardRecord(PDO $pdo, array $input): array
{
    topology($pdo);   // the zone / sheet checks below read the zones + sheets tables of this database

    $id        = (int)($input['id'] ?? 0);
    $zone      = normalizeZone((string)($input['zone'] ?? DEFAULT_ZONE));
    $sheet     = trim((string)($input['sheet'] ?? ''));
    $code      = trim((string)($input['code'] ?? ''));
    $shelf     = strtoupper(trim((string)($input['shelf'] ?? '')));
    $validated = validateBoardInput($input, false);
    $product   = $validated['product'];
    $side      = $validated['side'];
    $type      = $validated['board_type'];
    $status    = $validated['status'];
    $pcs       = $validated['pcs'];
    $defects   = $validated['defects'];

    $formErrors = [];
    $old = ['id' => 0, 'zone' => $zone, 'sheet' => $sheet, 'code' => '', 'shelf' => '', 'shelf_no' => 0];

    if ($id > 0) {
        $cur = $pdo->prepare('SELECT id, zone, sheet, code, shelf, shelf_no FROM ' . tbl('boards') . ' WHERE id = ?');
        $cur->execute([$id]);
        $fetched = $cur->fetch();
        if (!$fetched) {
            return [
                'success'     => false,
                'status_code' => 404,
                'errors'      => ['ไม่พบรายการบอร์ดที่ต้องการแก้ไข เนื่องจากรายการอาจถูกลบไปแล้ว กรุณารีเฟรชตารางแล้วลองใหม่ / Record not found. It may have been deleted; please refresh the table.'],
                'message'     => '',
                'id'          => $id,
                'code'        => $code,
                'shelf'       => $shelf,
                'sheet'       => $sheet,
                'zone'        => $zone,
                'edit_row'    => [
                    'id' => $id, 'code' => $code, 'shelf' => $shelf, 'product' => $product, 'side' => $side,
                    'board_type' => $type, 'status' => $status, 'pcs_status' => $pcs, 'defects' => $defects,
                ],
            ];
        }
        $old   = $fetched;
        $sheet = (string)$old['sheet'];
        $zone  = normalizeZone((string)($old['zone'] ?: sheetZone($sheet)));

        $oldCode = (string)$old['code'];
        if ($code === '') {
            $code = $oldCode;
        }
        if ($code !== $oldCode && !isValidNumberCode($code)) {
            $formErrors[] = 'รูปแบบ Number Code ไม่ถูกต้อง เนื่องจากระบบกำหนดรูปแบบเป็น ' . codePrefix() . '-YY-MM-000 (เลขรัน 001-' . CODE_MAX_RUN . ') กรุณาแก้ไขให้ตรงรูปแบบ เช่น ' . codePrefix() . '-25-12-023 / Invalid Number Code format. Expected ' . codePrefix() . '-YY-MM-000 (001-' . CODE_MAX_RUN . ').';
        }
    } else {
        // New record: the zone needs an enabled sheet and that sheet must be selected (disabled ones take no new records)
        $blocked = insertBlockedReason($zone, $sheet);
        if ($blocked !== '') {
            $formErrors[] = $blocked;
        } else {
            $zone = sheetZone($sheet);
        }
    }

    // Validate Shelf when a valid sheet is known via shared validateBoardShelf()
    $shelfNo = null;
    if (sheetExists($sheet)) {
        $shelfCheck = validateBoardShelf($pdo, $sheet, $shelf, $id);
        $shelfNo    = $shelfCheck['shelf_no'];
        if ($shelfNo !== null) {
            $shelf = $shelfCheck['shelf'];
        }
        if (!$shelfCheck['valid']) {
            $formErrors[] = $shelfCheck['error'];
        }
    }

    // Append shared attribute validation errors
    foreach ($validated['errors'] as $err) {
        $formErrors[] = $err;
    }

    // System-wide duplicate check on edit (only when code was actually changed, allowing edits to legacy duplicates)
    if (!$formErrors && $id > 0 && $code !== (string)$old['code']) {
        $dup = $pdo->prepare('SELECT id, zone, sheet FROM ' . tbl('boards') . ' WHERE code = ? AND id <> ? LIMIT 1');
        $dup->execute([$code, $id]);
        if ($dupRow = $dup->fetch()) {
            $dupSheet = (string)$dupRow['sheet'];
            $dupZone  = (string)($dupRow['zone'] ?: sheetZone($dupSheet));
            $formErrors[] = "บันทึกการแก้ไขไม่ได้ เนื่องจาก Number Code \"$code\" ซ้ำกับรายการที่มีอยู่แล้วในระบบ (โซน $dupZone · ชีต $dupSheet) กรุณาระบุรหัสอื่นที่ไม่ซ้ำ / Number Code \"$code\" already exists in the system (Zone $dupZone · Sheet $dupSheet). Please enter a unique code.";
        }
    }

    // Pre-check monthly Number Code capacity for new records before attempting DB write
    if (!$formErrors && $id === 0) {
        try {
            $code = nextNumberCode($pdo);
        } catch (RuntimeException $e) {
            $formErrors[] = $e->getMessage();
        }
    }

    if ($formErrors) {
        return [
            'success'     => false,
            'status_code' => 422,
            'errors'      => $formErrors,
            'message'     => '',
            'id'          => $id,
            'code'        => $code,
            'shelf'       => $shelf,
            'sheet'       => $sheet,
            'zone'        => $zone,
            'edit_row'    => [
                'id' => $id, 'code' => $code, 'shelf' => $shelf, 'product' => $product, 'side' => $side,
                'board_type' => $type, 'status' => $status, 'pcs_status' => $pcs, 'defects' => $defects,
            ],
        ];
    }

    $driver  = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
    $hasLock = false;

    try {
        if ($id > 0) {
            $st = $pdo->prepare(
                'UPDATE ' . tbl('boards') . '
                 SET zone=?, code=?, shelf=?, shelf_no=?, mag_slot=?, product=?, side=?, board_type=?, status=?, pcs_status=?, defects=?
                 WHERE id=? AND sheet=?'
            );
            $st->execute([
                $zone,
                $code,
                $shelf,
                $shelfNo,
                magazineSlotText($sheet, (int)$shelfNo),
                $product,
                $side,
                $type,
                $status,
                $pcs,
                $defects,
                $id,
                $sheet,
            ]);
            $savedId = $id;
            $message = "อัปเดตข้อมูลบอร์ด $code (โซน $zone · ชีต $sheet, Shelf: $shelf) เรียบร้อยแล้ว / Record $code updated.";
        } else {
            // Serialize Number Code generation + INSERT across concurrent requests
            if ($driver === 'mysql') {
                $lockSt  = $pdo->query("SELECT GET_LOCK('" . numberCodeLockName() . "', 5)");
                $hasLock = ((int)$lockSt->fetchColumn() === 1);
                if (!$hasLock) {
                    // Another save holds the lock past the timeout (or GET_LOCK failed): never INSERT unlocked
                    throw new RuntimeException(CODE_LOCK_BUSY_ERROR, 503);
                }
            }

            $ins = $pdo->prepare(
                'INSERT INTO ' . tbl('boards') . ' (zone, sheet, code, shelf, shelf_no, mag_slot, product, side, board_type, status, pcs_status, defects, created_at)
                 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)'
            );
            $chkCode = $pdo->prepare('SELECT id FROM ' . tbl('boards') . ' WHERE code = ? LIMIT 1');

            for ($try = 1; ; $try++) {
                try {
                    $code = nextNumberCode($pdo);
                    $chkCode->execute([$code]);
                    if ($chkCode->fetch()) {
                        if ($try >= 5) {
                            throw new RuntimeException('ไม่สามารถออก Number Code ได้เนื่องจากมีการบันทึกพร้อมกันจำนวนมาก กรุณากดบันทึกอีกครั้ง / Could not allocate a unique Number Code due to concurrent saves. Please retry.');
                        }
                        continue;
                    }
                    $ins->execute([
                        $zone,
                        $sheet,
                        $code,
                        $shelf,
                        $shelfNo,
                        magazineSlotText($sheet, (int)$shelfNo),
                        $product,
                        $side,
                        $type,
                        $status,
                        $pcs,
                        $defects,
                        date('Y-m-d H:i:s'),
                    ]);
                    $savedId = (int)$pdo->lastInsertId();
                    break;
                } catch (PDOException $e) {
                    $msg = $e->getMessage();
                    $shelfClash = str_contains($msg, 'uq_sheet_shelf') || str_contains($msg, tbl('boards') . '.sheet, ' . tbl('boards') . '.shelf_no');
                    $isDupKey   = (($e->errorInfo[1] ?? 0) === 1062) || str_contains($msg, 'UNIQUE constraint failed');
                    if (!$isDupKey || $shelfClash || $try >= 5) {
                        throw $e;
                    }
                }
            }
            $message = "บันทึกข้อมูลลงโซน $zone · ชีต $sheet เรียบร้อยแล้ว (Number Code: $code, Shelf: $shelf) / Record saved to Zone $zone · Sheet $sheet.";
        }

        // AOI programs follow AOI boards only: an SPI save never writes aoi_programs
        if (dataLine() === 'aoi' && in_array($status, ['D', 'GD'], true) && in_array($side, PROGRAM_SIDES, true) && $product !== '') {
            try {
                syncProgramFromBoard($pdo, $product, $side, $shelf);
            } catch (Throwable $_) {
                // Non-fatal if aoi_programs table is absent in isolated unit tests
            }
        }

        return [
            'success'     => true,
            'status_code' => 200,
            'errors'      => [],
            'message'     => $message,
            'id'          => $savedId,
            'code'        => $code,
            'shelf'       => $shelf,
            'sheet'       => $sheet,
            'zone'        => $zone,
            'edit_row'    => [],
        ];
    } catch (RuntimeException $e) {
        return [
            'success'     => false,
            'status_code' => $e->getCode() === 503 ? 503 : 422, // 503 = Number Code lock busy, retry
            'errors'      => [$e->getMessage()],
            'message'     => '',
            'id'          => $id,
            'code'        => $code,
            'shelf'       => $shelf,
            'sheet'       => $sheet,
            'zone'        => $zone,
            'edit_row'    => [
                'id' => $id, 'code' => $code, 'shelf' => $shelf, 'product' => $product, 'side' => $side,
                'board_type' => $type, 'status' => $status, 'pcs_status' => $pcs, 'defects' => $defects,
            ],
        ];
    } catch (PDOException $e) {
        $msg = $e->getMessage();
        $shelfClash = str_contains($msg, 'uq_sheet_shelf') || str_contains($msg, tbl('boards') . '.sheet, ' . tbl('boards') . '.shelf_no');
        $codeClash  = str_contains($msg, 'uq_code') || str_contains($msg, 'uq_sheet_code') || str_contains($msg, 'boards.code');
        $isDupKey   = (($e->errorInfo[1] ?? 0) === 1062) || str_contains($msg, 'UNIQUE constraint failed');

        if ($isDupKey && $shelfClash) {
            $err = "บันทึกข้อมูลลงชั้นวาง $shelf ไม่ได้ เนื่องจากมีผู้ใช้งานอื่นเพิ่งบันทึกชั้นวางนี้ไป กรุณาเลือกชั้นวางอื่นที่ว่างอยู่ / Shelf $shelf was just taken by another user. Please select another empty shelf.";
            $statusCode = 422;
        } elseif ($isDupKey && $codeClash) {
            $err = "บันทึกไม่ได้ เนื่องจาก Number Code \"$code\" ซ้ำกับรายการที่มีอยู่แล้วในระบบ กรุณาลองบันทึกใหม่อีกครั้ง / Number Code \"$code\" already exists in the system. Please retry.";
            $statusCode = 422;
        } else {
            $err = 'เกิดข้อผิดพลาดของฐานข้อมูล ไม่สามารถบันทึกได้ กรุณาลองใหม่อีกครั้ง (' . $e->getMessage() . ') / Database error occurred while saving.';
            $statusCode = 500;
        }

        return [
            'success'     => false,
            'status_code' => $statusCode,
            'errors'      => [$err],
            'message'     => '',
            'id'          => $id,
            'code'        => $code,
            'shelf'       => $shelf,
            'sheet'       => $sheet,
            'zone'        => $zone,
            'edit_row'    => [
                'id' => $id, 'code' => $code, 'shelf' => $shelf, 'product' => $product, 'side' => $side,
                'board_type' => $type, 'status' => $status, 'pcs_status' => $pcs, 'defects' => $defects,
            ],
        ];
    } finally {
        if ($hasLock) {
            try {
                $pdo->query("DO RELEASE_LOCK('" . numberCodeLockName() . "')");
            } catch (Throwable $_) {
                // ignore release errors on disconnect
            }
        }
    }
}

/**
 * Flag file that throttles the duplicate check of a unique index runMigrations() could not add yet:
 * one per database + index, e.g. /tmp/aoi-Master_AoI-uq_code.flag; its mtime is the time of the last check.
 */
function migrationFlagFile(PDO $pdo, string $index): string
{
    $dbName = (string)$pdo->query('SELECT DATABASE()')->fetchColumn();
    return sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'aoi-' . preg_replace('/[^A-Za-z0-9_]/', '_', $dbName) . "-$index.flag";
}

/**
 * runMigrations() runs on every db() call, so while duplicates keep a unique index out, its GROUP BY check
 * and error_log() would repeat on every request. Returns false while $flag is younger than
 * MIGRATION_RECHECK_SECONDS; otherwise refreshes $flag first (parallel requests then skip) and returns true.
 * A missing, expired or future-dated flag never blocks the check; an unwritable temp dir just means
 * checking on every call, as before.
 */
function migrationCheckDue(string $flag): bool
{
    clearstatcache(true, $flag);
    $mtime = @filemtime($flag);
    if ($mtime !== false) {
        $age = time() - $mtime;
        if ($age >= 0 && $age < MIGRATION_RECHECK_SECONDS) {
            return false;
        }
    }
    $isNew = !is_file($flag);
    if (@touch($flag) && $isNew) {
        @chmod($flag, 0666); // web server and CLI may run as different users: let either refresh it
    }
    return true;
}

/**
 * Tables of one data line (see LINE_TABLES): boards, sheet_magazines, zones, sheets, topology_audit for 'aoi',
 * the same tables named spi_<table> for 'spi'. Same columns and indexes on every line. Index names of SQLite and
 * MySQL constraint names are unique per database, so the SPI ones start with 'spi_' (on MySQL only the foreign key).
 */
function migrateLineTables(PDO $pdo, string $line): void
{
    $driver  = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
    $tBoards = lineTable($line, 'boards');
    $tMags   = lineTable($line, 'sheet_magazines');
    $tZones  = lineTable($line, 'zones');
    $tSheets = lineTable($line, 'sheets');
    $tAudit  = lineTable($line, 'topology_audit');
    $ix      = $line === 'aoi' ? '' : "{$line}_";

    if ($driver === 'sqlite') {
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS ' . $tBoards . ' (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                zone        VARCHAR(30)  NOT NULL DEFAULT "General",
                sheet      VARCHAR(30)  NOT NULL,
                code       VARCHAR(40)  NOT NULL,
                shelf      VARCHAR(10)  NOT NULL,
                shelf_no   INTEGER      NOT NULL,
                product    VARCHAR(40)  NOT NULL,
                board_type VARCHAR(30)  NOT NULL DEFAULT "Standard PCB",
                status     VARCHAR(2)   NOT NULL,
                pcs_status VARCHAR(100) NOT NULL DEFAULT "",
                side       VARCHAR(10)  NOT NULL DEFAULT "Top",
                defects    TEXT         NULL,
                mag_slot   VARCHAR(60)  NULL,
                created_at DATETIME     NOT NULL
            )
        ');
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS ' . $tMags . ' (
                sheet     VARCHAR(30) NOT NULL PRIMARY KEY,
                magazines INTEGER     NOT NULL DEFAULT 1
            )
        ');
    } else {
        // Ensure tables exist (MySQL)
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS ' . $tBoards . ' (
                id         INT AUTO_INCREMENT PRIMARY KEY,
                zone       VARCHAR(30)  NOT NULL DEFAULT "General",
                sheet      VARCHAR(30)  NOT NULL,
                code       VARCHAR(40)  NOT NULL,
                shelf      VARCHAR(10)  NOT NULL,
                shelf_no   INT          NOT NULL,
                product    VARCHAR(40)  NOT NULL,
                board_type VARCHAR(30)  NOT NULL DEFAULT "Standard PCB",
                status     VARCHAR(2)   NOT NULL,
                pcs_status VARCHAR(100) NOT NULL DEFAULT "",
                created_at DATETIME     NOT NULL,
                UNIQUE KEY uq_code (code),
                UNIQUE KEY uq_sheet_shelf (sheet, shelf_no),
                KEY idx_zone_sheet (zone, sheet)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ');

        $pdo->exec('
            CREATE TABLE IF NOT EXISTS ' . $tMags . ' (
                sheet     VARCHAR(30) NOT NULL PRIMARY KEY,
                magazines INT         NOT NULL DEFAULT 1
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ');
    }

    // Migration 1: add 'zone' column (existing rows default to 'General', idempotent)
    if ($driver === 'sqlite') {
        $cols = $pdo->query("PRAGMA table_info({$tBoards})")->fetchAll(PDO::FETCH_COLUMN, 1);
        $hasZone = in_array('zone', $cols, true);
        if (!$hasZone) {
            $pdo->exec("ALTER TABLE {$tBoards} ADD COLUMN zone VARCHAR(30) NOT NULL DEFAULT 'General'");
        }
        $pdo->exec("UPDATE {$tBoards} SET zone = 'General' WHERE zone = '' OR zone IS NULL");
        $pdo->exec("CREATE INDEX IF NOT EXISTS {$ix}idx_zone_sheet ON {$tBoards} (zone, sheet)");
    } else {
        $res = $pdo->query("SELECT COUNT(*) FROM information_schema.COLUMNS
                            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{$tBoards}' AND COLUMN_NAME = 'zone'");
        $hasZone = (int)$res->fetchColumn() > 0;
        if (!$hasZone) {
            $pdo->exec("ALTER TABLE {$tBoards} ADD COLUMN zone VARCHAR(30) NOT NULL DEFAULT 'General' AFTER id");
        }
        $pdo->exec("UPDATE {$tBoards} SET zone = 'General' WHERE zone = '' OR zone IS NULL");

        $zoneIdx = (int)$pdo->query(
            "SELECT COUNT(*) FROM information_schema.STATISTICS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{$tBoards}' AND INDEX_NAME = 'idx_zone_sheet'"
        )->fetchColumn();
        if ($zoneIdx === 0) {
            $pdo->exec('ALTER TABLE ' . $tBoards . ' ADD INDEX idx_zone_sheet (zone, sheet)');
        }
    }

    // Migration 2: System-wide unique Number Code -> unique on `code` alone (`uq_code`).
    // Only added when existing data has no duplicate `code` across sheets; never renumbers existing records.
    if ($driver === 'sqlite') {
        $dupCodes = (int)$pdo->query(
            'SELECT COUNT(*) FROM (SELECT 1 FROM ' . $tBoards . ' GROUP BY code HAVING COUNT(*) > 1) d'
        )->fetchColumn();
        if ($dupCodes === 0) {
            $pdo->exec('DROP INDEX IF EXISTS ' . $ix . 'uq_sheet_code');
            $pdo->exec('CREATE UNIQUE INDEX IF NOT EXISTS ' . $ix . 'uq_code ON ' . $tBoards . ' (code)');
        } else {
            error_log("AOI: $dupCodes Number Code(s) are duplicated across sheets; uq_code not added until duplicates are resolved.");
        }
        $dupShelves = (int)$pdo->query(
            'SELECT COUNT(*) FROM (SELECT 1 FROM ' . $tBoards . ' GROUP BY sheet, shelf_no HAVING COUNT(*) > 1) d'
        )->fetchColumn();
        if ($dupShelves === 0) {
            $pdo->exec('CREATE UNIQUE INDEX IF NOT EXISTS ' . $ix . 'uq_sheet_shelf ON ' . $tBoards . ' (sheet, shelf_no)');
        }
    } else {
        $codeIdx = (int)$pdo->query(
            "SELECT COUNT(*) FROM information_schema.STATISTICS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{$tBoards}' AND INDEX_NAME = 'uq_code'"
        )->fetchColumn();
        if ($codeIdx === 0) {
            // Check (and log) at most once per MIGRATION_RECHECK_SECONDS while duplicates remain, see migrationCheckDue()
            $codeFlag = migrationFlagFile($pdo, $ix . 'uq_code');
            if (migrationCheckDue($codeFlag)) {
                $dupCodes = (int)$pdo->query(
                    'SELECT COUNT(*) FROM (SELECT 1 FROM ' . $tBoards . ' GROUP BY code HAVING COUNT(*) > 1) d'
                )->fetchColumn();
                if ($dupCodes === 0) {
                    $oldSheetCodeIdx = (int)$pdo->query(
                        "SELECT COUNT(*) FROM information_schema.STATISTICS
                         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{$tBoards}' AND INDEX_NAME = 'uq_sheet_code'"
                    )->fetchColumn();
                    if ($oldSheetCodeIdx > 0) {
                        $pdo->exec('ALTER TABLE ' . $tBoards . ' DROP INDEX uq_sheet_code, ADD UNIQUE KEY uq_code (code)');
                    } else {
                        $pdo->exec('ALTER TABLE ' . $tBoards . ' ADD UNIQUE KEY uq_code (code)');
                    }
                    @unlink($codeFlag); // the index exists now, so the flag is never read again
                } else {
                    error_log("AOI: $dupCodes Number Code(s) are duplicated across sheets, so uq_code was not added. Review them with: php scripts/check-duplicate-codes.php (rechecked at most every " . intdiv(MIGRATION_RECHECK_SECONDS, 60) . ' min).');
                }
            }
        }

        // Migration 3: one shelf holds one record per sheet -> unique on (sheet, shelf_no).
        $shelfIdx = (int)$pdo->query(
            "SELECT COUNT(*) FROM information_schema.STATISTICS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{$tBoards}' AND INDEX_NAME = 'uq_sheet_shelf'"
        )->fetchColumn();
        if ($shelfIdx === 0) {
            // Same throttle as uq_code above
            $shelfFlag = migrationFlagFile($pdo, $ix . 'uq_sheet_shelf');
            if (migrationCheckDue($shelfFlag)) {
                $dupShelves = (int)$pdo->query(
                    'SELECT COUNT(*) FROM (SELECT 1 FROM ' . $tBoards . ' GROUP BY sheet, shelf_no HAVING COUNT(*) > 1) d'
                )->fetchColumn();
                if ($dupShelves === 0) {
                    $pdo->exec('ALTER TABLE ' . $tBoards . ' ADD UNIQUE KEY uq_sheet_shelf (sheet, shelf_no)');
                    @unlink($shelfFlag);
                } else {
                    error_log("AOI: $dupShelves shelf(s) hold more than one record, so uq_sheet_shelf was not added. Find them with: SELECT sheet, shelf_no, COUNT(*) FROM {$tBoards} GROUP BY sheet, shelf_no HAVING COUNT(*) > 1; (rechecked at most every " . intdiv(MIGRATION_RECHECK_SECONDS, 60) . ' min).');
                }
            }
        }
    }

    // Migration 4: add 'side' column (MySQL/SQLite compatible check)
    if ($driver === 'sqlite') {
        $cols = $pdo->query("PRAGMA table_info({$tBoards})")->fetchAll(PDO::FETCH_COLUMN, 1);
        $hasSide = in_array('side', $cols, true);
    } else {
        $res = $pdo->query("SELECT COUNT(*) FROM information_schema.COLUMNS
                            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{$tBoards}' AND COLUMN_NAME = 'side'");
        $hasSide = (int)$res->fetchColumn() > 0;
    }
    if (!$hasSide) {
        $pdo->exec("ALTER TABLE {$tBoards} ADD COLUMN side VARCHAR(10) NOT NULL DEFAULT 'Top'");
    }

    // Migration 5: add 'defects' column (MySQL/SQLite compatible check)
    if ($driver === 'sqlite') {
        $cols = $pdo->query("PRAGMA table_info({$tBoards})")->fetchAll(PDO::FETCH_COLUMN, 1);
        $hasDefects = in_array('defects', $cols, true);
    } else {
        $res = $pdo->query("SELECT COUNT(*) FROM information_schema.COLUMNS
                            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{$tBoards}' AND COLUMN_NAME = 'defects'");
        $hasDefects = (int)$res->fetchColumn() > 0;
    }
    if (!$hasDefects) {
        $pdo->exec("ALTER TABLE {$tBoards} ADD COLUMN defects TEXT NULL");
    }

    // Migration 6: add 'mag_slot' column
    if ($driver === 'sqlite') {
        $cols = $pdo->query("PRAGMA table_info({$tBoards})")->fetchAll(PDO::FETCH_COLUMN, 1);
        $hasMagSlot = in_array('mag_slot', $cols, true);
    } else {
        $res = $pdo->query("SELECT COUNT(*) FROM information_schema.COLUMNS
                            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{$tBoards}' AND COLUMN_NAME = 'mag_slot'");
        $hasMagSlot = (int)$res->fetchColumn() > 0;
    }
    if (!$hasMagSlot) {
        $pdo->exec("ALTER TABLE {$tBoards} ADD COLUMN mag_slot VARCHAR(60) NULL");
    }

    // Migration 7: Zone & Sheet tables (the source of truth, managed in api/topology.php) + their audit log.
    // Keys are case-insensitive (MySQL utf8mb4_unicode_ci / SQLite NOCASE) and never change after creation.
    if ($driver === 'sqlite') {
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS ' . $tZones . ' (
                zone_key    VARCHAR(30) NOT NULL PRIMARY KEY COLLATE NOCASE,
                label       VARCHAR(60) NOT NULL,
                short_label VARCHAR(30) NOT NULL DEFAULT "",
                sort_order  INTEGER     NOT NULL DEFAULT 0,
                is_active   INTEGER     NOT NULL DEFAULT 1,
                created_at  DATETIME    NOT NULL
            )
        ');
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS ' . $tSheets . ' (
                sheet_key    VARCHAR(30) NOT NULL PRIMARY KEY COLLATE NOCASE,
                zone_key     VARCHAR(30) NOT NULL COLLATE NOCASE REFERENCES ' . $tZones . ' (zone_key),
                label        VARCHAR(60) NOT NULL,
                shelf_prefix VARCHAR(3)  NOT NULL COLLATE NOCASE,
                dot_color    VARCHAR(30) NOT NULL,
                sort_order   INTEGER     NOT NULL DEFAULT 0,
                is_active    INTEGER     NOT NULL DEFAULT 1,
                created_at   DATETIME    NOT NULL
            )
        ');
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS ' . $tAudit . ' (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                action      VARCHAR(20) NOT NULL,
                entity_type VARCHAR(10) NOT NULL,
                entity_key  VARCHAR(30) NOT NULL,
                before_json TEXT        NULL,
                after_json  TEXT        NULL,
                ip          VARCHAR(45) NOT NULL DEFAULT "",
                created_at  DATETIME    NOT NULL
            )
        ');
    } else {
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS ' . $tZones . ' (
                zone_key    VARCHAR(30) NOT NULL PRIMARY KEY,
                label       VARCHAR(60) NOT NULL,
                short_label VARCHAR(30) NOT NULL DEFAULT "",
                sort_order  INT         NOT NULL DEFAULT 0,
                is_active   TINYINT(1)  NOT NULL DEFAULT 1,
                created_at  DATETIME    NOT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ');
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS ' . $tSheets . ' (
                sheet_key    VARCHAR(30) NOT NULL PRIMARY KEY,
                zone_key     VARCHAR(30) NOT NULL,
                label        VARCHAR(60) NOT NULL,
                shelf_prefix VARCHAR(3)  NOT NULL,
                dot_color    VARCHAR(30) NOT NULL,
                sort_order   INT         NOT NULL DEFAULT 0,
                is_active    TINYINT(1)  NOT NULL DEFAULT 1,
                created_at   DATETIME    NOT NULL,
                KEY idx_shelf_prefix (shelf_prefix),
                KEY idx_zone_order (zone_key, sort_order),
                CONSTRAINT fk_' . $ix . 'sheets_zone FOREIGN KEY (zone_key) REFERENCES ' . $tZones . ' (zone_key)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ');

        // Drop uq_shelf_prefix if it exists so multiple sheets (e.g. CD200_Gen, CD250_Gen, CD300) can share the same shelf prefix
        $hasUqPrefix = (int)$pdo->query(
            "SELECT COUNT(*) FROM information_schema.STATISTICS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{$tSheets}' AND INDEX_NAME = 'uq_shelf_prefix'"
        )->fetchColumn() > 0;
        if ($hasUqPrefix) {
            $pdo->exec('ALTER TABLE ' . $tSheets . ' DROP INDEX uq_shelf_prefix');
        }
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS ' . $tAudit . ' (
                id          INT AUTO_INCREMENT PRIMARY KEY,
                action      VARCHAR(20) NOT NULL,
                entity_type VARCHAR(10) NOT NULL,
                entity_key  VARCHAR(30) NOT NULL,
                before_json TEXT        NULL,
                after_json  TEXT        NULL,
                ip          VARCHAR(45) NOT NULL DEFAULT "",
                created_at  DATETIME    NOT NULL,
                KEY idx_entity (entity_type, entity_key, created_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ');
    }
}

/**
 * Run idempotent schema migrations on an active PDO handle (MySQL / SQLite).
 * Separated into a callable function so automated tests and CLI tools can invoke it directly.
 * Every data line gets its own board tables (migrateLineTables) and its own seeded topology.
 */
function runMigrations(PDO $pdo, bool $useStamp = false): void
{
    // db() passes $useStamp = true: once the schema was built by this very version of this file, the CREATE /
    // ALTER / information_schema work below is skipped (it used to run on EVERY request, hundreds of queries).
    // Direct callers (tests, CLI tools) keep the full, idempotent run.
    if (!($useStamp && schemaStampMatches($pdo))) {
        migrateSchema($pdo);
        if ($useStamp) {
            stampSchema($pdo);
        }
    }
    foreach (DATA_LINES as $line) {
        seedTopology($pdo, $line);
    }
    topology($pdo, true);   // (re)load; also makes $pdo the database of helpers that take no handle
    syncProgramsFromMasterBoards($pdo);
}

/** Identifies the schema this file builds: a new deploy of config/database.php re-runs migrateSchema() once. */
function schemaVersion(): string
{
    return md5(filesize(__FILE__) . ':' . filemtime(__FILE__));
}

function schemaStampMatches(PDO $pdo): bool
{
    try {
        return (string)$pdo->query("SELECT v FROM aoi_schema_stamp WHERE k = 'schema'")->fetchColumn() === schemaVersion();
    } catch (PDOException $e) {
        return false;   // no stamp table yet
    }
}

function stampSchema(PDO $pdo): void
{
    // A unique index still waiting for duplicates to be fixed leaves a flag file (migrationFlagFile): keep
    // migrating on every request until it is gone, as before.
    $dbName = (string)$pdo->query('SELECT DATABASE()')->fetchColumn();
    if (glob(sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'aoi-' . preg_replace('/[^A-Za-z0-9_]/', '_', $dbName) . '-*.flag')) {
        return;
    }
    $isSqlite = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite';
    $pdo->exec('CREATE TABLE IF NOT EXISTS aoi_schema_stamp (k VARCHAR(20) NOT NULL PRIMARY KEY, v VARCHAR(40) NOT NULL)'
        . ($isSqlite ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'));
    $st = $pdo->prepare(($isSqlite ? 'INSERT OR REPLACE' : 'REPLACE') . " INTO aoi_schema_stamp (k, v) VALUES ('schema', :v)");
    $st->execute([':v' => schemaVersion()]);
}

function migrateSchema(PDO $pdo): void
{
    $driver = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);

    foreach (DATA_LINES as $line) {
        migrateLineTables($pdo, $line);
    }

    // AOI Program Tracker tables (shared by every data line)
    if ($driver === 'sqlite') {
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS aoi_programs (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                product_model VARCHAR(50)  NOT NULL,
                side          VARCHAR(10)  NOT NULL DEFAULT "F-Side",
                family_key    VARCHAR(20)  NOT NULL DEFAULT "",
                machine_type  VARCHAR(30)  NOT NULL DEFAULT "OMRON (2D)",
                stage_1       TINYINT      NOT NULL DEFAULT 0,
                stage_1_by    VARCHAR(50)  NULL,
                stage_1_at    DATETIME     NULL,
                stage_2       TINYINT      NOT NULL DEFAULT 0,
                stage_2_by    VARCHAR(50)  NULL,
                stage_2_at    DATETIME     NULL,
                stage_3       TINYINT      NOT NULL DEFAULT 0,
                stage_3_by    VARCHAR(50)  NULL,
                stage_3_at    DATETIME     NULL,
                stage_4       TINYINT      NOT NULL DEFAULT 0,
                stage_4_by    VARCHAR(50)  NULL,
                stage_4_at    DATETIME     NULL,
                owner         VARCHAR(50)  NULL,
                shelf         VARCHAR(50)  NULL,
                program_ok    VARCHAR(50)  NULL,
                wait_reason   VARCHAR(100) NULL,
                note          TEXT         NULL,
                version       INTEGER      NOT NULL DEFAULT 1,
                created_at    DATETIME     NOT NULL,
                updated_at    DATETIME     NOT NULL
            )
        ');
        $pdo->exec('CREATE UNIQUE INDEX IF NOT EXISTS uq_prog_prod_side ON aoi_programs (product_model, side)');
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_prog_owner ON aoi_programs (owner)');
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_prog_machine ON aoi_programs (machine_type)');
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_prog_updated ON aoi_programs (updated_at)');
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS aoi_program_audit (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                program_id  INTEGER      NOT NULL,
                action      VARCHAR(30)  NOT NULL,
                field_name  VARCHAR(50)  NULL,
                old_value   TEXT         NULL,
                new_value   TEXT         NULL,
                operator    VARCHAR(50)  NOT NULL,
                ip_address  VARCHAR(45)  NOT NULL DEFAULT "",
                created_at  DATETIME     NOT NULL
            )
        ');
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_prog_audit_created ON aoi_program_audit (program_id, created_at)');
        // Operator dropdown options. Seeded from existing owners ONLY when the table is first created,
        // otherwise a deleted operator would come back on the next request.
        $opsExisted = (bool)$pdo->query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'aoi_operators'")->fetchColumn();
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS aoi_operators (
                name       VARCHAR(50) NOT NULL PRIMARY KEY,
                created_at DATETIME    NOT NULL
            )
        ');
        if (!$opsExisted) {
            $pdo->exec('
                INSERT OR IGNORE INTO aoi_operators (name, created_at)
                SELECT DISTINCT owner, datetime("now") FROM aoi_programs WHERE owner IS NOT NULL AND owner != ""
            ');
        }
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS aoi_pm_logs (
                id           INTEGER PRIMARY KEY AUTOINCREMENT,
                board_id     INTEGER     NOT NULL,
                board_code   VARCHAR(40) NOT NULL,
                product      VARCHAR(40) NOT NULL,
                due_ym       CHAR(7)     NOT NULL,
                next_due_ym  CHAR(7)     NOT NULL,
                completed_by VARCHAR(50) NOT NULL,
                note         TEXT        NULL,
                ip_address   VARCHAR(45) NOT NULL DEFAULT "",
                completed_at DATETIME    NOT NULL
            )
        ');
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_pm_board_id ON aoi_pm_logs (board_id, id)');
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_pm_due_ym ON aoi_pm_logs (due_ym)');
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_pm_completed_at ON aoi_pm_logs (completed_at)');
    } else {
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS aoi_programs (
                id            INT AUTO_INCREMENT PRIMARY KEY,
                product_model VARCHAR(50)  NOT NULL,
                side          VARCHAR(10)  NOT NULL DEFAULT "F-Side",
                family_key    VARCHAR(20)  NOT NULL DEFAULT "",
                machine_type  VARCHAR(30)  NOT NULL DEFAULT "OMRON (2D)",
                stage_1       TINYINT      NOT NULL DEFAULT 0,
                stage_1_by    VARCHAR(50)  NULL,
                stage_1_at    DATETIME     NULL,
                stage_2       TINYINT      NOT NULL DEFAULT 0,
                stage_2_by    VARCHAR(50)  NULL,
                stage_2_at    DATETIME     NULL,
                stage_3       TINYINT      NOT NULL DEFAULT 0,
                stage_3_by    VARCHAR(50)  NULL,
                stage_3_at    DATETIME     NULL,
                stage_4       TINYINT      NOT NULL DEFAULT 0,
                stage_4_by    VARCHAR(50)  NULL,
                stage_4_at    DATETIME     NULL,
                owner         VARCHAR(50)  NULL,
                shelf         VARCHAR(50)  NULL,
                program_ok    VARCHAR(50)  NULL,
                wait_reason   VARCHAR(100) NULL,
                note          TEXT         NULL,
                version       INT          NOT NULL DEFAULT 1,
                created_at    DATETIME     NOT NULL,
                updated_at    DATETIME     NOT NULL,
                UNIQUE KEY uq_prog_prod_side (product_model, side),
                KEY idx_prog_owner (owner),
                KEY idx_prog_machine (machine_type),
                KEY idx_prog_updated (updated_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ');
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS aoi_program_audit (
                id          INT AUTO_INCREMENT PRIMARY KEY,
                program_id  INT          NOT NULL,
                action      VARCHAR(30)  NOT NULL,
                field_name  VARCHAR(50)  NULL,
                old_value   TEXT         NULL,
                new_value   TEXT         NULL,
                operator    VARCHAR(50)  NOT NULL,
                ip_address  VARCHAR(45)  NOT NULL DEFAULT "",
                created_at  DATETIME     NOT NULL,
                KEY idx_prog_audit_created (program_id, created_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ');
        // Operator dropdown options. Seeded from existing owners ONLY when the table is first created,
        // otherwise a deleted operator would come back on the next request.
        $opsExisted = (bool)$pdo->query("SHOW TABLES LIKE 'aoi_operators'")->fetchColumn();
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS aoi_operators (
                name       VARCHAR(50) NOT NULL PRIMARY KEY,
                created_at DATETIME    NOT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ');
        if (!$opsExisted) {
            $pdo->exec('
                INSERT IGNORE INTO aoi_operators (name, created_at)
                SELECT DISTINCT owner, NOW() FROM aoi_programs WHERE owner IS NOT NULL AND owner != ""
            ');
        }
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS aoi_pm_logs (
                id           INT AUTO_INCREMENT PRIMARY KEY,
                board_id     INT         NOT NULL,
                board_code   VARCHAR(40) NOT NULL,
                product      VARCHAR(40) NOT NULL,
                due_ym       CHAR(7)     NOT NULL,
                next_due_ym  CHAR(7)     NOT NULL,
                completed_by VARCHAR(50) NOT NULL,
                note         TEXT        NULL,
                ip_address   VARCHAR(45) NOT NULL DEFAULT "",
                completed_at DATETIME    NOT NULL,
                KEY idx_pm_board_id (board_id, id),
                KEY idx_pm_due_ym (due_ym),
                KEY idx_pm_completed_at (completed_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ');
    }
}

/**
 * Ensure a program tracking row exists in `aoi_programs` when a Defect (D / GD) board is saved on Master Board.
 * Strictly accepts F-Side or B-Side only; never guesses or converts other side values, and never overwrites
 * existing stage progress, machine_type, owner, or notes.
 */
function syncProgramFromBoard(PDO $pdo, string $product, string $side, string $shelf = ''): bool
{
    $product = strtoupper(trim($product));
    $side    = trim($side);
    $shelf   = strtoupper(trim($shelf));
    if ($product === '' || !in_array($side, PROGRAM_SIDES, true)) {
        return false;
    }

    $parts  = explode('-', $product);
    $family = count($parts) >= 2 ? ($parts[0] . '-' . $parts[1]) : substr($product, 0, 20);
    $family = substr($family, 0, 20);
    $now    = (new DateTimeImmutable('now', new DateTimeZone(CODE_TZ)))->format('Y-m-d H:i:s');

    $chk = $pdo->prepare('SELECT id, shelf FROM aoi_programs WHERE product_model = :model AND side = :side LIMIT 1');
    $chk->execute([':model' => $product, ':side' => $side]);
    $existing = $chk->fetch(PDO::FETCH_ASSOC);

    if ($existing) {
        if ($shelf !== '' && trim((string)($existing['shelf'] ?? '')) === '') {
            $upd = $pdo->prepare('UPDATE aoi_programs SET shelf = :shelf WHERE id = :id');
            $upd->execute([':shelf' => $shelf, ':id' => (int)$existing['id']]);
        }
        return false;
    }

    $driver   = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
    $insertKw = ($driver === 'sqlite') ? 'INSERT OR IGNORE' : 'INSERT IGNORE';

    $ins = $pdo->prepare("
        $insertKw INTO aoi_programs (
            product_model, side, family_key, machine_type,
            stage_1, stage_1_by, stage_1_at,
            stage_2, stage_2_by, stage_2_at,
            stage_3, stage_3_by, stage_3_at,
            stage_4, stage_4_by, stage_4_at,
            owner, shelf, program_ok, wait_reason, note,
            version, created_at, updated_at
        ) VALUES (
            :model, :side, :family, 'OMRON (2D)',
            0, NULL, NULL,
            0, NULL, NULL,
            0, NULL, NULL,
            0, NULL, NULL,
            NULL, :shelf, 'Queued', NULL, NULL,
            1, :now, :now
        )
    ");
    $ins->execute([
        ':model'  => $product,
        ':side'   => $side,
        ':family' => $family,
        ':shelf'  => $shelf !== '' ? $shelf : null,
        ':now'    => $now,
    ]);

    if ($ins->rowCount() > 0) {
        $newId = (int)$pdo->lastInsertId();
        if ($newId > 0) {
            $log = $pdo->prepare('
                INSERT INTO aoi_program_audit (program_id, action, field_name, old_value, new_value, operator, ip_address, created_at)
                VALUES (:pid, :act, NULL, NULL, :val, :op, :ip, :now)
            ');
            $log->execute([
                ':pid' => $newId,
                ':act' => 'sync_from_board',
                ':val' => "{$product} ({$side})",
                ':op'  => 'Master Board',
                ':ip'  => $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1',
                ':now' => $now,
            ]);
        }
        return true;
    }
    return false;
}

/**
 * Non-destructive migration: ensures every (product, side) in `boards` with status IN ('D', 'GD')
 * and valid side IN ('F-Side', 'B-Side') has a corresponding row in `aoi_programs`.
 * Never deletes or modifies existing `aoi_programs` rows, and never guesses invalid `boards.side` values.
 */
function syncProgramsFromMasterBoards(PDO $pdo): int
{
    // Anti-join: only (product, side) pairs that have no aoi_programs row yet come back, so the common case
    // (everything already synced) is ONE query instead of one SELECT per board group. This runs on every
    // request (runMigrations), so it must stay cheap. AOI boards only: SPI and Dummy boards never create programs.
    $st = $pdo->query("
        SELECT b.product AS product, b.side AS side, MIN(b.shelf) AS first_shelf
        FROM " . lineTable('aoi', 'boards') . " b
        LEFT JOIN aoi_programs p ON p.product_model = b.product AND p.side = b.side
        WHERE b.status IN ('D', 'GD')
          AND b.product != ''
          AND b.side IN ('F-Side', 'B-Side')
          AND p.id IS NULL
        GROUP BY b.product, b.side
    ");
    $added = 0;
    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $b) {
        if (syncProgramFromBoard($pdo, (string)$b['product'], (string)$b['side'], (string)($b['first_shelf'] ?? ''))) {
            $added++;
        }
    }
    return $added;
}

/**
 * First-run seed of `zones` / `sheets` from the deprecated ZONES / ZONE_META / SHEETS / SHELF_PREFIX constants.
 * Runs only while `zones` is empty. DEFAULT_ZONE can never be deleted, so `zones` stays non-empty afterwards and
 * later runs never re-seed or overwrite what administrators changed (not even once every sheet was deleted).
 * One transaction: a failed first request leaves nothing behind; a parallel one finds the rows already there.
 * Each data line is seeded on its own (SPI: spi_zones / spi_sheets, same defaults), then edited separately.
 */
function seedTopology(PDO $pdo, string $line): void
{
    $tZones  = lineTable($line, 'zones');
    $tSheets = lineTable($line, 'sheets');
    if ((int)$pdo->query("SELECT COUNT(*) FROM {$tZones}")->fetchColumn() > 0) {
        return;
    }
    $insert = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite' ? 'INSERT OR IGNORE' : 'INSERT IGNORE';
    $now    = date('Y-m-d H:i:s');

    $pdo->beginTransaction();
    try {
        $zoneSt  = $pdo->prepare("$insert INTO {$tZones} (zone_key, label, short_label, sort_order, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)");
        $sheetSt = $pdo->prepare("$insert INTO {$tSheets} (sheet_key, zone_key, label, shelf_prefix, dot_color, sort_order, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)");
        $zoneOrder = 0;
        foreach (ZONES as $zoneKey => $sheetKeys) {
            $zoneOrder += 10;
            $zoneSt->execute([$zoneKey, ZONE_META[$zoneKey]['label'] ?? $zoneKey, ZONE_META[$zoneKey]['short'] ?? $zoneKey, $zoneOrder, $now]);
            $sheetOrder = 0;
            foreach ($sheetKeys as $sheetKey) {
                $sheetOrder += 10;
                [$label, $dot] = SHEETS[$sheetKey];
                $sheetSt->execute([$sheetKey, $zoneKey, $label, SHELF_PREFIX[$sheetKey], $dot, $sheetOrder, $now]);
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        if ((int)$pdo->query("SELECT COUNT(*) FROM {$tZones}")->fetchColumn() === 0) {
            throw $e;
        }
    }
}

// ──────────────────────────────────────────────
// Database Connection (PDO)
// ──────────────────────────────────────────────

/**
 * Get PDO instance (singleton with retry logic)
 *
 * $migrate = false only connects and selects the database: no CREATE DATABASE and no runMigrations().
 * Used by read-only CLI tools (scripts/check-duplicate-codes.php); the first call in a process decides.
 */
function db(bool $migrate = true): PDO
{
    static $pdo = null;
    if ($pdo !== null) return $pdo;

    // XAMPP default configuration (localhost, user: root, password: '')
    // Database name stays the same: Master_AoI
    $host = getenv('DB_HOST') ?: 'localhost';
    $name = getenv('AOI_DB_NAME') ?: 'Master_AoI';
    if (!preg_match('/^[A-Za-z0-9_]{1,64}$/', $name)) {
        http_response_code(500);
        exit('Invalid database name');
    }
    $user = getenv('DB_USER') !== false && getenv('DB_USER') !== '' ? getenv('DB_USER') : 'root';
    $pass = getenv('DB_PASS') !== false ? getenv('DB_PASS') : '';
    $port = getenv('DB_PORT') ?: '3306';

    $dsn = "mysql:host=$host;port=$port;charset=utf8mb4";   // no dbname: created/selected below
    $opts = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => true, // allow named param reuse (:q)
    ];

    // MySQL container may not be ready immediately -> retry only on
    // "server unreachable" errors (~30s). Bad credentials / unknown DB fail fast.
    $retryable = [2002, 2003, 2006, 2013];
    $lastErr = null;
    for ($i = 0; $i < 15; $i++) {
        try {
            $pdo = new PDO($dsn, $user, $pass, $opts);
            break;
        } catch (PDOException $e) {
            $lastErr = $e;
            if (!in_array((int)$e->getCode(), $retryable, true)) break;
            sleep(2);
        }
    }

    if ($pdo === null) {
        http_response_code(500);
        exit('Database connection failed: ' . h($lastErr ? $lastErr->getMessage() : ''));
    }

    // Own database for this project (needs CREATE privilege, e.g. root in docker-compose)
    // USE first: CREATE DATABASE only when it is missing (one round trip per request instead of two)
    try {
        $pdo->exec("USE `$name`");
    } catch (PDOException $e) {
        if ($migrate) {
            try {
                $pdo->exec("CREATE DATABASE IF NOT EXISTS `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
            } catch (PDOException $e2) {
                // no privilege: USE below fails with a clear message
            }
        }
        try {
            $pdo->exec("USE `$name`");
        } catch (PDOException $e3) {
            http_response_code(500);
            exit('Database "' . h($name) . '" is not available: ' . h($e3->getMessage()));
        }
    }

    if ($migrate) {
        runMigrations($pdo, true);
    }

    return $pdo;
}
