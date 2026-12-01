# Design Spec: Master_AOI Migration to React + TypeScript via Astro (SMF Template UI/UX) on XAMPP + MySQL

**Date:** 2026-12-01  
**Branch:** `Lab_Astro`  
**Reference Template:** `/home/fujikura/เอกสาร/smf-vite-template-v2-main/`

---

## 1. Intent & Why

แปลงฝั่งหน้าบ้าน (Frontend) ของระบบ **Master_AOI (AOI Inspection & Shelf Management & AOI Program Tracker)** ทั้งหมดจาก PHP server-rendered templates + Vanilla JS มาเป็น **React 19 + TypeScript** โดยใช้ **Astro (`output: 'static'`)** เป็นตัวกลางในการจัดโครงสร้างหน้าเว็บและ build assets และปรับมาใช้โครงสร้างโค้ด ไลบรารี และ UI/UX ของแม่แบบ **`smf-vite-template-v2-main`** ทั้งหมด (Sidebar `LayoutDrawer`, `AppBar`, `ThemeSwitcher` ด้วย DaisyUI v5, Tailwind CSS v4, MUI v7 + MUI X DataGrid, Lucide icons, Axios, SweetAlert2, Motion)

ขณะเดียวกันยังคงสภาพแวดล้อมการรันจริงบน **XAMPP (Apache + PHP) และฐานข้อมูล MySQL (`Master_AoI`)** เหมือนเดิม โดย **ไม่ต้องเปิด Node.js server ค้างไว้ตอนใช้งานจริง** และ **นำระบบ Excel Import ออกทั้งหมด** ตามความต้องการของผู้ใช้

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- เปลี่ยนหน้าบ้านทั้งหมดเป็น **React 19 + TypeScript** ผ่าน **Astro static multi-page build** (`index.html`, `programs.html`, `admin.html`)
- ยึดโครงสร้างโฟลเดอร์ ไลบรารี และ UI/UX ตาม `smf-vite-template-v2-main` (`LayoutDrawer`, `AppBar`, `Drawer`, `ThemeSwitcher`, DaisyUI v5 themes + MUI theme sync, MUI X DataGrid, Axios + SweetAlert2)
- คงฟีเจอร์และ business rules เดิมครบทุกส่วน ยกเว้นระบบ Import:
  - **Master Board**: Zone/Shelf selector, 5 KPI cards, Filter bar + Search, Boards DataGrid, Defect Matrix, Rack Map + Add Magazine, Add/Edit/Delete Board + Defect selector, Export Station (`.xlsx` / `.csv`), Admin Login, Zone & Sheet Manager, Monthly Backup & Time-Machine, Live Auto-Sync, Live Clock
  - **AOI Program Tracker**: 5 KPI cards, Command bar + Saved Views + Density, 4-Stage Guide, Programs Table พร้อม 4-Stage interactive stepper + Context Menu + Keyboard shortcuts + Master Samples live link, Operator assign/manage, Remark inline edit, Optimistic concurrency + Audit Undo (`Ctrl+Z`), CSV Export
  - **Admin Page / Modal**: Sign-in, Sign-out, Setup guidance, IP/Password modes
- ตัดระบบ **Excel Import** ออกทั้ง UI และ PHP endpoints/helpers ที่ไม่ใช้ โดยยังคง `includes/xlsx-writer.php` ไว้ให้ Export Station ใช้งานต่อได้สมบูรณ์
- ทำงานแบบ **Offline 100%** (bundle ฟอนต์ ไอคอน CSS JS ทั้งหมดในเครื่อง) และรันได้บน XAMPP ภายใต้ path ใดก็ได้ (เช่น `/aoi-web-php/` หรือ `/`)

### Non-Goals
- ไม่เขียน backend PHP business logic (`saveBoardRecord`, MySQL `GET_LOCK`, `topology-manager.php`, `backup-manager.php`, `programs-data.php`, `xlsx-writer.php`) ใหม่เป็น Node.js หรือ Astro SSR
- ไม่เปลี่ยนแปลง schema ของฐานข้อมูล MySQL (`Master_AoI`)
- ไม่คง UI แบบเดิมของ PHP template (Top Header + Hyprland glass CSS + Vanilla JS)

