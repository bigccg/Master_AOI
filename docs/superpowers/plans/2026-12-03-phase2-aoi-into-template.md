# Phase 2: AOI (aoi-web-php) → master_aoi Template Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** master_aoi กลายเป็นแอป AOI: หน้าตัวอย่างของแม่แบบถูกลบ แล้วหน้า Master Board / AOI Programs / Administrator + backend PHP จาก `../aoi-web-php/` ย้ายเข้ามาโดยใช้โครงสร้างแม่แบบ (Astro 4.16, `PAGE_META` + `AppRoute`, `LayoutDrawer`, deploy scripts)

**Architecture:** แม่แบบเพิ่ม "ช่องเสียบ" ให้แอปใส่ provider และปุ่มใน AppBar ได้ (ไม่ฝังโค้ด AOI ในไฟล์ Layout) และให้หน้าเริ่มต้น render ที่ `/index.html` ตรงๆ; โค้ด AOI (types, API client, contexts, hooks, components, views) copy มาจาก aoi-web-php working tree แล้วแก้ import/รูปภาพให้เข้ากับแม่แบบ; backend PHP copy มาทั้งชุดวางที่ root ข้าง build output

**Tech Stack:** Astro 4.16.19, React 19, React Router 7, MUI 7 (+ x-data-grid), Tailwind 4 + daisyUI 5, Vitest 3 + jsdom + Testing Library, PHP 8 (PDO MySQL)

**Spec:** `docs/superpowers/specs/2026-12-03-aoi-react-migration-design.md` — section "Phase 2 (แก้ไข 2026-12-03)"

## Global Constraints

- ต้นทาง: `/home/fujikura/my-php-app/src/aoi-web-php/` **working tree** (รวมไฟล์ที่ยังไม่ commit) — **อ่านอย่างเดียว ห้ามแก้/ลบ/commit อะไรในนั้น**
- ใช้โครงสร้างแม่แบบ master_aoi เป็นหลัก: Astro **4.16.19** (ไม่ใช้ Astro 5 ของ aoi-web-php), `frontend/src/routes/pages.ts` (`PAGE_META`), `frontend/src/routes/config.tsx` (`AppRoute`), `[page].astro`, `LayoutDrawer`, `frontend/scripts/*` deploy, root `.htaccess`
- หน้า: `/index.html` = Master Board (หน้าแรก, ไม่ redirect), `/programs.html` = AOI Program Tracker, `/admin.html` = Administrator
- ไม่มี Excel Import Station; ไม่มี PWA (`sw.js`, `manifest.json` ห้ามเอามา)
- รูปภาพ import ด้วย `?url` (ลบการใช้ `assetSrc`)
- ห้ามโหลดอะไรจากอินเทอร์เน็ต; URL ทุกอย่างต้อง relative (ผ่าน `appUrl()` / `./_astro/`)
- ทดสอบห้ามเขียนข้อมูลลง DB จริง (`Master_AoI`) — ใช้เฉพาะ GET หรือ DB sandbox ที่ test PHP สร้างเอง
- commit message ลงท้ายด้วยบรรทัดว่าง + `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`

## Review Focus

1. **วางในโฟลเดอร์อื่น** → `api/*.php` ถูกเรียกผ่าน `appUrl()` (ไม่ใช่ `/api/...` absolute) — test ใน Task 2 (`apiClient` ใช้ `appUrl`)
2. **session ผู้ดูแลหมดอายุระหว่างใช้งาน (401/403)** → แจ้งผู้ใช้และเปิด AdminLoginModal ไม่ค้างเงียบ — test เดิมของ aoi-web-php ใน Task 2/4 ต้องผ่าน
3. **hard refresh `/programs.html` / `/admin.html`** → ได้หน้านั้น, title ถูก — routes test ใน Task 3
4. **เปิด `/` หรือ `/index.html`** → Master Board แสดงทันที URL ไม่เปลี่ยน — test ใน Task 3
5. **ไฟล์ PHP ภายใน** (`config/`, `includes/`, `scripts/`, `tests/`, `package.json`) เปิดจากเว็บไม่ได้ — curl 403 ใน Task 5

---

### Task 1: Backend PHP + Apache rules + dev proxy

**Files:**
- Copy from aoi-web-php → master_aoi root: `api/`, `config/`, `includes/`, `scripts/`, `tests/`, `docs/zone-sheet-manager.md` → `docs/`, `OFFLINE.md`, `start-offline.sh`, `start-offline.bat`, `index.php`, `programs.php`, `admin.php`, `favicon.ico`, `favicon.png`, และทุก `.htaccess` ภายในโฟลเดอร์เหล่านั้น
- Modify: root `.htaccess`, `frontend/astro.config.mjs`, `.gitignore` (ถ้าจำเป็น)

