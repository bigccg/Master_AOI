# Phase 2b — AOI (pure PHP) → React views on the master_aoi template

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** master_aoi becomes the AOI Inspection & Shelf Management app: AOI's PHP backend, with Master Board / Programs / Admin rewritten as React views on the existing Astro template, matching `../AOI/` behaviour.

**Architecture:** Backend = `../AOI/` `api/` + `includes/` + `config/` (Import Station removed) plus two new JSON endpoints (`api/bootstrap.php`, `api/export.php`) that expose what AOI's PHP pages hand to their JS. Frontend = template's Astro 4.16 + React + `LayoutDrawer`; each AOI component (`components/*.php` + `assets/js/components/*.js`) becomes a React component under `frontend/src/views/<Page>/`. Everything that came from `aoi-web-php` (views, API modules, contexts, types, tests) is replaced.

**Tech Stack:** PHP 8 + PDO (MySQL `Master_AoI`; SQLite sandbox for tests), Astro 4.16.19, React 19, Tailwind v4 + daisyUI, MUI (template Layout only), vitest + jsdom + testing-library, sweetalert2.

**Spec:** `docs/superpowers/specs/2026-12-03-aoi-react-migration-design.md` — section "Phase 2b (แก้ไข 2026-12-04)" (overrides the Phase 2 section where they differ). Supersedes Tasks 4–5 of `docs/superpowers/plans/2026-12-03-phase2-aoi-into-template.md`.

## Global Constraints

- ต้นแบบ = `/home/fujikura/my-php-app/src/AOI/` **working tree** (รวมไฟล์ที่ยังไม่ commit) — อ่านอย่างเดียว ห้ามแก้/ลบ/commit ใน AOI
- **ห้ามอ่าน/ลอก/เทียบกับ `/home/fujikura/my-php-app/src/aoi-web-php/`** (ผู้ใช้: มันพัง) — ห้ามมีสตริง `aoi-web-php` ใน `frontend/src`, `api/`, `includes/`
- ไม่มี Excel Import Station: ไม่เอา `components/import-station.php`, `assets/js/components/import-station.js`, `api/import_*.php`, `includes/import-*.php`, `includes/xlsx-reader.php`, `tests/import-test.php`
- โครงแม่แบบคงเดิม: Astro **4.16.19**, `frontend/src/routes/pages.ts` (`PAGE_META`), `frontend/src/routes/config.tsx` (`AppRoute`), `[page].astro`, `index.astro`, `LayoutDrawer` + slots (`providers`/`appBarActions`/`overlay`), `frontend/scripts/*` deploy, root `.htaccess`
- หน้า: `/index.html` = Master Board (`AOI/index.php`), `/programs.html` = AOI Program Tracker (`AOI/programs.php`), `/admin.html` = Administrator sign-in/out (`AOI/admin.php`)
- `<title>`: index = `AOI Inspection & Shelf Management System | ระบบบันทึกและจัดการสต็อกบอร์ด AOI`, programs = `โปรแกรม AOI | AOI Program Tracker - Precision SMT Hub`, admin = ตาม `<title>` ใน `AOI/admin.php`
- ข้อความทุกอย่าง (ไทย/อังกฤษ, error, ปุ่ม, tooltip) ยกจาก AOI ตรงตัว — ไม่แต่งใหม่ (หน้าตาไม่ต้องเหมือน AOI)
- **UI (ผู้ใช้ 2026-12-04):** React 100% หน้าตาแบบแม่แบบ — ใช้ **MUI + Tailwind v4 + daisyUI** ร่วมกัน (MUI: DataGrid/Dialog/Tabs/Select/TextField/Autocomplete/Snackbar ฯลฯ; Tailwind/daisyUI: layout, card, badge, spacing) ให้เข้ากับ theme/dark mode ของแม่แบบ (`muiTheme.ts` ตาม daisyUI); **ห้ามยก CSS ของ AOI** (glass theme, `fontawesome.min.css`, `assets/css/components/**`) — ไอคอนใช้ `@mui/icons-material`/`lucide-react` ที่มีอยู่; service/API layer ปรับให้ป้อน component ได้ตรงๆ (เช่น DataGrid server-side paging/sort/filter)
- **กราฟ:** Rack map และกราฟทุกตัวใช้ **Recharts** (rack map ทำด้วย Recharts ทั้งหมด: ช่องชั้นวางระบายสีตามสถานะ G/D/GD/ว่าง, คลิกช่อง → เปิด/เพิ่มบอร์ด); การแสดง rack ตาม AOI (ซ่อนในมุมมอง All Size Magazine / All Zones)
- ไม่มีการ์ดนาฬิกาและป้าย Live Sync ใน AppBar (ผู้ใช้ 2026-12-04); live sync 20 วิ ยังทำงานเบื้องหลัง
- AOI = ต้นแบบด้าน **พฤติกรรม ข้อมูล และข้อความ** เท่านั้น ไม่ใช่หน้าตา
- ห้ามโหลดอะไรจากอินเทอร์เน็ต; URL ไป PHP ทุกตัวผ่าน `appUrl()` (`frontend/src/utility/appBase.ts`) — ไม่มี `/api/...` absolute
- ทุก POST ส่ง CSRF แบบเดียวกับ `AOI/assets/js/core/utils.js`
- test ห้ามเขียน DB จริง (`Master_AoI`): PHP test ที่เขียนข้อมูลใช้ SQLite sandbox แบบที่ `AOI/tests/*.php` ทำ; ตัวเทียบสด = `http://localhost:8080/AOI/` **GET เท่านั้น**
- `config/admin.local.php` (รหัสผ่านผู้ดูแล) คง untracked ตามเดิม
- commit message ลงท้ายด้วยบรรทัดว่าง + `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`