### Anti-Goals
- ห้ามให้ production บน XAMPP ต้องพึ่ง process Node.js หรือ `mod_rewrite`
- ห้าม hardcode base path แบบตายตัว (เช่น `/aoi-web-php/`) จนย้ายโฟลเดอร์บน XAMPP แล้วพัง
- ห้ามทิ้ง `index.php` ไว้ชน `DirectoryIndex` ของ Apache จนเปิดเว็บแล้วไม่เข้าหน้า Astro `index.html`
- ห้ามใช้ syntax PHP 8-only ในไฟล์ PHP ที่เพิ่ม/แก้ (ต้องรองรับ PHP 7.x ต่อเนื่องตามชุด polyfill และโค้ดที่ปรับไว้บน branch `Lab_Astro`)
- ห้ามเรียก CDN ภายนอก (Google Fonts, unpkg, jsdelivr ฯลฯ)

---

## 3. Constraints

1. **Runtime Environment (XAMPP + MySQL)**:
   - Production บนเครื่องโรงงานเปิดเพียง Apache + PHP + MySQL (`Master_AoI`) ผ่าน `config/database.php` (`localhost`, `root`, `''`, `AOI_DB_NAME`)
   - PHP backend ต้องใช้ syntax ที่เข้ากันได้กับ PHP 7.x+ และคงระบบ Session cookie (`HttpOnly`, `SameSite=Lax`) + CSRF token (`csrf()` / `hash_equals`) + Admin gate (`requireAdminJson()`) ไว้ครบ
2. **Offline-First Assets**:
   - ฟอนต์ภาษาอังกฤษและไทย (`Inter Variable`, `Prompt`, `JetBrains Mono`, `Luckiest Guy`, `Bangers`) ต้องโหลดจากไฟล์ local/npm bundle เท่านั้น (ย้าย `Prompt` + `JetBrains Mono` จาก `assets/fonts/` มา bundle ในโปรเจกต์เพื่อไม่ให้ภาษาไทยตกเป็น system fallback)
3. **Subpath & Relative Resolution**:
   - XAMPP อาจเสิร์ฟโปรเจกต์ที่ `http://localhost/aoi-web-php/` หรือ `http://localhost/` ดังนั้น Astro static build ใช้ `build: { format: 'file' }` เพื่อสร้าง `index.html`, `programs.html`, `admin.html` ที่ระดับ root เดียวกันกับ `api/` ทำให้ลิงก์หน้าและเรียก `api/*.php` แบบ relative ได้จากทุก subpath
4. **Web Exposure Security**:
   - `.htaccess` ต้องปฏิเสธการเข้าถึง `src/`, `dist/`, `node_modules/`, `package.json`, `package-lock.json`, `astro.config.*`, `tsconfig*.json`, `eslint.config.*` เพิ่มเติมจาก `config/`, `includes/`, `docs/`, `scripts/`, `tests/` และไฟล์ dotfiles/backup

---

## 4. Approaches Considered & Decision

1. **Approach 1 (Selected): Astro Static Multi-Page (`output: 'static'`) + React Islands + PHP JSON APIs**
   - Astro build หน้า static HTML แยกตาม entry point (`index.html`, `programs.html`, `admin.html`) โดยแต่ละหน้า mount React tree หลัก (`client:only="react"`) ที่หุ้มด้วย `LayoutDrawer` แบบ `smf-vite-template-v2-main` และสื่อสารกับ PHP `api/*.php`
   - **Why selected:** ตรงตามข้อกำหนดใช้ Astro เป็นตัวกลาง, ไม่ต้องรัน Node.js ใน XAMPP production, ไม่ต้องพึ่ง `mod_rewrite`, รองรับ subpath ใดก็ได้ของ XAMPP, และใช้ PHP backend เดิมที่ผ่านการทดสอบแล้วได้เต็มที่
2. **Approach 2 (Not Selected): Astro Single HTML Shell + React Router SPA**
   - ไม่เลือกเพราะใช้ Astro แทบไม่ต่างจาก Vite เปล่า และ clean path sub-routes ต้องพึ่ง `mod_rewrite` บน Apache หรือถอยไปใช้ hash/query routes
3. **Approach 3 (Rejected): Astro SSR (`output: 'server'`) ด้วย Node.js**
   - ตัดออกเพราะต้องดูแล Node server คู่กับ XAMPP ตลอดเวลา และซ้ำซ้อนกับ PHP API เดิม (`GET_LOCK`, `xlsx-writer`, `admin-auth`, `backup-manager`)

---

## 5. Architecture & Project Structure

### 5.1 High-Level Data Flow

