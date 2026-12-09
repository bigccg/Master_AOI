# Design: AOI → React 100% บนแม่แบบ master_aoi (Astro + XAMPP)


## Context / ทำไม
- `master_aoi` คือแม่แบบ React (Drawer + AppBar + SearchBar + ThemeSwitcher, daisyUI) ปัจจุบันรันด้วย Vite + nginx/Docker
- ต้องการให้แม่แบบรันบน XAMPP ได้ด้วย Astro (static build) ตามแบบ `smt_machine_request`
- ระบบ `AOI/` (PHP 8 + MySQL, หน้าจอเป็น PHP template + JS ล้วน ~9.4k บรรทัด + CSS ~9k บรรทัด) จะถูกย้ายมาอยู่บนแม่แบบนี้ โดยหน้าจอเป็น React 100%

## Goals
1. แม่แบบ master_aoi เป็น Astro + React island เดียว (SmfApp-style) build เป็น `*.html` + `_astro/` วางใน htdocs ได้ ใช้งาน offline ได้
2. โปรเจกต์ใหม่ `src/aoi_react/` = แม่แบบ + backend PHP ของ AOI; ทุกหน้าจอเป็น React ใช้หน้าตาแม่แบบ (daisyUI)
3. ฟีเจอร์ครบเท่าของเดิม: ตารางบอร์ด, KPI, ตัวกรอง/ค้นหา, Defect Matrix, Rack Map/Magazine, ฟอร์มบอร์ด (เพิ่ม/แก้/ลบ), Import/Export Excel, Program Tracker, จัดการโซน/ชีต, Backup, ล็อกอินผู้ดูแล, live-sync

## Non-goals
- ไม่เขียน business logic ใหม่ในฝั่ง PHP (Number Code, GET_LOCK, validation, import all-or-nothing คงเดิม)
- ไม่ย้าย CSS glass-hyper / Font Awesome / tailwindcss.js ของ AOI มา
- ไม่แก้โฟลเดอร์ `AOI/` เดิม (ใช้เทียบและเป็นทางถอย)

## Anti-goals (ถือว่าล้มเหลวแม้ทำงานได้)
- กฎฝั่ง server ถูกย้ายไปเช็คแค่ฝั่ง React
- ระบบใช้ไม่ได้ระหว่างย้าย (ทุกช่วงต้องมีหน้าใช้งานได้ ใหม่หรือเก่า)
- ต้องพึ่งอินเทอร์เน็ต/CDN

## Approaches
| | ทาง | ข้อดี / ข้อเสีย |
|---|---|---|
| **เลือก** | **ย้ายทีละหน้า** — หน้าที่ยังไม่ย้ายเป็นลิงก์ `type:"php"` ไปหน้าเดิม | ใช้งานได้ตลอด เทียบได้ทีละหน้า / ช่วงกลางมีสองหน้าตา |
| ไม่เลือก | เขียนใหม่ทั้งหมดแล้วสลับครั้งเดียว | หน้าตาเดียวตั้งแต่วันแรก / เสี่ยงตกหล่นกฎเยอะ เห็นปัญหาช้า |

หน้าตา: ใช้ daisyUI ของแม่แบบ (ผู้ใช้เลือก "ก")

## Phase 1 — แปลงแม่แบบ master_aoi เป็น Astro
อ้างอิงไฟล์จาก `smt_machine_request/frontend/`:
- `astro.config.mjs` (output static, `build.format:'file'`, `assetsPrefix:'.'`, `modulePreload:false`, `renderBuiltUrl`, proxy `/api` ไป XAMPP, ปิด telemetry)
- `src/layouts/SmfLayout.astro` (เปลือก HTML + mount React island, ฟอนต์ local)
- `src/components/smf/SmfApp.tsx` (LayoutDrawer + Routes จาก config)
- `src/utility/appBase.ts` (`APP_BASE`, `appUrl()` — ย้ายโฟลเดอร์ได้)
- `package.json` script `deploy` (build → ตรวจ build → ลบ `*.html` ที่ root ที่ build ใหม่ไม่มี → copy `_astro/` + `_static/` ก่อน แล้วค่อย `*.html` ไป root → ล้าง `_astro` เก่ากว่า 14 วัน) — ทุกขั้นเป็น script Node (`scripts/*.mjs`) จึงรัน `npm run deploy` ได้ทุกที่ที่มี Node (Windows cmd, PowerShell, Git Bash, Linux)
- `.htaccess` (clean URL `.html`, deny dotfiles/.sql, cache headers)