> **ทุก task UI (4–8):** ใช้ MUI + Tailwind + daisyUI ตามแม่แบบ, modal = MUI `Dialog`, confirm = MUI Dialog หรือ sweetalert2 ที่ธีมตามแม่แบบ, กราฟ = Recharts; ไม่ยก CSS ของ AOI (ชื่อไฟล์ AOI ใน Files ของแต่ละ task = แหล่งพฤติกรรม/ข้อความ ไม่ใช่หน้าตา)

## Review Focus

1. **ผู้ใช้สองคนแก้ชีตเดียวกัน** → live sync (`AOI/assets/js/core/live-sync.js`) ดึงข้อมูลใหม่ให้อีกเครื่องโดยไม่ต้องรีเฟรช — test ใน Task 2 (`useLiveSync`) และ Task 4
2. **session ผู้ดูแลหมดอายุระหว่างใช้ Topology/Backup (401/403)** → แจ้งข้อความของ AOI และเปิด admin login modal ไม่ค้างเงียบ — test ใน Task 2 (client) และ Task 6
3. **วางในโฟลเดอร์อื่น** (`htdocs/xyz/`) → ทุก request ไป `xyz/api/*.php` — test ใน Task 2 + folder-move ใน Task 8
4. **Number Code ชนกันตอนบันทึกพร้อมกัน / เดือนครบ CODE_MAX_RUN** → แสดง error ของ backend (`CODE_LOCK_BUSY_ERROR`, `CODE_MAX_RUN_ERROR`) ตรงตัว ไม่ปิด modal ทิ้งข้อมูล — test ใน Task 4
5. **โซน/Shelf ถูกปิดใช้งาน หรือมุมมอง All Zones/All Size** → ปุ่มเพิ่มถูกบล็อกพร้อมข้อความ `*_INSERT_ERROR` ของ AOI — test ใน Task 3/4

---

### Task 1: Backend = AOI (no Import) + `api/bootstrap.php` + `api/export.php`

**Files:**
- Replace from AOI: `api/*.php` (ยกเว้น `import_*.php`), `includes/*.php` (ยกเว้น `import-template.php`, `import-validate.php`, `xlsx-reader.php`), `config/database.php`, `config/admin.php` (คงการแยกรหัสผ่านไป `config/admin.local.php` ตาม commit 8749bb4), `tests/*.php` (ยกเว้น `import-test.php`), `scripts/*`, `docs/zone-sheet-manager.md`, `OFFLINE.md`, `start-offline.*`, ทุก `.htaccess` ในโฟลเดอร์เหล่านั้น
- Delete: ไฟล์ backend ที่ไม่มีใน AOI (`api/bootstrap.php`, `api/export.php` เดิม — เขียนใหม่ข้างล่าง; อื่นๆ ตาม `diff -rq`)
- Create: `api/bootstrap.php`, `api/export.php`, `tests/bootstrap-api-test.php`, `tests/export-api-test.php`
- Modify: root `index.php`/`programs.php`/`admin.php` = shim redirect 302 → `index.html`/`programs.html`/`admin.html` (คง query string)
- ถ้า code ที่เหลือของ AOI เรียกฟังก์ชัน import: ตัดเฉพาะส่วน import ออกให้น้อยที่สุด และบันทึกใน report