```text
Browser (Offline)
  ├── Static HTML/JS/CSS served by XAMPP Apache
  │     └── index.html / programs.html / admin.html  (built by Astro -> dist/ synced to root)
  │           └── React 19 + TS App (LayoutDrawer + ThemeProvider + MUI X + Axios + SweetAlert2)
  │
  └── XHR / Fetch / Download (Relative URL: ./api/*.php, withCredentials: true)
        └── XAMPP Apache + PHP 7.x+ (api/*.php + config/database.php + includes/*.php)
              └── MySQL (Master_AoI)
```

- **Development Mode (`npm run dev`)**: นักพัฒนาเปิด XAMPP (Apache + MySQL) และรัน `npm run dev` (Astro dev server) โดยตั้ง Vite `server.proxy` ส่ง `/api` ไปยัง `http://localhost/aoi-web-php/api` (ตั้งค่าปลายทางได้ผ่าน `PUBLIC_API_PROXY_TARGET` / `.env.development` โดยมีค่า default เป็น `http://localhost/aoi-web-php`) พร้อมส่งต่อ cookie เพื่อให้ PHP Session และ CSRF ทำงานได้ระหว่าง dev
- **Production Build Mode (`npm run build`)**:
  - รัน `astro check && astro build && node scripts/sync-dist-to-root.mjs`
  - **Builder Call:** ไม่ตั้ง `outDir: '.'` โดยตรงเพราะ Astro จะล้าง `outDir` ก่อน build ซึ่งเสี่ยงลบ `api/`, `config/`, `includes/` จึงให้ Astro build ลง `dist/` แล้วสคริปต์ `scripts/sync-dist-to-root.mjs` ทำหน้าที่ลบเฉพาะ `_astro/` และไฟล์ static HTML เก่าที่ root (`index.html`, `programs.html`, `admin.html`) แล้วคัดลอกผลลัพธ์จาก `dist/` มาวางที่ root เพื่อเปิดใช้งานบน XAMPP ได้ทันที

### 5.2 Folder Structure (Adapted from `smf-vite-template-v2-main` for Astro)

> **Builder Call:** ใน Astro โฟลเดอร์ `src/pages/` ถูกสงวนไว้สำหรับ Astro file-based routing (`.astro`) จึงวาง React feature pages ตามโครงสร้าง `<Feature>/main/Page.tsx` ของแม่แบบไว้ใน `src/views/` แทน และใช้ `<a href="./...">` (หรือ navigation helper) ใน `LayoutDrawer` แทน `react-router-dom` เพื่อให้เข้ากับการ build แบบ multi-page ของ Astro