การเปลี่ยนในแม่แบบ:
- ย้ายโค้ด React เข้า `frontend/src/` ; `Layout/LayoutDrawer/*` เก็บไว้ แต่ `LayoutDrawer` รับ `children` + `basename` และห่อ `ThemeProvider` + `BrowserRouter` (แบบตัวอย่าง) แทน `App.tsx`/`AppRoutes.tsx`
- `routes/config.tsx`: path แบบซ้อน `/smf-app-dashboard/...` → ไฟล์เรียบ เช่น `dashboard_smart.html`; เพิ่ม `type: "spa" | "php"` ให้เมนู; 1 route = 1 entry ใน `frontend/src/routes/pages.ts` (PAGE_META) — `[page].astro` สร้างไฟล์ `.html` ให้
- เวอร์ชัน: Astro 4.16 + `@astrojs/react` 4.4 ตามตัวอย่าง (config relative path พิสูจน์แล้วบน XAMPP); **คง Tailwind 4 + daisyUI 5 เดิม** ผ่าน `@tailwindcss/vite` เพราะธีม custom ใน `index.css` เป็น syntax v4/v5; MUI คงไว้ (DataGrid)
- แก้บั๊กที่เจอระหว่างทาง: import `@/assets/Icon` (case), `LogoText` `"flex]"`, AppBar match route แบบ exact
- ลบ Vite/nginx config ที่ไม่ใช้แล้ว (`Config.smf-app-dashboard/`, `index.html`, `main.tsx`) — `components/Layout.tsx` + `Navbar/` เก่าลบด้วย

## Phase 2 (แก้ไข 2026-12-03) — master_aoi กลายเป็นแอป AOI จาก `aoi-web-php`

> แทนที่แผนเดิม (สร้าง `src/aoi_react/` และเขียนหน้าใหม่จาก `AOI/`) เพราะพบว่า `../aoi-web-php/` มีหน้า AOI เป็น React อยู่แล้ว (Astro 5, โครงคล้ายแม่แบบแต่ต่างรายละเอียด)

**ผู้ใช้ตัดสินแล้ว**
- master_aoi **คือ** แอป AOI — ลบหน้าตัวอย่าง 16 หน้า + เมนู/ไอคอนตัวอย่างของแม่แบบ
- ต้นทาง = **working tree** ของ `../aoi-web-php/` (รวมงานที่ยังไม่ commit) — อ่านอย่างเดียว ห้ามแก้ `aoi-web-php`
- ใช้ **โครงสร้างแม่แบบ master_aoi เป็นหลัก** (ทาง ข): Astro 4.16, `pages.ts`/`PAGE_META` + `routes/config.tsx` (`AppRoute`), `[page].astro`, `LayoutDrawer`, สคริปต์ deploy/check-dist/deploy-clean, `.htaccess` ของ Phase 1 — หน้า AOI ถูกปรับให้เข้ากับโครงนี้ ไม่ใช่กลับกัน
- **ไม่มี** Excel Import Station (aoi-web-php ตัดออกโดยตั้งใจ)