**Interfaces:**
- Produces: `api/*.php` ที่ root (ใช้ใน Task 2+): โดยเฉพาะ `api/bootstrap.php`, `api/boards.php`, `api/programs.php`, `api/admin_auth.php`

- [ ] **Step 1:** copy ไฟล์ตามรายการ (ไม่เอา `frontend/`, `dist/`, `_astro/`, `node_modules`, `*.zip`, `sw.js`, `manifest.json`, `data-store.json`, `index.html`/`programs.html`/`admin.html` ที่ root, `icon/`, `package*.json` ที่ root); `index.php` (shim) ต้องไม่ทำให้ Apache เลือกแทน `index.html` — ตรวจ `DirectoryIndex` ใน `.htaccess` ให้ `index.html` มาก่อน
- [ ] **Step 2: `.htaccess`** — คงของแม่แบบเป็นฐาน แล้วเพิ่มจากของ aoi-web-php: deny `package(-lock)?.json`, `tsconfig.json`, และนามสกุล `zip|tar|t?gz|7z|rar|bak|old|orig|swp|tmp|log|sql|sqlite|md|sh|bat|dist` (case-insensitive); โฟลเดอร์ `config/ includes/ scripts/ tests/` ต้อง 403 (ผ่าน `.htaccess` ของโฟลเดอร์ที่ copy มา หรือ rule ที่ root)
- [ ] **Step 3: dev proxy** — `PHP_TARGET` default `http://localhost:8080/master_aoi`; proxy `/api` และ `'^/[^/]+\\.php(\\?|$)'`; เพิ่ม `cookiePathRewrite: { '/master_aoi/': '/' }`
- [ ] **Step 4: PHP tests** — รันทุกไฟล์ใน `tests/*.php` ใน container: `docker exec php_app_web sh -c 'cd /var/www/html/master_aoi && for f in tests/*.php; do php "$f" || echo "FAIL $f"; done'` → ไม่มี FAIL (ถ้า test ใดต้องการ DB sandbox/สิทธิ์ที่ไม่มี ให้รายงานพร้อม output ห้ามแก้ test ให้ผ่านแบบหลอก); เปรียบเทียบผลกับการรันชุดเดียวกันใน `/var/www/html/aoi-web-php` (ผลต้องเหมือนกัน)
- [ ] **Step 5: curl** — `http://localhost:8080/master_aoi/api/bootstrap.php` → 200 JSON; `/master_aoi/config/database.php`, `/master_aoi/includes/admin-auth.php`, `/master_aoi/tests/topology-test.php`, `/master_aoi/OFFLINE.md` → 403/404 (ไม่ใช่ 200)
- [ ] **Step 6: Commit** — `feat: bring AOI PHP backend from aoi-web-php`

### Task 2: AOI shared frontend modules + test tooling

**Files:**
- Modify: `frontend/package.json` (devDeps: `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event` ถ้า test ใช้; คงเวอร์ชันที่ aoi-web-php ใช้), `frontend/vitest.config.ts` (environment `jsdom`, `setupFiles: ['./src/vitest.setup.ts']`, include `src/**/*.test.{ts,tsx}` + `scripts/**/*.test.mjs` เดิมยังต้องรัน — ใช้ `environmentMatchGlobs` หรือ per-file `// @vitest-environment node` ให้ scripts ใช้ node)
- Create (copy จาก aoi-web-php `frontend/src/` แล้วปรับ): `src/vitest.setup.ts`, `src/types/{backup,board,bootstrap,program,topology}.ts`, `src/utility/Service/API/{apiClient,adminApi,backupApi,boardsApi,bootstrapApi,exportApi,programsApi,topologyApi}.ts`, `src/utility/topologyHelpers.ts`, `src/utility/Sweet_alert/alerts.ts` (+ `Swal_custom.css` ของ aoi-web-php ถ้าต่างจากของแม่แบบ — รวมให้เหลือไฟล์เดียว), `src/hooks/useLiveSync.ts`, `src/context/{BootstrapContext,HeaderActionsContext}.tsx`, `src/components/common/{AdminLoginModal,KpiCard,StatusBadge}.tsx`, `src/components/PageTransition.{tsx,css}`, tests `src/utility/__tests__/{apiAndTopology,alerts}.test.ts`
- Delete: โฟลเดอร์ซ้ำ `src/utility/Service/API/Sweet_alert/` ของแม่แบบ **ถ้า** ไม่มีใคร import (grep ยืนยัน)