```text
aoi-web-php/
├── astro.config.mjs                # Astro static, @astrojs/react, @tailwindcss/vite, build.format='file'
├── package.json                    # Astro + React 19 + TS + Tailwind 4 + DaisyUI 5 + MUI 7 + DataGrid 8 + Axios + Swal2 + Motion
├── tsconfig.json                   # strict TypeScript + @/* -> src/* alias
├── eslint.config.js                # ESLint + TypeScript ESLint + React Hooks
├── .htaccess                       # Deny src/, dist/, node_modules/, build configs, config/, includes/, docs/, scripts/, tests/
├── public/
│   ├── favicon.ico
│   ├── favicon.png
│   └── icons/                      # Migrated from assets/icons/ + Fuji logo assets for Drawer/AppBar
├── scripts/
│   ├── sync-dist-to-root.mjs       # Safe copy dist/ -> root (HTML, _astro/, public assets) & clean stale _astro chunks
│   └── ...                         # Existing PHP CLI scripts
├── src/
│   ├── layouts/
│   │   └── BaseLayout.astro        # HTML shell, offline fonts, favicons, title, <slot />
│   ├── pages/                      # Astro entry routes (output as root *.html)
│   │   ├── index.astro             # Mounts MasterBoardView (client:only="react")
│   │   ├── programs.astro          # Mounts ProgramsView (client:only="react")
│   │   └── admin.astro             # Mounts AdminView (client:only="react")
│   ├── index.css                   # Tailwind v4 + @plugin "daisyui" + custom themes (calm-day, Dark-Purple, custom) + local Prompt/JetBrains Mono @font-face
│   ├── themeUtils.ts               # Copied/adapted from template: converts DaisyUI CSS vars (oklch -> hex) for MUI ThemeProvider
│   ├── routes/
│   │   └── config.ts               # AOI multi-page route metadata (index.html, programs.html, admin.html) for Drawer & SearchBar
│   ├── Layout/
│   │   └── LayoutDrawer/           # Adopted from smf-vite-template-v2-main
│   │       ├── Layout.Drawer.tsx   # Main shell: AppProviders (MUI Theme + next-themes + AppBootstrapContext) + Drawer + AppBar + content slot
│   │       ├── AppBar.tsx          # Centered LogoText title, SearchBar, LiveClock, LiveSyncBadge, Admin badge/actions, ThemeSwitcher
│   │       ├── Drawer.tsx          # Collapsible left sidebar with Motion animations
│   │       ├── Drawer.Config/
│   │       │   ├── DrawerHeader.tsx
│   │       │   ├── DrawerMenu.tsx  # Navigation to Master Board, AOI Programs, Admin/Management
│   │       │   └── DrawerFooter.tsx
│   │       ├── Components/         # DrawerMenuGroup, DrawerMenuFlat, LogoText, SearchBar (multi-page href nav)
│   │       └── assets/             # FujiLogo / Drawer icons from template
│   ├── components/                 # Shared UI components (matching template style)
│   │   ├── Loading.tsx
│   │   ├── Theme/
│   │   │   ├── ThemeSwitcher.tsx
│   │   │   └── type.ts
│   │   ├── common/
│   │   │   ├── KpiCard.tsx
│   │   │   ├── StatusBadge.tsx
│   │   │   ├── LiveClock.tsx
│   │   │   ├── LiveSyncBadge.tsx
│   │   │   └── AdminLoginModal.tsx
│   │   └── AppShell.tsx            # Wraps page content with ThemeProvider_mui + next-themes + BootstrapContext + LayoutDrawer
│   ├── views/                      # Feature pages following <Feature>/main/Page.tsx convention
│   │   ├── MasterBoard/
│   │   │   ├── main/Page.tsx
│   │   │   ├── components/
│   │   │   │   ├── ZoneShelfSelector.tsx
│   │   │   │   ├── MasterKpiRow.tsx
│   │   │   │   ├── BoardFilterBar.tsx
│   │   │   │   ├── BoardDataGrid.tsx        # MUI X DataGrid server-side pagination/sorting
│   │   │   │   ├── DefectMatrixSection.tsx  # Single-zone & All-Zones grouped Defect Matrix
│   │   │   │   ├── RackMapSection.tsx       # 50-shelf Magazine grids, pager, Add Magazine confirm
│   │   │   │   ├── BoardFormModal.tsx       # Add/Edit/Delete board + Defect panel (D / GD)
│   │   │   │   ├── ExportStationModal.tsx   # Multi-zone/sheet/period preview & XLSX/CSV download
│   │   │   │   ├── TopologyManagerModal.tsx # Admin Zone & Sheet CRUD + drag/button reorder
│   │   │   │   └── BackupManagerModal.tsx   # Admin Time-Machine snapshots, diff, restore, upload
│   │   │   └── hooks/
│   │   │       └── useMasterBoardState.ts   # URL query sync, fetch coordination, live sync
│   │   ├── Programs/
│   │   │   ├── main/Page.tsx
│   │   │   ├── components/
│   │   │   │   ├── ProgramKpiRow.tsx
│   │   │   │   ├── ProgramCommandBar.tsx    # Search, filters, saved view pills, active chips, density, page size, CSV export
│   │   │   │   ├── StageGuideCard.tsx
│   │   │   │   ├── ProgramsTable.tsx        # Sticky Product column + interactive 4-Stage Stepper + context menu + keyboard 1-4/Space/Enter
│   │   │   │   ├── OperatorModal.tsx        # Assign/switch/add/delete operator
│   │   │   │   ├── RemarkModal.tsx          # Replace native prompt() with clean DaisyUI/MUI modal
│   │   │   │   └── UndoToast.tsx            # Timed progress toast + Ctrl+Z audit revert
│   │   │   └── hooks/
│   │   │       └── useProgramsState.ts
│   │   └── Admin/
│   │       └── main/Page.tsx                # Dedicated Admin sign-in/sign-out & setup instructions
│   ├── context/
│   │   └── BootstrapContext.tsx             # Holds csrfToken, isAdmin, adminConfigured, topology, constants, refreshBootstrap()
│   ├── hooks/
│   │   └── useLiveSync.ts                   # 20s polling + visibilitychange + user-busy guard (paused when modal/input focused)
│   ├── types/
│   │   ├── bootstrap.ts
│   │   ├── topology.ts
│   │   ├── board.ts
│   │   ├── program.ts
│   │   └── backup.ts
│   └── utility/                             # Adopted from smf-vite-template-v2-main
│       ├── Service/API/
│       │   ├── apiClient.ts                 # Axios instance (relative base, withCredentials: true, CSRF + error normalization)
│       │   ├── bootstrapApi.ts
│       │   ├── boardsApi.ts
│       │   ├── programsApi.ts
│       │   ├── adminApi.ts
│       │   ├── topologyApi.ts
│       │   ├── backupApi.ts
│       │   └── exportApi.ts
│       └── Sweet_alert/                     # Template SweetAlert2 helpers adapted for AOI Thai/English confirmations & errors
├── api/                            # Existing PHP endpoints + api/bootstrap.php + api/export.php (import_*.php removed)
├── config/                         # Unchanged DB + Admin configs (PHP 7.x-compatible)
├── includes/                       # Shared PHP domain helpers (import-*.php, xlsx-reader.php, legacy page helpers removed)
├── docs/
└── tests/
```