**เลือกโดยผม (Claude)**
- ไม่เอา PWA (`sw.js`, `manifest.json`) — แม่แบบตัดออกแล้ว (scope ของ service worker เพี้ยนเมื่อย้ายโฟลเดอร์)
- หน้า: `index.html` = Master Board (หน้าแรก, ไม่ redirect — URL เดิมของผู้ใช้), `programs.html`, `admin.html`; ยกเลิก ruling `boards.html` เดิม — แม่แบบจึงต้องรองรับให้ route ที่ `isDefault` render ที่ `HOME_PATH` ตรงๆ (index.astro) แทน redirect
- เมนู Drawer: กลุ่ม "AOI Operations" (Master Board, AOI Programs) + "Administration" (Administrator) + ลิงก์ภายนอก Instruction — ตาม `AOI_NAV_GROUPS` ของ aoi-web-php แต่เขียนเป็น `AppRoute` ของแม่แบบ
- ของเฉพาะ AOI ที่ AppBar/Layout ต้องใช้ (`BootstrapContext`, `HeaderActionsContext`, ปุ่ม admin ใน AppBar, `AdminLoginModal`) ใส่ผ่าน slot ของ Layout (`providers`/`appBarActions`) ไม่ฝัง AOI ลงในไฟล์ Layout ของแม่แบบโดยตรง
- `PageTransition` (curtain loader) ของ aoi-web-php เอามาด้วย แทน `<Loading/>` เดิม
- รูปภาพ: ใช้ `?url` แบบแม่แบบ (ลบ `assetSrc`)
- backend: copy `api/`, `config/`, `includes/`, `scripts/`, `tests/`, `docs/zone-sheet-manager.md`, `OFFLINE.md`, `start-offline.*`, shim `index.php`/`programs.php`/`admin.php` (redirect → .html) จาก aoi-web-php; รวมกฎ `.htaccess` ของทั้งสอง (ใช้ของแม่แบบเป็นหลัก + deny `config/ includes/ scripts/ tests/` + `package*.json`, `tsconfig.json`)
- test ฝั่ง React: เอา vitest + jsdom + testing-library และ test ของ aoi-web-php มาด้วย (ปรับ import ให้ตรงโครงใหม่)
- dev proxy: `/api` และ `^/[^/]+\.php(\?|$)` → `PHP_TARGET` default `http://localhost:8080/master_aoi` + cookiePathRewrite `/master_aoi/` → `/`
- ฐานข้อมูล: ใช้ config เดิมของ aoi-web-php (DB `Master_AoI` ผ่าน env) ไม่แตะ schema

**Verification Phase 2**
- `npm test` (รวม test ที่ย้ายมา), `npm run check`, `npm run deploy` + check-dist ผ่าน
- PHP tests ใน `tests/*.php` ผ่านใน container `php_app_web`
- Docker Apache `http://localhost:8080/master_aoi/`: 3 หน้า 200, asset 200, `api/bootstrap.php` ตอบ JSON, โฟลเดอร์ภายใน 403
- เทียบพฤติกรรมกับ `http://localhost:8080/aoi-web-php/` บน DB เดียวกัน (อ่านอย่างเดียว — ห้ามเขียนข้อมูลจริงระหว่างทดสอบ ยกเว้นผู้ใช้อนุญาต)

## Phase 2b (แก้ไข 2026-12-04) — ต้นแบบคือ `AOI/` ไม่ใช่ `aoi-web-php`

> แทนที่ส่วน "Phase 2 (แก้ไข 2026-12-03)" ข้างบนเฉพาะเรื่องต้นทาง/หน้า/ตัวเทียบ — ผู้ใช้: "อย่าไปลอกของ aoi-web-php มานะเพราะอันนั้นมันพัง", "ต้นแบบที่ให้เอามาคืออันนี้ /home/fujikura/my-php-app/src/AOI/"

**ผู้ใช้ตัดสินแล้ว**
- ต้นแบบ = **working tree** ของ `../AOI/` (PHP render หน้า + `assets/js` + `api/`) — อ่านอย่างเดียว ห้ามแก้ `AOI`
- `aoi-web-php` **ห้ามใช้** เป็นต้นทาง ตัวอ้างอิง หรือเป้าหมายให้ "เหมือน" ในทุกกรณี
- คงโครงแม่แบบ (Astro 4.16, `PAGE_META`/`AppRoute`, `[page].astro`, `LayoutDrawer`, deploy scripts, `.htaccess`) แล้ว **เขียนหน้า React ใหม่** ตามพฤติกรรมและหน้าตาของ AOI — views/โมดูลที่มาจาก aoi-web-php ถูกแทนที่ทั้งหมด
- **ไม่มี** Excel Import Station (`import-station`, `api/import_*`, `includes/import-*`, `includes/xlsx-reader.php`)