**Interfaces — Produces:**
- `GET api/bootstrap.php?page=board|programs&zone=&sheet=` → `{ success: true, data: { csrfToken, isAdmin, zone, sheet, nextCode, topology, defectLabels, otherNoClass, perPage, programStages, programMachines, programStageStatus, programSides, programOwners, programOperators } }` — ค่าแต่ละ field = ค่าที่ `AOI/components/layout/scripts.php` / `components/programs/scripts.php` ใส่ใน `window.*` (zone/sheet resolve แบบ `AOI/includes/request.php`); `page=board` ไม่ต้องมี program*, `page=programs` ไม่ต้องมี zone/sheet/nextCode/topology
- `GET api/export.php?<query เดียวกับที่ AOI export-station.js สร้าง>` → ไฟล์เดียวกับ (header + เนื้อหา) ที่ `AOI/index.php` + `includes/export.php` ส่ง
- endpoint อื่นทั้งหมด: request/response ตาม AOI

- [ ] **Step 1:** เขียน `tests/bootstrap-api-test.php` (SQLite sandbox แบบ `AOI/tests/topology-test.php`): ครบทุกคีย์ข้างบน, `isAdmin=false` เมื่อไม่ล็อกอิน, zone ที่ไม่มีอยู่ → fallback แบบ AOI, `topology` เท่ากับ `topologyForJs()`; และ `tests/export-api-test.php`: csv ของ sandbox มี header row + จำนวนแถวตรง → `php tests/bootstrap-api-test.php` → FAIL
- [ ] **Step 2:** copy backend จาก AOI ตาม Files; `diff -rq ../AOI/api api` แสดงเฉพาะ `import_*` + 2 ไฟล์ใหม่
- [ ] **Step 3:** เขียน `api/bootstrap.php` + `api/export.php` (เรียกฟังก์ชันใน `includes/`/`config/` ไม่ copy logic)
- [ ] **Step 4:** `for t in tests/*-test.php; do php $t || exit 1; done` ผ่านทั้งหมด (รันใน container `php_app_web` ถ้า local ขาด extension)
- [ ] **Step 5:** curl GET เทียบ AOI: `api/sheet_data.php?zone=ALL`, `api/boards.php?…` (query ที่ AOI table loader ใช้), `api/programs.php`, `api/topology.php` ที่ `/AOI/` กับ `/master_aoi/` → `jq -S '[paths|map(tostring)|join(".")]|unique'` เท่ากัน
- [ ] **Step 6: Commit** — `feat(backend): sync PHP backend with AOI; add bootstrap and export endpoints`

### Task 2: Shared frontend layer from AOI core JS

**Files:**
- Delete (มาจาก aoi-web-php): `frontend/src/utility/Service/API/*`, `frontend/src/utility/Service/xlxs/*`, `frontend/src/context/*`, `frontend/src/hooks/useLiveSync.ts`, `frontend/src/types/*`, `frontend/src/components/common/*`, `frontend/src/utility/topologyHelpers.ts`, `frontend/src/utility/__tests__/apiAndTopology.test.ts`, `frontend/src/views/**` (แทนด้วย placeholder page 3 หน้า render แค่ชื่อหน้า ให้ build ผ่านจนถึง Task 3/7/8), `frontend/src/Layout/__tests__/LayoutAndRoutes.test.tsx` ถ้าอิง view เดิม
- Create: `frontend/src/aoi/api/client.ts` (จาก `core/utils.js`), `frontend/src/aoi/api/endpoints.ts` (หนึ่งฟังก์ชันต่อ endpoint ของ AOI ที่ไม่ใช่ import), `frontend/src/aoi/types.ts`, `frontend/src/aoi/BootstrapContext.tsx`, `frontend/src/aoi/useLiveSync.ts` (จาก `core/live-sync.js`), `frontend/src/aoi/messages.ts` (จาก `core/messages.js`), `frontend/src/aoi/AdminLoginModal.tsx` (จาก `components/popups/admin-login-modal.php` + `components/admin-auth.js`), `frontend/src/aoi/flash.ts` (จาก `flash-toast.js` + `core/glass-popup.js` ด้วย sweetalert2), `frontend/src/test/fixtures/*.json` (จับจาก `http://localhost:8080/AOI/` GET)
- Modify: `frontend/src/aoi/AoiShell.tsx` (providers = `BootstrapProvider`; appBarActions/overlay ตาม `AOI/components/layout/app-header.php` — นาฬิกา (`clock.js`), ปุ่มล็อกอิน/ออก; ปุ่ม Backup/Topology เพิ่มใน Task 6), `frontend/src/utility/Sweet_alert/*` (เก็บเฉพาะที่ใช้)
- Test: `frontend/src/aoi/__tests__/client.test.ts`, `useLiveSync.test.ts`, `BootstrapContext.test.tsx`, `AdminLoginModal.test.tsx`