---

## 6. UI/UX & Styling Adoption (`smf-vite-template-v2-main`)

- **Shell & Navigation**:
  - ใช้ `LayoutDrawer` (`Drawer` ด้านซ้ายพับขยายได้ + `AppBar` ด้านบน + `DrawerFooter` แสดงข้อความ Fujikura SmartFactory) เป็นโครงหน้าจอหลักทุกหน้า
  - **Drawer Menu**: จัดหมวดเมนูนำทางแบบแม่แบบ (`Master Board` -> `./index.html`, `AOI Program Tracker` -> `./programs.html`, และส่วน `Admin` -> เปิด Modal ล็อกอิน หรือเข้าหน้า `./admin.html`; เมื่อเป็น Admin แสดงทางลัดเปิด `จัดการโซนและ Shelf` และ `สำรอง/ย้อนข้อมูล` บน Master Board)
  - **AppBar**: แสดงชื่อหน้าด้วย `LogoText`, `SearchBar` (ค้นหาหน้า/เครื่องมือในระบบ), `LiveClock` (`Shift Day (08:00 - 20:00)`), `LiveSyncBadge` (สถานะ Sync + ปุ่ม Sync Now), ปุ่มสถานะ Admin, และ `ThemeSwitcher`
- **Theming & Components**:
  - ใช้ **DaisyUI v5** (`calm-day` default, `Dark-Purple`, `custom`, และ built-in themes) ผ่าน `next-themes` (`attribute="data-theme"`) ควบคู่กับ `themeUtils.ts` ที่อ่าน CSS variables (`--color-primary`, `--color-base-100`, ฯลฯ) แล้วแปลงเป็น Hex ส่งให้ **MUI `ThemeProvider`** แบบ real-time เมื่อสลับธีม
  - ตาราง Master Board ใช้ **MUI X DataGrid (`@mui/x-data-grid`)** (server-side pagination + custom cell badges สำหรับ Shelf, G/D/G+D, OTHER Bare/Bad Mark) โดยปรับตัวเลือก `Rows per page` ของหน้า Master Board เป็น `10 / 25 / 50 / 100` (default `10`) เพื่อให้สอดคล้องกับข้อจำกัดของ `@mui/x-data-grid` MIT (`pageSize <= 100`) ส่วนการดู/ส่งออกข้อมูลทั้งหมดเกิน 100 แถวยังคงทำได้ครบผ่าน Export Station (`api/export.php`)
  - **Sorting rule in `BoardDataGrid`:** รักษา business rule ของ `api/boards.php` ที่บังคับเรียงตามเวลาสร้าง (`created_at ASC, id ASC`) เมื่อเลือก `sheet === 'ALL'` (และ All Zones) โดยปิด header sorting ในมุมมอง `ALL` และปิด sorting ในคอลัมน์ `zone` / `mag_slot` ที่ backend ไม่รองรับ; เมื่อเลือกเฉพาะชีตใดชีตหนึ่งจึงอนุญาตให้ sort ตามคอลัมน์ใน `$allowedSort` (`code`, `shelf`, `product`, `side`, `board_type`, `status`, `pcs_status`) โดยมี default เป็น `shelf` (`ASC`)
  - ตาราง AOI Programs ใช้ตารางแบบ custom-styled React table บน Tailwind/DaisyUI token (เพื่อให้คอลัมน์ `Product Model` sticky ซ้าย และ `4-Stage Pipeline` interactive stepper พร้อมเส้นเชื่อม/hover tooltip/context menu/keyboard navigation ทำงานได้ลื่นและไม่ถูก override โดย grid cell padding ของ DataGrid — **Builder Call**)
  - Dialogs/Alerts ใช้ **DaisyUI Modal + SweetAlert2** (`utility/Sweet_alert/`) แทน Hyprland glass popup (`gm-overlay`) และแทน `window.prompt()` ในการแก้ไข Remark ของโปรแกรม
