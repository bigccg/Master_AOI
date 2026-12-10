# Design Spec: AOI Preventive Maintenance (PM) Reminder & Tracking Page

**Date:** 2026-12-10  
**Branch:** `Lab_Astro` (rebased onto `main` `50c4e5f`)  
**Status:** Approved

---

## 1. Intent & Why

เพิ่มหน้า **AOI PM (Preventive Maintenance)** ภายใต้กลุ่มเมนู **AOI Operations** (`routes_aoi`, คู่กับ `Master Board`, `Defect Matrix`, `AOI Programs`) เพื่อเป็นศูนย์กลางแจ้งเตือนและติดตามรอบการทำ PM ของบอร์ด AOI ทุกตัวในตาราง `boards` (เฉพาะสายข้อมูล `aoi`, ไม่รวม `spi_boards`/`dummy_boards`) ซึ่งต้องทำ PM ทุกๆ **3 เดือน** แบบ **เดือนต่อเดือน** วนต่อเนื่องข้ามปี (`1 → 4 → 7 → 10 → 1`, `12 → 3 → 6 → 9 → 12`)

หน้านี้แสดงชื่อ Product, รหัสบอร์ด (`code`), ช่อง **Next due (`MM/YY`)**, ระบบแจ้งเตือนล่วงหน้า **7 วัน** ก่อนขึ้นเดือนครบกำหนด, ปุ่ม **Export เอกสารสำหรับนำไปเซ็น** ที่เปิดให้กดได้เมื่อเข้าช่วงล่วงหน้า 7 วัน / ถึงรอบเดือนนี้ / เลยกำหนด (ตัวไฟล์เอกสารจริงจะพัฒนาต่อในขั้นถัดไป ตอนนี้เชื่อม API stub + Preview modal พร้อมต่อเทมเพลตได้ทันที) และระบบบันทึกยืนยันทำ PM เสร็จเพื่อเลื่อนรอบอัตโนมัติพร้อมเก็บประวัติย้อนหลัง

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- เพิ่มหน้าใหม่ `pm.html` ผ่าน `frontend/src/routes/pages.ts` (`PAGE_META` → `[page].astro`) และ `frontend/src/routes/config.tsx` (`routes_aoi`) พร้อม `pm.php` shim และ Badge แจ้งเตือนจำนวนรายการที่ถึง/ใกล้ถึงรอบบนเมนู Sidebar (`AOI PM`)
- ติดตาม **บอร์ด AOI ทุกตัว** ในตาราง `boards` ทุกชีตและทุกสถานะ (`G`, `D`, `GD`, `Bare`, `Bad Mark`) ในโซนที่เปิดใช้งานทั้งหมด (`allZonesWithSheets('aoi')`) โดยอัตโนมัติทันทีที่มีการเพิ่มบอร์ดใหม่ใน `Master Board`
- คำนวณรอบ PM ทุกๆ 3 เดือนแบบ **เดือนต่อเดือน** ยึดเดือน/ปีจาก `boards.created_at` (ไม่นับวันที่) และรักษาวงรอบ 3 เดือนประจำตัวบอร์ดวนต่อเนื่องข้ามปี
- แจ้งเตือน 4 ระดับชัดเจน (`overdue`, `due_this_month`, `due_soon` ≤ 7 วันก่อนขึ้นเดือน `Next due`, `normal`) พร้อม KPI Cards, Search/Filters (`q`, `zone`, `status`, `due_month`), และการเรียงลำดับตามความเร่งด่วน
- ปุ่ม **Export เอกสารสำหรับเซ็น** เปิดใช้งานเมื่อสถานะเป็น `due_soon`, `due_this_month`, หรือ `overdue` (ปิดไว้พร้อม tooltip แจ้งวันที่เปิดเมื่อเป็น `normal`) เชื่อม `GET /api/pm_export.php` + Modal แสดงโครงข้อมูลพร้อมแจ้งว่าเทมเพลตเอกสารจริงจะต่อในขั้นถัดไป
- บันทึกยืนยันทำ PM เสร็จ (`POST /api/pm_complete.php`) โดยผู้ปฏิบัติงานทั่วไป (แชร์รายชื่อ `aoi_operators`, ไม่ต้องล็อกอิน Admin) พร้อมดูประวัติรายบอร์ด (`GET /api/pm_history.php`) และให้ Admin ย้อนกลับรายการล่าสุด (Strict LIFO Undo via `POST /api/pm_delete.php`)