**Interfaces:**
- Consumes: `appUrl` (`src/utility/appBase.ts`)
- Produces: `BootstrapProvider`, `useBootstrap()`; `HeaderActionsProvider`, `useHeaderActions()`; `AdminLoginModal`; `PageTransition`, `PtPending` — ชื่อและ signature **ตามต้นฉบับ aoi-web-php ทุกตัว** (Task 3–4 อ้างชื่อเหล่านี้)

- [ ] **Step 1:** copy test ไฟล์ก่อน (`apiAndTopology.test.ts`, `alerts.test.ts`) → `npm test` → FAIL (module ไม่มี)
- [ ] **Step 2:** copy modules; แก้ import ที่ชี้ไฟล์ที่ไม่มีในแม่แบบ; ถ้า `apiClient` สร้าง URL เองให้ใช้ `appUrl()` ของแม่แบบ (ถ้า aoi-web-php มี `appBase.ts` ของตัวเองที่ต่าง ให้ใช้ของแม่แบบ); ลบการใช้ `assetSrc` (รูปใช้ `?url`)
- [ ] **Step 3:** `npm test` → PASS ทั้ง test ใหม่และ test เดิมของแม่แบบ (scripts/*, routes, appBase, themeStorage); `npm run check` 0 errors
- [ ] **Step 4: Commit** — `feat: add AOI shared modules (API, contexts, alerts, page transition)`

### Task 3: Template slots + default page at /index.html

**Files:**
- Modify: `frontend/src/Layout/LayoutDrawer/Layout.Drawer.tsx`, `.../AppBar.tsx`, `frontend/src/components/smf/SmfApp.tsx`, `frontend/src/routes/config.tsx`, `frontend/src/routes/pages.ts`, `frontend/src/routes/routes.test.ts`, `frontend/src/pages/index.astro`
- Test: `frontend/src/Layout/__tests__/LayoutSlots.test.tsx`

**Interfaces:**
- Produces: `LayoutDrawer({ children, basename, providers?: (children: ReactNode) => ReactNode, appBarActions?: ReactNode, overlay?: ReactNode })` — `providers` ห่อเนื้อหาภายใน Router (เพื่อให้ context ใช้ `useLocation` ได้) และห่อ AppBar ด้วย; `appBarActions` render ด้านขวาของ AppBar ก่อน `SearchBar`/`ThemeSwitcher`; `overlay` render นอก main (เช่น modal)
- Produces: `SmfApp` — route ที่ `isDefault` render **ที่** `/` และ `HOME_PATH` (ไม่ Navigate); route นั้นมี `path === HOME_PATH`; ใช้ `PageTransition`/`PtPending` แทน `<Loading/>`
- Produces: `pages.ts` — `export const HOME_TITLE: string` (title ของหน้าแรก ใช้ใน `index.astro` และ default route)
- Produces: `config.tsx` — `AppRoute` รองรับ `path === HOME_PATH` สำหรับ default route; `findRouteTitle("/")` และ `findRouteTitle("/index.html")` คืน title ของ default route

- [ ] **Step 1: tests**
  - `LayoutSlots.test.tsx`: render `LayoutDrawer` (basename "/") ด้วย `providers={(c) => <Ctx.Provider value="x">{c}</Ctx.Provider>}` แล้ว child ที่อ่าน `Ctx` ได้ "x"; `appBarActions={<button>adm</button>}` ปรากฏใน AppBar; `overlay={<div data-testid="ov"/>}` ปรากฏ
  - `routes.test.ts`: แก้ test "every spa route has a page file" ให้ยอมรับ default route ที่ path = `HOME_PATH` (มาจาก `index.astro`); เพิ่ม `findRouteTitle("/")` และ `findRouteTitle("/index.html")` = title ของ default route; คง test "default route is spa" และ "no PAGE_META entry is index"
- [ ] **Step 2:** รัน → FAIL
- [ ] **Step 3:** implement ตาม Interfaces (ใน task นี้ default route ของแม่แบบชั่วคราวยังเป็นหน้า Home ตัวอย่างที่ย้ายมาอยู่ที่ `HOME_PATH`); `index.astro` ส่ง `HOME_TITLE` ให้ `SmfLayout`
- [ ] **Step 4:** รัน → PASS; `npm run check` 0 errors; `npm run build` OK
- [ ] **Step 5: Commit** — `feat(template): layout slots and default page served at index.html`

### Task 4: AOI pages + menu; remove template demo pages

**Files:**
- Create (copy+ปรับ): `frontend/src/views/MasterBoard/**`, `frontend/src/views/Programs/**`, `frontend/src/views/Admin/**` (รวม `__tests__`), `frontend/src/Layout/__tests__/LayoutAndRoutes.test.tsx` ของ aoi-web-php (ปรับให้ตรงโครงแม่แบบ หรือรวมเข้ากับ `LayoutSlots.test.tsx` ถ้าซ้ำ)
- Create: `frontend/src/aoi/AoiShell.tsx` — export `aoiProviders(children: ReactNode): ReactNode` (`BootstrapProvider` > `HeaderActionsProvider`), `AoiAppBarActions` (สิ่งที่ AppBar ของ aoi-web-php แสดงจาก `useBootstrap`/`useHeaderActions`), `AoiOverlay` (`AdminLoginModal` ผูกกับ `useHeaderActions`)
- Modify: `frontend/src/routes/pages.ts` (`PAGE_META` = `programs` "AOI Program Tracker", `admin` "Administrator"; `HOME_TITLE` = "Master Board"), `frontend/src/routes/config.tsx` (Master Board `HOME_PATH` isDefault, AOI Programs `/programs.html`, Administrator `/admin.html`; กลุ่มเมนู "AOI Operations", "Administration"; `routes_External` = Instruction; ลบ routes ตัวอย่างทั้งหมด), `frontend/src/Layout/LayoutDrawer/Drawer.Config/DrawerMenu.tsx`, `frontend/src/components/smf/SmfApp.tsx` (ส่ง `providers`/`appBarActions`/`overlay` จาก `AoiShell`), `DrawerHeader`/`DrawerFooter` (ข้อความตาม aoi-web-php working tree), `frontend/src/layouts/SmfLayout.astro` (CSS ที่ views ต้องใช้; title ตาม `documentTitle` ของ aoi-web-php)
- Delete: `frontend/src/views/Home/`, icon ใน `src/assets/icon/menuDrawer/**` ที่ไม่มีใครใช้แล้ว, `react.svg` ที่ไม่ได้ใช้

**Interfaces:**
- Consumes: Task 2 modules, Task 3 `LayoutDrawer` slots + `HOME_TITLE`
- Produces: 3 หน้าใช้งานจริง

- [ ] **Step 1:** copy test ของ views (`MasterBoardCore`, `MasterBoardModals`, `ProgramsView`) → `npm test` → FAIL
- [ ] **Step 2:** copy views; แก้ import ให้ตรงโครงแม่แบบ; รูปเป็น `?url`; สิ่งที่ Layout ของ aoi-web-php ให้ (ปุ่ม admin, header actions) ทำงานผ่าน `AoiShell`
- [ ] **Step 3:** อัปเดต `pages.ts`/`config.tsx`/`DrawerMenu`; ลบของตัวอย่าง; `routes.test.ts` ผ่าน
- [ ] **Step 4:** `npm test` PASS ทั้งหมด; `npm run check` 0 errors; `npm run build` → `ls ../dist/*.html` = `admin.html index.html programs.html`; ไม่มี warning ใหม่
- [ ] **Step 5: Commit** — `feat: AOI Master Board, Programs and Admin pages on the template`

### Task 5: Deploy, verify against aoi-web-php, docs

**Files:**
- Modify: `README.md`, spec (บันทึกสิ่งที่ทำต่างจาก spec ถ้ามี)

- [ ] **Step 1:** `npm run deploy` → `OK 3 pages`; `ls ../*.html` เหลือแค่ `admin.html index.html programs.html` (หน้าตัวอย่างเก่าที่ root ถูก deploy-clean ลบ)
- [ ] **Step 2: curl matrix** ที่ `http://localhost:8080/master_aoi/`: 3 หน้า + ทุก asset ที่อ้าง → 200; `/` ได้ index.html; `index.php` → redirect ไป `index.html` หรือ 200; `api/bootstrap.php`, `api/boards.php?zone=ALL&limit=5`, `api/programs.php` → 200 JSON ที่ **keys เหมือน** `http://localhost:8080/aoi-web-php/` (เทียบด้วย `jq 'keys'` หรือ php -r); โฟลเดอร์ภายใน + `package.json` + `.md` → 403; check-dist ไม่มี external host
- [ ] **Step 3:** ทดลองย้ายโฟลเดอร์: copy deploy output + PHP ไป `/home/fujikura/my-php-app/src/aoi_tmpl_test/` → 3 หน้า 200 และ `api/bootstrap.php` 200 → **ลบ `aoi_tmpl_test/` ทิ้ง**
- [ ] **Step 4: README** — ชื่อแอป Master AOI; โครงสร้าง (frontend/ + PHP ที่ root); ติดตั้ง XAMPP + DB env (ยกจาก README/OFFLINE ของ aoi-web-php); `npm run dev` + `PHP_TARGET`; `npm run deploy`; test React + PHP; วิธีเพิ่มหน้า
- [ ] **Step 5: Commit** — `docs: Master AOI on the template — deploy and verify`