- **Offline Fonts**:
  - คง `@fontsource-variable/inter`, `@fontsource/bangers`, `@fontsource/luckiest-guy` สำหรับองค์ประกอบของ template และ import `@font-face` ของ **Prompt (400/500/600)** และ **JetBrains Mono (400/500/700)** จากไฟล์ `.woff2`/`.woff` ที่มีอยู่แล้วในโปรเจกต์เพื่อให้ภาษาไทยและรหัส Shelf/Number Code อ่านคมชัดแบบ offline

---

## 7. Import System Removal Scope

ลบระบบ Excel Batch Import ออกทั้งหมดดังนี้:
- **UI**: ไม่มีปุ่ม `Import Excel` ใน AppBar/Header, ไม่มีปุ่มลัดไปยัง Import ใน Export Station (`es-open-import-tpl-btn`, `es-open-import-upl-btn`), ไม่สร้าง component `ImportStation`
- **Files to delete**:
  - `api/import_template.php`, `api/import_preview.php`, `api/import_commit.php`
  - `includes/import-template.php`, `includes/import-validate.php`, `includes/xlsx-reader.php`
  - `components/import-station.php`, `assets/js/components/import-station.js`, `assets/css/components/import-station.css`
  - `tests/import-test.php`
- **Code cleanup**:
  - ลบ constants `IMPORT_*` ที่ไม่ถูกใช้งานแล้วออกจาก `config/database.php`
  - ลบเงื่อนไข redirect `import_template` ออกจากส่วน Export logic
  - **ต้องคง `includes/xlsx-writer.php` ไว้** เพราะ `api/export.php` (Export Station) ใช้งานอยู่

---

## 8. Backend PHP API Contract (PHP 7.x-Compatible)

คงโครงสร้าง `api/*.php` เดิมและเพิ่ม 2 endpoints ใหม่เพื่อให้ React ทำงานแบบ decoupled จาก PHP templates:

### 8.1 New: `GET api/bootstrap.php`
คืนค่า JSON เริ่มต้นแทนการฝัง `<script>` ใน PHP templates และเรียก `ensureMonthlyAutoSnapshot($pdo)` แบบ non-fatal (รักษาพฤติกรรมเดิมของ `includes/request.php`):
```json
{
  "success": true,
  "csrf": "<session csrf token>",
  "is_admin": false,
  "admin_configured": true,
  "admin_auth": {
    "mode": "ip_or_password",
    "ip_allowed": false,
    "ip_signed_out": false
  },
  "line_name": "Line AOI-01",
  "shift_label": "Shift Day (08:00 - 20:00)",
  "magazine_size": 50,
  "magazine_limit": 99,
  "rack_per_page": 6,
  "per_page": 10,
  "next_code": "AOI-P1-26-12-001",
  "topology": { "defaultZone": "General", "zoneOrder": [], "zones": {}, "sheets": {} },
  "constants": {
    "board_types": ["ES3261A", "Aluminum", "L67068"],
    "board_sides": ["F-Side", "B-Side"],
    "other_options": ["Bare", "Bad Mark"],
    "other_no_class": ["Bare", "Bad Mark"],
    "defect_labels": { "1": "WRONG COMP." },
    "sheet_dot_palette": {},
    "program_stages": {},
    "program_stage_status": {},
    "program_machines": ["OMRON (2D)", "YAMAHA (3D)", "TRI INNOVATION"],
    "program_sides": ["F-Side", "B-Side"]
  },
  "programs": {
    "owners": [],
    "operators": []
  }
}
```

> **Security note on `admin_auth`:** `api/bootstrap.php` และ `api/admin_auth.php` ส่งเฉพาะ `mode`, `ip_allowed` (boolean), และ `ip_signed_out` (boolean) เท่านั้น ห้ามเปิดเผย `allowed_ips` list หรือ `admin_password` กลับไปยังฝั่ง client และ `config/admin.php` ยังคงแก้ไขจากฝั่งเซิร์ฟเวอร์เท่านั้น (ไม่มี web config editor)