### Non-Goals
- ยังไม่สร้างไฟล์เอกสารเซ็นชื่อฉบับจริง (`.xlsx` / `.pdf`) ในเฟสนี้
- ไม่แก้ไขโครงสร้างคอลัมน์ของตาราง `boards` เดิม
- ไม่แก้ไข checksum schema v1 ของ `includes/backup-manager.php` ในเฟสนี้
- ไม่ทำระบบแจ้งเตือนภายนอก (Email / LINE Notify)

### Anti-Goals
- ห้ามใช้ `strtotime('+3 months')` จากวันที่เต็ม (ป้องกันบั๊กปลายเดือน เช่น 31 ม.ค. ไหลข้ามเดือน) — ต้องคำนวณด้วยคณิตศาสตร์เดือนล้วน `(year * 12 + (month - 1)) + delta`
- ห้ามใช้ PHP 8-only syntax ในไฟล์ PHP (ต้องเข้ากันได้กับ PHP 7.x+ บน XAMPP และรองรับทั้ง MySQL + SQLite)
- ห้าม hardcode base path หรือใช้ CDN ภายนอก
- ห้ามใช้ soft badge สีจางอ่านยาก (คงความอ่านง่ายด้วย solid DaisyUI badges และ zebra rows + accent bar ตามแนวทาง `ProgramsTable.tsx`)

---

## 3. Constraints

1. **Runtime**: XAMPP (Apache + PHP 7.x+ + MySQL `Master_AoI`) และ SQLite `:memory:` สำหรับชุดทดสอบ PHP (`tests/pm-test.php`).
2. **Astro Static Output**: `PAGE_META` ใน `frontend/src/routes/pages.ts` → `npm --prefix frontend run deploy` สร้าง `pm.html` และ `_astro/*` ที่ root พร้อมผ่าน `check-dist.mjs`.
3. **Data Line Isolation**: PM อยู่เฉพาะสายข้อมูล `aoi` (`lineTable('aoi', 'boards')`, `allZonesWithSheets('aoi')`).
4. **Timezone**: `CODE_TZ` (`Asia/Bangkok`) เสมอ.
5. **Security**: ทุก POST endpoint ตรวจ CSRF (`hash_equals(csrf(), ...)`), และ `api/pm_delete.php` ผ่าน `requireAdminJson()` (และลงทะเบียนใน `ADMIN_ENDPOINTS` ของ `frontend/src/aoi/api/client.ts`).

---

## 4. Approaches Considered & Decision

- **Approach A (Selected)**: ตารางประวัติ `aoi_pm_logs` แยกอย่างเดียว + คำนวณ `Next due` แบบ dynamic จาก `boards.created_at` และ log ล่าสุด (`ORDER BY id DESC LIMIT 1`). ไม่แตะโครงสร้าง `boards` เดิม, บอร์ดใหม่เข้าหน้า PM อัตโนมัติ, Undo คืนค่า `Next due` ได้เอง.
- **Approach B (Rejected)**: เพิ่มคอลัมน์ `pm_next_due_ym` ใน `boards` + `aoi_pm_logs` — ต้อง `ALTER TABLE boards` และดูแลการซิงค์ 2 ตาราง.
- **Approach C (Rejected)**: ตาราง schedule 1-ต่อ-1 แบบ `aoi_programs` — ซ้ำซ้อนเพราะ PM ติดตามบอร์ด AOI ทุกตัว 100%.