**เลือกโดยผม (Claude)**
- หน้า: `index.html` = Master Board (เทียบ `AOI/index.php`), `programs.html` = AOI Program Tracker (`AOI/programs.php`), `admin.html` = ล็อกอิน/ออกผู้ดูแล (`AOI/admin.php`); Topology Manager + Backup Manager เป็น modal บน Master Board เฉพาะผู้ดูแล (เหมือน AOI)
- backend: ใช้ `api/` + `includes/` + `config/` + `tests/` + `scripts/` ของ AOI (ตัดส่วน Import) แทนชุดเดิม; คง `config/admin.local.php` (รหัสผ่านไม่อยู่ใน git) — JSON ที่ React ต้องใช้แต่ AOI ส่งผ่าน `window.*` ในหน้า PHP → `api/bootstrap.php` ใหม่ ที่ field ตรงกับ `components/layout/scripts.php` + `components/programs/scripts.php` ของ AOI; export → `api/export.php` ใหม่ ห่อ `includes/export.php` ของ AOI (ผลไฟล์เหมือน AOI)
- หน้าตา: ใช้ Tailwind v4/daisyUI ของแม่แบบ ไม่ใช้ `tailwindcss.js` (CDN build) ของ AOI; CSS เฉพาะ component ของ AOI (`assets/css/components/*`, `theme/*`) ยกมาเป็นไฟล์ CSS ใต้ `frontend/src/aoi/styles/` ได้; ฟอนต์/ไอคอน local เท่านั้น
- ตัวเทียบ: `http://localhost:8080/AOI/` (GET เท่านั้น) — JSON ของ endpoint ที่ใช้ร่วมกันต้องมีคีย์ตรงกัน; fixture ของ test ฝั่ง React จับจาก AOI
- test PHP ที่เขียนข้อมูลใช้ SQLite sandbox (AOI รองรับ driver sqlite แล้ว) ห้ามเขียน `Master_AoI`


**แก้ไข 2026-12-04 (ผู้ใช้, หลังเห็น Task 3):** "ทำไม UI ยังเป็นของเดิมอ่ะ ให้แปลงเป็น React ของ Layouts ปรับให้เป็น React 100% ส่วน Rack map หรือกราฟอื่นๆให้ใช้ Rechart" + เลือก "MUI + Tailwind + daisy และปรับ Service ให้มันเข้ากันได้อย่างลงตัวแบบไร้รอยต่อ"
- หน้าตา = แม่แบบ (MUI + Tailwind v4 + daisyUI ร่วมกัน) ไม่ยก CSS ของ AOI; AOI เป็นต้นแบบเฉพาะพฤติกรรม/ข้อมูล/ข้อความ
- Rack map + กราฟทั้งหมด = Recharts (rack map ทำด้วย Recharts ทั้งหมด คลิกช่องได้); การแสดง rack เหมือน AOI (ซ่อนใน All Size / All Zones)
- ไม่มีการ์ดนาฬิกา/ป้าย Live Sync ใน AppBar

**Verification Phase 2b**
- `npm test`, `npm run check`, `npm run deploy` + check-dist ผ่าน; `ls ../dist/*.html` = `admin.html index.html programs.html`
- PHP tests ของ AOI (ยกเว้น import) ผ่าน
- curl matrix `http://localhost:8080/master_aoi/`: 3 หน้า 200, asset 200, api JSON คีย์ตรงกับ `/AOI/`, โฟลเดอร์ภายใน 403; ย้ายชื่อโฟลเดอร์แล้วยังทำงาน
- ไม่มี request ออกอินเทอร์เน็ต; ไม่มีไฟล์/สตริงที่มาจาก aoi-web-php เหลือ (`grep -ri aoi-web-php` ใน src = 0 ยกเว้น docs ประวัติ)

## สิ่งที่ปล่อยให้ผู้สร้างตัดสินเอง
- การแตก component ภายในหน้า, state management (useState/useReducer/context — ไม่เพิ่ม lib ใหม่)
- ใช้ MUI DataGrid หรือ table daisyUI สำหรับตารางบอร์ด (ต้องรองรับ server paging/sort)
- ชื่อไฟล์/โฟลเดอร์ภายใน `components/aoi/`

## Verification
- แต่ละ phase: `npm run build` ผ่าน, `tsc --noEmit` ผ่าน
- วางใน XAMPP (`htdocs/aoi_react/`) เปิดทุกหน้า + hard refresh ทุกหน้า, ย้ายชื่อโฟลเดอร์แล้วยังทำงาน
- ฟีเจอร์: เทียบกับ `AOI/` เดิมบน DB เดียวกัน — เพิ่ม/แก้/ลบบอร์ด (Number Code ต่อเนื่อง), Add Magazine, Import (ผ่าน/ผิด/rollback), Export xlsx/csv, Program stage/undo, topology, backup, ล็อกอินผู้ดูแล (ผิด 5 ครั้งล็อก)
- PHP tests เดิมใน `tests/*.php` ยังผ่าน
- ตรวจไม่มี request ออกอินเทอร์เน็ต (DevTools Network)