### 8.2 New: `GET api/export.php`
ย้าย logic จาก `includes/export.php` (ที่เดิมถูก `require` ผ่าน `index.php`) มาเป็น endpoint อิสระ:
- `GET api/export.php?export_preview=1&...` -> คืน JSON live telemetry (`total_boards`, `matrix_rows`, `cnt_g`, `cnt_d`, `cnt_gd`, `cnt_bare`, `cnt_bad_mark`, `years`, `months`, `zone_counts`, `sheet_counts`, `summary_text`) + เพิ่ม `years` / `zones` / `sheets` metadata จาก `topology()` ให้ Export Station ใช้เรนเดอร์ตัวเลือกได้ครบ
- `GET api/export.php?export=1&format=xlsx|csv&...` -> สตรีมไฟล์ `.xlsx` (ใช้ `includes/xlsx-writer.php`) หรือ `.csv` พร้อม `Content-Disposition` attachment

### 8.3 Existing PHP Endpoints Preserved
- **Master Board**: `api/boards.php`, `api/sheet_data.php`, `api/get.php`, `api/save.php`, `api/delete.php`, `api/magazine.php`
- **Programs**: `api/programs.php` (รวม `?export=1` CSV), `api/program_stage.php`, `api/program_bulk.php`, `api/program_undo.php`, `api/program_save.php`
- **Admin & Management**: `api/admin_auth.php`, `api/topology.php`, `api/backup.php`
  - **Admin IP / Sign-out behavior (`includes/admin-auth.php` + `api/admin_auth.php`)**: อัปเดต `adminStatus()` ให้เคารพ flag `$_SESSION['aoi_admin_ip_signed_out']` เมื่อผู้ดูแลกด Sign-out (ในโหมด `ip_or_password` จาก IP ที่อนุญาต จะออกจากสิทธิ์ Admin จริงใน session นั้น) และเพิ่ม `action=ip_login` ใน `api/admin_auth.php` เพื่อกลับเข้าสู่ระบบจาก IP ที่อนุญาตได้โดยไม่ต้องกรอกรหัสผ่าน โดยยังคงผ่านทุกกรณีของ `tests/admin-auth-test.php` (initial state ยัง auto-login ตามเดิม)
- **CSRF & Auth Synchronization in Axios**:
  - ทุก POST payload ส่ง `csrf` จาก `BootstrapContext` (และส่ง header `X-CSRF-Token` ใน endpoint ที่รองรับ)
  - หาก response มี `data.csrf` ใหม่ (เช่นหลัง login/logout ใน `api/admin_auth.php`) client ต้องอัปเดต `csrfToken` ใน context ทันที
  - หาก API คืน HTTP 401/403 (session หมดอายุ / CSRF token หมดอายุ) `apiClient` เรียก `api/bootstrap.php` เพื่อซิงก์สถานะหรือแจ้งเตือนให้ login ใหม่

---

## 9. Legacy PHP Cleanup & Test Impact

- **Legacy Frontend Files to Remove (after migration cutover)**:
  - `index.php`, `programs.php`, `admin.php` (ต้องเอา `index.php` ออกเพื่อให้ Apache `DirectoryIndex` เสิร์ฟ `index.html` ของ Astro)
  - `components/`, `includes/actions.php`, `includes/assets.php`, `includes/page-data.php`, `includes/request.php`, `includes/export.php` (หลังย้ายเข้า `api/export.php`), และ `assets/js/`, `assets/css/` เดิม (หลังย้าย fonts/icons เข้า `src/assets/` และ `public/`)
- **Tests Impact**:
  - `tests/period-filter-test.php` (บรรทัด 223) เปลี่ยนเป้าหมายจาก `index.php` ไปเป็น `api/export.php`
  - `tests/number-code-test.php` และ `tests/topology-test.php` ส่วนที่ยิง HTTP ขอ HTML จาก `index.php` / `admin.php` ต้องปรับให้อ้างอิง `api/bootstrap.php` / `api/*.php` (หรือปรับ scope เป็น API/DB verification + static HTML check)

---

## 10. Verification Criteria