**Interfaces — Produces:**
- `apiGet<T>(path: string, params?: Record<string, string | number>): Promise<T>`, `apiPost<T>(path: string, body: Record<string, unknown> | FormData): Promise<T>` — URL ผ่าน `appUrl`, POST แนบ csrf แบบ AOI, 401/403 จาก endpoint admin → throw `AdminAuthError`
- `BootstrapProvider({ page: 'board' | 'programs' })`, `useBootstrap(): { data: Bootstrap; refresh(): Promise<void> }`, `useLiveSync(key: string, onChange: () => void): void`, `showFlash(kind: 'ok' | 'err', msg: string): void`, `openAdminLogin(): Promise<boolean>`
- types ใน `aoi/types.ts` ตรงกับ fixture JSON

- [ ] **Step 1:** จับ fixture: `curl -s http://localhost:8080/AOI/api/<endpoint>` (GET เท่านั้น) → `frontend/src/test/fixtures/`
- [ ] **Step 2:** เขียน test: client เรียก `/xyz/api/save.php` เมื่อ `APP_BASE='/xyz'` (Review Focus 3); POST มี csrf; 403 จาก admin endpoint → `AdminAuthError` และ `openAdminLogin` ถูกเรียก (Review Focus 2); `useLiveSync` เรียก onChange เมื่อ revision จาก server เปลี่ยน ตาม interval/visibility ของ `live-sync.js` (fake timers) (Review Focus 1); AdminLoginModal POST `api/admin_auth.php` และแสดงข้อความผิด/ล็อกของ AOI ตรงตัว → `npm test` FAIL
- [ ] **Step 3:** ลบของ aoi-web-php + implement modules
- [ ] **Step 4:** `npm test` PASS, `npm run check` 0 errors, `npm run build` ผ่าน, `grep -ri "aoi-web-php" frontend/src` = 0
- [ ] **Step 5: Commit** — `refactor(frontend): replace aoi-web-php modules with AOI-derived shared layer`

### Task 3: Master Board — read side

**Files:**
- Create under `frontend/src/views/MasterBoard/`: `main/Page.tsx`, `components/KpiCards.tsx` (`kpi-cards.php`+`.js`), `SheetTabs.tsx` (`sheet-tabs.php`+`.js`, รวม zone switch), `Filters.tsx` (`filters.php`+`.js`, `search-fx.js`), `DataTable.tsx` (`data-table/*.js`: cells, table, pagination, loader), `DefectMatrix.tsx` (`defect-matrix.*`), `RackMap.tsx` (`rack-map.*`), `hooks/useBoardState.ts` (จาก `core/state.js` + `sheet-data.js` + `spa-router.js` — zone/sheet/filter/page sync กับ query string แบบ AOI)
- (Task 3 ยก CSS AOI มา — ถูกแทนใน Task 3b)
- Modify: `frontend/src/routes/config.tsx` (Master Board ที่ `HOME_PATH`), `frontend/src/routes/pages.ts` (titles ตาม Global Constraints)
- Test: `frontend/src/views/MasterBoard/__tests__/BoardRead.test.tsx`

- [ ] **Step 1:** test (fixture จาก Task 2): KPI ตัวเลขตรง fixture; คลิกแท็บ sheet เรียก `api/sheet_data.php?zone=..&sheet=..` และ URL query เปลี่ยนแบบ AOI; filter/search ส่ง query เดียวกับ AOI table loader; pagination ใช้ `perPage` จาก bootstrap; rack map แสดง occupied/free ตาม `rack.magazines`; All Zones → ไม่มี rack และปุ่มเพิ่มแสดง `ALL_ZONES_INSERT_ERROR` (Review Focus 5) → FAIL
- [ ] **Step 2:** implement
- [ ] **Step 3:** `npm test` PASS, `npm run check` 0, build ผ่าน
- [ ] **Step 4: Commit** — `feat(board): Master Board KPI, tabs, filters, table, defect matrix, rack map`