---

## 5. Business Rules & Domain Logic

### 5.1 Scope of Boards
- ดึงแถวทั้งหมดจาก `boards` (สาย `aoi`) ทุกสถานะ (`G`, `D`, `GD`, `Bare`, `Bad Mark` / status ว่าง) และทุกชีต (รวมชีตที่ปิดใช้งานแต่ยังมีบอร์ดอยู่) ภายใต้โซนที่เปิดใช้งาน (`allZonesWithSheets('aoi')`). หากระบุ `?zone=<disabled_zone>` โดยตรงยังคงเปิดดูได้เหมือน `Master Board`.

### 5.2 Month-to-Month 3-Month Cycle
- คำนวณเดือนล้วนด้วย `pmAddMonthsYm(string $ym, int $delta)`:
  - `$idx = ($year * 12) + ($month - 1) + $delta`
  - `$newYear = intdiv($idx, 12)`, `$newMonth = ($idx % 12) + 1`
  - เก็บเป็น `YYYY-MM`, แสดงใน UI ช่อง `Next due` เป็น `MM/YY` (`pmFormatDisplayYm`).
- หา `next_due_ym` ปัจจุบัน:
  1. ถ้ามี log ล่าสุดใน `aoi_pm_logs` → ใช้ `latest_log.next_due_ym`
  2. ถ้ายังไม่มี → อ่าน `YYYY-MM` จาก `boards.created_at` แล้ว `+ 3` เดือน (ไม่นับวันที่)
  3. Fallback (หาก `created_at` ว่าง/เสียหาย): อ่าน `YY-MM` จาก `boards.code` (`AOI-P1-YY-MM-000` / `AOI-YY-MM-000`) แล้ว `+ 3` เดือน; หากยังไม่ได้ใช้เดือนปัจจุบัน `+ 3` เดือน

### 5.3 Alert Status & 7-Day Advance Warning
- `$today = DateTimeImmutable('today 00:00:00', Asia/Bangkok)`
- `$dueStart = "{$nextDueYm}-01 00:00:00"`
- `$dueEndExcl = pmAddMonthsYm($nextDueYm, 1) . "-01 00:00:00"`
- `$warnStart = $dueStart->modify('-7 days')`
- สถานะ:
  - `$today >= $dueEndExcl` → `overdue` (`export_enabled = true`, คำนวณ `days_overdue`)
  - `$today >= $dueStart` → `due_this_month` (`export_enabled = true`)
  - `$today >= $warnStart` → `due_soon` (`export_enabled = true`, `days_until_due` = `1..7`)
  - `$today < $warnStart` → `normal` (`export_enabled = false`, `days_until_due`, `warn_start_date`)

### 5.4 Completing PM & Strict LIFO Undo
- เมื่อบันทึกทำ PM (`POST /api/pm_complete.php`):
  - ถ้า `$todayYm <= $currentDueYm` (ทำช่วงเตือนล่วงหน้า 7 วัน หรือทำในเดือนครบกำหนด): `$nextDueYm = pmAddMonthsYm($currentDueYm, 3)`
  - ถ้า `$todayYm > $currentDueYm` (เลยกำหนดมานาน): บวกทีละ +3 เดือนจาก `$currentDueYm` จนกว่า `$nextDueYm > $todayYm` เพื่อคงวงรอบ 3 เดือนเดิมและเคลียร์สถานะค้างในการกดครั้งเดียว
  - บอร์ดสถานะ `normal` คืน `422` เว้นแต่ Admin ล็อกอินและส่ง `allow_early: true`
  - เพิ่มชื่อผู้ทำลง `aoi_operators` อัตโนมัติถ้ายังไม่มี
- เมื่อ Admin กด Undo/ลบ (`POST /api/pm_delete.php`):
  - อนุญาตเฉพาะ `log_id` ที่เป็นแถวล่าสุด (`MAX(id)`) ของบอร์ดนั้น (Strict LIFO Undo; แถวเก่ากว่าคืน `422`)