1. **Static & Type Checks**: `npm run lint` และ `npx astro check` / `tsc --noEmit` ผ่าน 0 errors
2. **Offline Production Build**: `npm run build` สร้าง `dist/` และ sync มายัง root (`index.html`, `programs.html`, `admin.html`, `_astro/`) ได้สำเร็จโดยไม่ลบไฟล์ `api/`, `config/`, `includes/` และไม่สร้าง network dependency ภายนอก
3. **XAMPP Runtime Verification**:
   - เปิด `http://localhost/aoi-web-php/` ผ่าน XAMPP Apache (โดยไม่รัน Node.js) โหลด Master Board ได้สมบูรณ์, เปลี่ยนธีม DaisyUI/MUI ได้, CRUD บอร์ด + Defect + Magazine + Export `.xlsx`/`.csv` + Live Sync ทำงานถูกต้อง
   - เปิด `programs.html` ทดสอบ Filter, Saved Views, 4-Stage Stepper + Undo (`Ctrl+Z`), Assign Operator, Edit Remark, CSV Export
   - เปิด Admin Login (Modal และ `admin.html`), ทดสอบ Topology Manager (Create/Edit/Disable/Reorder) และ Backup Time-Machine (Create/Diff/Restore/Download/Upload)
   - ทดสอบ security: เข้าถึง `/src/`, `/config/`, `/includes/`, `/package.json` ผ่าน Apache ต้องถูกบล็อก (403/404) และไม่มี URL หรือ UI ของระบบ Import เหลืออยู่
4. **PHP Backend Tests**: รัน PHP test suite (`admin-auth-test.php`, `backup-test.php`, `period-filter-test.php`, `program-sync-test.php`, `program-stage-interactive-test.php`, `shelf-drag-reorder-test.php`, และ `number-code-test.php` / `topology-test.php` ที่อัปเดตแล้ว) ผ่านทั้งหมด

---

## 11. Decisions & Items Left to the Builder

### Calls Made in This Spec
- ใช้ **Astro `build.format: 'file'`** + post-build copy (`dist/` -> root) เพื่อหลีกเลี่ยงการใช้ `outDir: '.'` ล้างโฟลเดอร์ PHP และเพื่อให้ทำงานบน subpath ใดก็ได้ของ XAMPP โดยไม่ต้องตั้ง `mod_rewrite`
- **Commit built static outputs** (`index.html`, `programs.html`, `admin.html`, `_astro/`, `icon/`) ลงบน branch `Lab_Astro` (และ `.gitignore` เฉพาะ `dist/`, `node_modules/`, `.astro/`) เพื่อให้เครื่อง XAMPP โรงงานที่ไม่มี Node.js สามารถ `git pull` ไปรันใช้งานออฟไลน์ได้ทันที
- ใช้ **MUI X DataGrid (`@mui/x-data-grid`)** ตามแม่แบบในหน้า Master Board และปรับตัวเลือก `Rows per page` เป็น `10 / 25 / 50 / 100` (แทน `500 / ALL`) เพื่อไม่ให้ชนลิมิต 100 แถวของ MIT DataGrid ขณะที่ Export Station ยังส่งออกได้ครบทุกแถว; พร้อมปิดการ sort คอลัมน์ในมุมมอง `sheet === 'ALL'` และคอลัมน์ `zone` / `mag_slot` ให้ตรงกับ `api/boards.php`
- คงการตั้งค่า `config/admin.php` เป็นแบบแก้ไขฝั่งเซิร์ฟเวอร์ (read-only บนเว็บ), เปิดเผยเฉพาะ `mode`/`ip_allowed`/`ip_signed_out` ใน `api/bootstrap.php` และ `api/admin_auth.php`, พร้อมปรับ `adminStatus()` ให้เคารพ `$_SESSION['aoi_admin_ip_signed_out']` และเพิ่ม `action=ip_login` เพื่อให้ปุ่ม Sign-out บน IP ที่อนุญาตทำงานได้จริง
- ใช้โฟลเดอร์ `src/views/` สำหรับ React pages แทน `src/pages/` เพราะ Astro สงวน `src/pages/` ไว้สำหรับไฟล์ `.astro`
- ใช้ `<a href="./...">` multi-page navigation ใน `LayoutDrawer` แทน `react-router-dom` เพื่อให้สอดคล้องกับ Approach 1
- ใช้ React table แบบ custom-styled ด้วย DaisyUI/Tailwind tokens สำหรับ AOI Programs เพื่อรองรับ 4-Stage Interactive Stepper + sticky column
- แทนที่ `window.prompt()` ในการแก้ไข Remark บนหน้า Programs ด้วย React Modal มาตรฐานของระบบ

### Left to the Builder
- การแบ่งไฟล์ย่อยภายใน `src/views/*/components/` และ `src/utility/` ตามความเหมาะสมของ TypeScript
- รายละเอียด responsive breakpoints, animation timings (Motion), และ mapping ข้อมูล column ของ MUI X DataGrid
- การปรับ test assertions ที่เคยพึ่ง HTML ของ `index.php`/`admin.php` ใน `tests/` ให้ตรงกับ `api/bootstrap.php` และ `api/export.php`