### Task 3b: Master Board read side → template React UI + Recharts (redo of Task 3 look)

> เพิ่ม 2026-12-04: ผู้ใช้เห็นผล Task 3 แล้วสั่ง "ให้แปลงเป็น React ของ Layouts ปรับให้เป็น React 100% ส่วน Rack map หรือกราฟอื่นๆให้ใช้ Rechart" — คง logic/hooks ของ Task 3 (`useBoardState`, `useBoardLoads`, `useLiveRefetch`, `boardQuery`, `latestRequest`) และพฤติกรรมที่ test ไว้ เปลี่ยนเฉพาะ UI layer

**Files:**
- Modify: `frontend/src/views/MasterBoard/components/*` (KpiCards → MUI Card/daisyUI stat; SheetTabs → MUI Tabs + Select zone; Filters → MUI TextField/Select/Autocomplete; DataTable → MUI DataGrid server-side pagination (`paginationMode="server"`, ค่า page size ตาม `perPage`/AOI options); DefectMatrix → Recharts (heatmap/stacked bar ตามข้อมูล `boards.php` matrix) + ตารางสรุปถ้าจำเป็น; RackMap → Recharts ทั้งหมด (ช่องชั้นวางต่อ Magazine เป็น cell ระบายสี G/D/GD/ว่าง, tooltip รหัส/สินค้า, คลิก cell → callback `onSlotClick(shelf, occupied)` ให้ Task 4 ใช้, pager Magazine แบบ AOI, แบนเนอร์ "Magazine is Max" + ปุ่ม Add Magazine เป็นปุ่ม MUI)), `main/Page.tsx`, `BoardHeader.tsx`
- Modify: hooks/service ให้ป้อน DataGrid ได้ตรง (page index 0-based ↔ AOI offset/limit, rowCount = total) โดยไม่เปลี่ยน query ที่ส่งไป `api/boards.php`
- Delete: `frontend/src/aoi/styles/*` ที่ยกจาก AOI (base, board-theme, data-table, defect-matrix, filters, glass-select, page-size, search, fontawesome.min.css + webfonts) และ test ที่อิง CSS พวกนั้น (`boardCss.test.ts`)
- Add dependency: `recharts` (pin เวอร์ชันที่รองรับ React 19)
- Test: ปรับ `BoardRead.test.tsx` ให้ตรง DOM ใหม่ (query/URL/live-sync/race assertions เดิมต้องยังอยู่ครบ); เพิ่ม test: rack ซ่อนใน ALL/All Zones, แสดงเมื่อเลือก Shelf, cell ว่าง/มีบอร์ดเรียก `onSlotClick` ถูกค่า, DataGrid เปลี่ยนหน้า → query offset ถูก, dark mode ไม่มีสีขาวค้าง (ใช้ theme tokens)

- [ ] **Step 1:** ปรับ/เพิ่ม test ตามข้างบน → `npm test` FAIL
- [ ] **Step 2:** `npm i recharts@<pinned>`; เขียน UI ใหม่; ลบ CSS ของ AOI
- [ ] **Step 3:** `npm test` PASS, `npm run check` 0, `npm run build` ผ่าน (bundle ไม่มี fontawesome/webfonts ของ AOI)
- [ ] **Step 4: Commit** — `feat(board): Master Board read side in template React UI (MUI + daisyUI) with Recharts rack map`

### Task 3c: Master SPI page (Master Board บนข้อมูลชุด SPI)

> เพิ่ม 2026-12-04: ผู้ใช้ "ทุกอย่างจะเหมือนหน้า Master Board แต่ Data จะไม่เหมือนกัน" — ข้อมูล SPI อยู่ในตารางใหม่ `spi_*` ใน `Master_AoI`; SPI มี Zone/Shelf และ Number Code running ของตัวเอง; defect codes/คอลัมน์/พฤติกรรมเหมือน AOI ("แค่เป็นข้อมูลคนละชุด")