---

## 6. Database Schema & Backend Endpoints

- **Table `aoi_pm_logs`** เพิ่มใน `migrateSchema(PDO $pdo)` ของ `config/database.php` (ทั้ง SQLite และ MySQL):
  - `id`, `board_id`, `board_code`, `product`, `due_ym CHAR(7)`, `next_due_ym CHAR(7)`, `completed_by VARCHAR(50)`, `note TEXT NULL`, `ip_address VARCHAR(45)`, `completed_at DATETIME`
  - Indexes: `idx_pm_board_id (board_id, id)`, `idx_pm_due_ym (due_ym)`, `idx_pm_completed_at (completed_at)`
- **Shared Helper**: `includes/pm-data.php`
- **API Endpoints**:
  - `GET /api/pm.php` (filters: `q`, `zone`, `status`, `due_month`, `sort`, `dir`, `page`, `limit`; `kpi` และ `due_months` scoped ตาม `zone` ที่เลือก)
  - `POST /api/pm_complete.php` (CSRF, returns `row`, `log`, `pm_summary`)
  - `GET /api/pm_history.php?board_id=<id>` (returns `board`, `logs` พร้อม `is_latest`)
  - `POST /api/pm_delete.php` (Admin + CSRF, Strict LIFO Undo, returns `board_id`, `row`, `pm_summary`)
  - `GET /api/pm_export.php?board_id=<id>` (ตรวจ `export_enabled`, คืน structured JSON document payload `template_pending: true` พร้อมต่อ `.xlsx`/`.pdf` ทีหลัง)
  - `GET /api/bootstrap.php`: รองรับ `page=pm` และแนบ `pmSummary` ในทุก page (`board`, `programs`, `pm`) เพื่อให้ Sidebar แสดง Badge ได้ทุกหน้า

---

## 7. Frontend Architecture (`main` Conventions)

- `frontend/src/routes/pages.ts`: เพิ่ม `{ file: "pm", title: "AOI PM", documentTitle: "AOI PM | แจ้งเตือนรอบ PM บอร์ด AOI - Master AOI" }`
- `frontend/src/routes/config.tsx`: เพิ่ม `AOI PM` ใน `routes_aoi` ใช้ไอคอน `calendar-tools.svg?url`
- `frontend/src/Layout/LayoutDrawer/Drawer.Config/DrawerMenu.tsx` + `DrawerMenuGroup.tsx`: แสดง badge จำนวน `pmSummary.action_needed` ข้างเมนู `AOI PM` (อ่านอย่างปลอดภัยไม่พังเมื่อ render นอก `BootstrapProvider`)
- `frontend/src/aoi/`: อัปเดต `types.ts`, `api/client.ts` (`ADMIN_ENDPOINTS`), `api/endpoints.ts`, `BootstrapContext.tsx` (`usePmBootstrap`), `AoiShell.tsx` (`pageOfPath`)
- `frontend/src/views/Pm/`:
  - `hooks/pmQuery.ts`, `hooks/usePmState.ts` (URL sync, 200ms search debounce, `LatestRequest`, `useLiveSync`, `refresh()` bootstrap badge)
  - `components/PmKpiCards.tsx` (5 cards คลิกกรองได้)
  - `components/PmCommandBar.tsx` (Search + `AppSelect` สำหรับ Zone, PM Status, Due Month, Page Size + Clear + Active Chips)
  - `components/PmTable.tsx` (MUI Table ใน daisyUI card, solid high-contrast badges, zebra rows, accent bar, pagination, ปุ่ม Export / บันทึก PM / ประวัติ)
  - `components/PmCompleteModal.tsx`, `components/PmHistoryModal.tsx`, `components/PmExportModal.tsx` (ใช้ `ModalShell` ของโปรเจกต์)
  - `main/Page.tsx`
- Legacy redirect: `pm.php` → `pm.html`