**Design (ข้อกำหนด):**
- **Data line:** ค่า `line` = `aoi` (ค่าเริ่มต้น) | `spi`. Backend อ่านจาก request (`line` ใน GET/POST) ครั้งเดียวที่ `config/database.php` ผ่านฟังก์ชันใหม่ `dataLine(): string` (ค่าอื่นที่ไม่ใช่ `spi` → `aoi`) และ `tbl(string $base): string` — คืน `spi_<base>` เมื่อ line=spi สำหรับ `boards`, `zones`, `sheets`, `sheet_magazines`, `topology_audit` เท่านั้น; ตารางอื่น (`aoi_programs`, `aoi_operators`, `aoi_program_audit`, `aoi_backup_settings`, `aoi_data_snapshots`) ไม่เปลี่ยน
- ทุก SQL ใน `config/database.php`, `api/boards.php`, `api/sheet_data.php`, `api/get.php`, `api/save.php`, `api/delete.php`, `api/magazine.php`, `api/bootstrap.php`, `includes/request.php` ที่อ้าง 5 ตารางข้างบน → ใช้ `tbl()` (ไม่ต้องแก้ `topology-manager.php`/`backup-manager.php`/`export.php` ใน task นี้ — Task 5/6 ทำ line-aware)
- `topology()` cache ต้องแยกตาม line
- **Migration:** `runMigrations` สร้าง `spi_boards`, `spi_zones`, `spi_sheets`, `spi_sheet_magazines`, `spi_topology_audit` โครงสร้าง/index เหมือนตาราง AOI ทุกประการ (ทั้ง MySQL และ SQLite); seed topology SPI ด้วยค่าเริ่มต้นชุดเดียวกับ AOI (`ZONES`/`SHEETS`/`SHELF_PREFIX`) เมื่อ `spi_zones` ว่าง — หลังจากนั้นแก้แยกกันได้
- **Number Code SPI:** prefix `SPI-P1` (`SPI-P1-YY-MM-000`), running แยกจาก AOI (MAX จาก `spi_boards`), lock name แยก (`spi_board_number_code`), `CODE_MAX_RUN` เท่ากัน; ข้อความ error ใช้ของ AOI ตรงตัวโดยแทน `CODE_PREFIX` ด้วย prefix ของ line
- SPI save **ไม่** sync เข้า `aoi_programs` (`syncProgramFromBoard` ข้ามเมื่อ line=spi)
- **Frontend:** หน้าใหม่ `/spi.html` (`PAGE_META` `{ file: "spi", title: "Master SPI", documentTitle: "SPI Inspection & Shelf Management System | ระบบบันทึกและจัดการสต็อกบอร์ด SPI" }`), เมนูต่อจาก Master Board; ใช้ component/hooks ของ Master Board ชุดเดียวกันผ่าน prop/context `line` (ห้าม copy หน้า) — ทุก request ของหน้า (bootstrap, boards, sheet_data, magazine, live-sync refetch) แนบ `line=spi`; หน้า Master Board ไม่ส่ง `line` (หรือส่ง `aoi`) — query เดิมของ AOI ต้องไม่เปลี่ยน; header/brand แสดง "Master SPI"; ปุ่ม Export Station ซ่อนในหน้า SPI จนกว่า Task 5 รองรับ line
- PHP test ใช้ throwaway DB `aoi_test_*` เท่านั้น (guard `tests/require-test-db.php`)

**Files:** Modify `config/database.php`, `api/{bootstrap,boards,sheet_data,get,save,delete,magazine}.php`, `includes/request.php`, `frontend/src/routes/{pages.ts,config.tsx}`, `frontend/src/aoi/{BootstrapContext.tsx,api/client.ts,api/endpoints.ts}`, `frontend/src/views/MasterBoard/**`; Create `frontend/src/views/MasterSpi/main/Page.tsx` (บางๆ: render Master Board ด้วย line=spi), `tests/spi-line-test.php`; Test `frontend/src/views/MasterBoard/__tests__/SpiLine.test.tsx`

- [ ] **Step 1:** test PHP: line=spi สร้าง/อ่าน/ลบบอร์ดใน `spi_boards` ไม่แตะ `boards`; Number Code SPI เริ่ม `SPI-P1-YY-MM-001` แม้ AOI มีรหัสเดือนนี้แล้ว; topology SPI แยก (เพิ่ม zone ใน spi ไม่โผล่ใน aoi); line ไม่ระบุ/ค่าแปลก → aoi; save SPI ไม่เขียน `aoi_programs`. test frontend: `/spi.html` ทุก request มี `line=spi`; Master Board ไม่มี `line=spi`; title/เมนูถูก; live-sync tick ในหน้า SPI refetch ด้วย `line=spi` → FAIL
- [ ] **Step 2:** implement
- [ ] **Step 3:** PHP tests ผ่าน (throwaway DB), `npm test` PASS, check 0, build ผ่าน (มี `spi.html`)
- [ ] **Step 4: Commit** — `feat(spi): Master SPI page on spi_* tables with its own topology and Number Code`

> **Tasks 4–6 หลัง 3c:** ทุกอย่างที่ทำกับ Master Board ต้องทำงานในหน้า SPI ด้วย (ส่ง `line` ผ่าน), Export (Task 5) และ Topology/Backup (Task 6) ต้อง line-aware

### Task 4: Master Board — edit side

**Files:**
- Create under `frontend/src/views/MasterBoard/components/`: `BoardModal.tsx` (`board-modal/board-modal.php`, `modal.js`, `form-submit.js`, `island-morph.js`), `DefectPanel.tsx` (`defect-panel.*`), `DeleteConfirm.tsx`, `RackInsertConfirm.tsx` (popups), Add Magazine (`api/magazine.php`)
- Test: `frontend/src/views/MasterBoard/__tests__/BoardEdit.test.tsx`

- [ ] **Step 1:** test: เพิ่ม → POST `api/save.php` field ตาม `form-submit.js` + csrf; แก้ → `api/get.php?id=&zone=&sheet=` แล้ว save; ลบ → confirm แล้ว POST `api/delete.php`; คลิกช่องว่างใน rack → rack-insert confirm → modal เติม shelf; response error `CODE_LOCK_BUSY_ERROR` → แสดงตรงตัว, modal ยังเปิด, ค่าที่กรอกยังอยู่ (Review Focus 4); sheet ปิดใช้งาน → `INACTIVE_SHEET_INSERT_ERROR` (Review Focus 5); save สำเร็จ → ตาราง/KPI/rack refresh; live-sync change → refetch (Review Focus 1) → FAIL
- [ ] **Step 2:** implement
- [ ] **Step 3:** `npm test` PASS, check 0, build ผ่าน
- [ ] **Step 4: Commit** — `feat(board): board modal, defect panel, delete/insert confirms, add magazine`

### Task 5: Export Station

**Files:**
- Create: `frontend/src/views/MasterBoard/components/ExportStation.tsx` (`components/export-station.php` + `assets/js/components/export-station.js` + css)
- Test: `frontend/src/views/MasterBoard/__tests__/ExportStation.test.tsx`

- [ ] **Step 1:** test: ตัวเลือกช่วงเวลา/โซน/ชีต/รูปแบบ สร้าง URL `appUrl('api/export.php?…')` ที่พารามิเตอร์ชื่อ/ค่าเดียวกับที่ `export-station.js` สร้างให้ `index.php` → FAIL
- [ ] **Step 2:** implement; ปุ่มเปิดอยู่ตำแหน่งเดียวกับ AOI
- [ ] **Step 3:** test PASS, check 0, build ผ่าน
- [ ] **Step 4: Commit** — `feat(board): Export Station`

### Task 6: Admin modals — Topology Manager + Backup Manager

**Files:**
- Create: `frontend/src/views/MasterBoard/components/TopologyManager.tsx` + `TopologyConfirm.tsx` (`topology-manager.php`/`.js`, `popups/topology-confirm.*`); `BackupManager.tsx` (`backup-manager.php`/`.js`: list/diff/download/restore/upload/retention ผ่าน `api/backup.php`)
- Modify: `frontend/src/aoi/AoiShell.tsx` (ปุ่มเปิดใน AppBar เฉพาะ admin ตาม `app-header.php`; `?manage=1` / `?backup=1` เปิด modal อัตโนมัติแบบ AOI)
- Test: `frontend/src/views/MasterBoard/__tests__/AdminModals.test.tsx`

- [ ] **Step 1:** test: non-admin ไม่เห็นปุ่ม; admin เปิด Topology → GET `api/topology.php`; save → POST แล้ว bootstrap refresh + sheet tabs อัปเดต; drag reorder ส่งลำดับตาม `topology-manager.js`; Backup list → `api/backup.php?mode=list`, diff → `mode=diff&id=`; POST ได้ 403 → ข้อความ AOI + admin login modal (Review Focus 2); `?manage=1` เปิด Topology ทันที → FAIL
- [ ] **Step 2:** implement
- [ ] **Step 3:** test PASS, check 0, build ผ่าน
- [ ] **Step 4: Commit** — `feat(board): Topology Manager and Backup Manager for administrators`

### Task 7: Programs page

**Files:**
- Create under `frontend/src/views/Programs/`: `main/Page.tsx`, `components/KpiCards.tsx` (`programs/kpi-cards.php`, `kpi.js`), `CommandBar.tsx` (`command-bar.*`), `QuickAdd.tsx` (`quick-add.*`), `StageGuide.tsx` (`stage-guide.php`), `ProgramsTable.tsx` + `Stepper.tsx` (`table.php`, `table.js`, `stepper.js`), `UndoToast.tsx` (`toast-undo.js`), `hooks/useProgramsState.ts` (`programs/state.js`, `api.js`)
- Modify: `frontend/src/routes/config.tsx` (`/programs.html`)
- Test: `frontend/src/views/Programs/__tests__/Programs.test.tsx`

- [ ] **Step 1:** test: KPI จาก `api/programs.php` fixture; quick add POST `api/program_save.php`; เปลี่ยน stage POST `api/program_stage.php` แล้วโชว์ undo toast → undo POST `api/program_undo.php`; bulk POST `api/program_bulk.php`; export = `appUrl('api/programs.php?export=1…')`; owners/operators จาก bootstrap `page=programs` → FAIL
- [ ] **Step 2:** implement
- [ ] **Step 3:** test PASS, check 0, build ผ่าน
- [ ] **Step 4: Commit** — `feat(programs): AOI Program Tracker page`

### Task 8: Admin page, menu, cleanup, deploy + verify, README

**Files:**
- Create: `frontend/src/views/Admin/main/Page.tsx` (`AOI/admin.php`: ฟอร์มล็อกอิน, ขั้นตั้งค่าเมื่อยังไม่ตั้ง `AOI_ADMIN_PASSWORD_HASH`, ออกจากระบบ, หลังล็อกอินไป `index.html?zone=&sheet=&manage=1` — ผ่าน `api/admin_auth.php`), `frontend/src/views/Admin/__tests__/Admin.test.tsx`
- Modify: `frontend/src/routes/config.tsx` (`/admin.html`; กลุ่มเมนู "AOI Operations" = Master Board, AOI Programs; "Administration" = Administrator), `DrawerHeader`/`DrawerFooter`/`SmfLayout.astro` (ชื่อ/โลโก้จาก `AOI/assets/icons/logo.png` + favicon ของ AOI), `README.md`
- Delete: ไฟล์/asset/dependency ที่ไม่มีใครใช้แล้ว (เช่น `@mui/x-data-grid-generator`, `xlsx` ถ้าไม่ใช้ — ยืนยันด้วย grep)

- [ ] **Step 1:** test Admin: ล็อกอินสำเร็จ → ไป `index.html?…&manage=1`; ผิด → ข้อความของ AOI; ล็อก 5 ครั้ง → ข้อความล็อกของ AOI; zone/sheet ที่ไม่ผ่าน `^[A-Za-z0-9_]{1,30}$` ไม่ถูกส่งต่อ → FAIL → implement → PASS
- [ ] **Step 2:** `npm test` PASS, `npm run check` 0, `npm run deploy` ผ่าน, `ls ../dist/*.html` = `admin.html index.html programs.html`
- [ ] **Step 3:** curl matrix ที่ `http://localhost:8080/master_aoi/`: `/`, `index.html`, `programs.html`, `admin.html` 200 + `<title>` ถูก; `_astro/*` 200; `api/bootstrap.php?page=board` JSON; `config/ includes/ scripts/ tests/ docs/` + `package.json` → 403; JSON keys ของ endpoint ร่วม = `/AOI/` (GET); `index.php?zone=X` → 302 `index.html?zone=X`
- [ ] **Step 4:** folder-move: copy deploy ไป `htdocs/aoi_tmpl_test/` → matrix เดิมผ่าน → ลบ `aoi_tmpl_test/`
- [ ] **Step 5:** ไม่มี URL ภายนอกที่ถูกโหลดใน `../dist` (grep `https?://` ที่ไม่ใช่ localhost ใน src/href/url()); `grep -ri aoi-web-php frontend/src api includes` = 0
- [ ] **Step 6:** README: deploy XAMPP, ตั้งรหัสผู้ดูแล (`config/admin.local.php`), รัน test, ต้นแบบคือ AOI
- [ ] **Step 7: Commit** — `feat: Administrator page, menu, cleanup, README`
