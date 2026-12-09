# Phase 1: master_aoi Template → Astro (XAMPP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** แปลงแม่แบบ master_aoi จาก Vite SPA เป็น Astro static build ที่วางใน XAMPP `htdocs/<folder>/` แล้วทุกหน้าเปิดและ hard refresh ได้ โดยหน้าตา (Drawer/AppBar/SearchBar/Theme) เหมือนเดิม

**Architecture:** Astro `output: 'static'` สร้างไฟล์ `<page>.html` ต่อหนึ่ง route; ทุกไฟล์ mount React island เดียว (`SmfApp`, `client:only="react"`) ซึ่งมี `LayoutDrawer` + React Router (`basename = APP_BASE` คำนวณจาก URL) ตามแบบ `smt_machine_request/frontend` ซอร์สทั้งหมดย้ายไป `frontend/`; `npm run deploy` copy ผล build มาไว้ที่ root ของโปรเจกต์ (root = document root ของ Apache ซึ่ง Phase 2 จะวาง PHP `api/` ไว้ข้างกัน)

**Tech Stack:** Astro 4.16.19, @astrojs/react 4.4.2, Vite 5, React 19, React Router 7, Tailwind 4 (`@tailwindcss/vite`) + daisyUI 5, MUI 7, motion, next-themes, Vitest

**Spec:** `docs/superpowers/specs/2026-12-03-aoi-react-migration-design.md` (Phase 1)

## Global Constraints

- อ้างอิงตัวอย่าง: `/home/fujikura/my-php-app/src/smt_machine_request/frontend/` — copy `astro.config.mjs` (ทั้ง `build`, `vite.build.modulePreload:false`, `vite.experimental.renderBuiltUrl`, telemetry off, `devToolbar` off) แล้วปรับเฉพาะที่ระบุ
- **เบี่ยงจาก spec (แจ้งผู้ใช้แล้ว):** คง Tailwind 4 + daisyUI 5 เดิม (ผ่าน `@tailwindcss/vite` ใน `vite.plugins`) แทน Tailwind 3/daisyUI 4 เพราะธีม custom ใน `src/index.css` เขียนด้วย syntax v4/v5 — การบังคับ relative path มาจาก Astro config ไม่ใช่ Tailwind
- ห้ามโหลดอะไรจากอินเทอร์เน็ต (ฟอนต์ใช้ `@fontsource*` ที่ bundle อยู่แล้ว)
- path ทุกหน้าเป็นไฟล์เรียบ: `/<name>.html` (`name` = `[a-z0-9_]+`); หน้าแรก `HOME_PATH = "/index.html"`
- ลิงก์ภายในแอปไปที่ `"/index.html"` ไม่ใช่ `"/"` (เหตุผลดูคอมเมนต์ใน `smt_machine_request/frontend/src/routes/config.tsx`)
- ไม่ใช้ PWA/service worker แล้ว (ลบ `vite-plugin-pwa`)
- env ฝั่ง client: เปลี่ยน `VITE_API_IP` → `PUBLIC_API_IP` (Astro เปิดเฉพาะ prefix `PUBLIC_`)

## Review Focus

1. **วางในโฟลเดอร์ชื่ออื่น** (`htdocs/foo/`) → ทุกหน้า, asset, รูปใน `_astro/` ยังโหลดได้ — pinned by `check-dist` (ห้าม `/_astro` แบบ absolute) ใน Task 3
2. **Hard refresh หน้าที่ไม่ใช่ index** → Apache ส่งไฟล์ `<name>.html` จริง และ AppBar แสดง Title ถูกหน้า — pinned by routes test "every spa route has a page file" ใน Task 2
3. **เปิด URL ที่ไม่มี `.html`** (`/dashboard_smart`) ทั้ง dev และ Apache → ได้หน้านั้น — Task 2 (alias route) + Task 3 (`.htaccess` rewrite)
4. **path ที่เป็น prefix ของกัน** (`/dashboard_smt.html` vs `/dashboard_smart.html`) → AppBar เลือก Title ตรงตัว — test "exact title match" ใน Task 2
5. **เปิดโฟลเดอร์เปล่า** (`/foo/` ไม่มี `index.html` ท้าย) → ไปหน้า default และ asset relative ไม่เพี้ยน — test `computeAppBase` "folder root" ใน Task 1

---

### Task 0: Branch

- [ ] **Step 1:** `git checkout -b feat/astro-template` (ตอนนี้อยู่บน `main`)

### Task 1: ย้ายไป `frontend/` + Astro toolchain + Layout shell

**Files:**
- Move (git mv): `src/`, `public/`, `package.json`, `package-lock.json`, `tsconfig.json`, `eslint.config.js`, `.env.local`, `.env.production` → `frontend/`
- Delete: `vite.config.ts`, `index.html`, `postcss.config.js`, `tsconfig.app.json`, `tsconfig.node.json`, `frontend/src/main.tsx`, `frontend/src/App.tsx`, `frontend/src/routes/AppRoutes.tsx`, `Config.smf-app-dashboard/`, `backup/`, `dev-dist/`, `frontend/src/components/Layout.tsx`, `frontend/src/components/Navbar/`, `frontend/src/components/ThemeSwitcher.tsx` (ซ้ำกับ `components/Theme/ThemeSwitcher.tsx` — grep ยืนยันว่าไม่มีใคร import ก่อนลบ)
- Create: `frontend/astro.config.mjs`, `frontend/src/env.d.ts`, `frontend/src/utility/appBase.ts`, `frontend/src/layouts/SmfLayout.astro`, `frontend/src/components/smf/SmfApp.tsx`, `frontend/src/pages/index.astro`, `frontend/vitest.config.ts`
- Modify: `frontend/package.json`, `frontend/tsconfig.json`, `frontend/src/Layout/LayoutDrawer/Layout.Drawer.tsx`, `frontend/src/utility/Service/API/Call.api.axios.format.tsx` (`import.meta.env.PUBLIC_API_IP`), `frontend/.env.*` (rename key), `.gitignore`
- Test: `frontend/src/utility/appBase.test.ts`

**Interfaces:**
- Produces: `computeAppBase(pathname: string): string`, `APP_BASE: string`, `appUrl(path: string): string` (`frontend/src/utility/appBase.ts`)
- Produces: `LayoutDrawer({ children?: ReactNode; basename?: string })` — ห่อ `ThemeProvider` (next-themes, `attribute="data-theme"`) + MUI `ThemeProvider` (ย้าย logic `createTheme` + `observeThemeChanges` จาก `App.tsx` เดิมมาไว้ที่นี่) + `BrowserRouter basename`; เนื้อในคง layout เดิม (`Drawer` + `AppBar` + พื้นที่ `children`)
- Produces: `SmfApp` (default export, `frontend/src/components/smf/SmfApp.tsx`) — Task นี้ render route เดียว `/`,`/index.html` → `<Home/>` ชั่วคราว; Task 2 เปลี่ยนเป็นอ่านจาก config

- [ ] **Step 1: เขียน test `appBase.test.ts`**

```ts
import { computeAppBase } from "./appBase";
test("folder root", () => expect(computeAppBase("/master_aoi/")).toBe("/master_aoi"));
test("page file", () => expect(computeAppBase("/master_aoi/dashboard_smart.html")).toBe("/master_aoi"));
test("nested folder", () => expect(computeAppBase("/a/b/index.html")).toBe("/a/b"));
test("dev server root", () => expect(computeAppBase("/index.html")).toBe(""));
```

- [ ] **Step 2: ตั้ง package.json** — scripts: `dev: astro dev`, `build: astro build`, `preview: astro preview`, `test: vitest run`, `check: astro check`; ลบ deps `vite`, `@vitejs/plugin-react`, `vite-plugin-pwa`, `@tailwindcss/postcss`, `autoprefixer`, `postcss`, `eslint-plugin-react-refresh`; เพิ่ม `astro@4.16.19`, `@astrojs/react@4.4.2`, `@astrojs/check`, `vitest`; คง `@tailwindcss/vite`, `tailwindcss@4`, `daisyui@5`; `npm install`

- [ ] **Step 3: รัน test** — `cd frontend && npx vitest run src/utility/appBase.test.ts` → FAIL (module ไม่มี)

- [ ] **Step 4: สร้าง `appBase.ts`** — `computeAppBase` = `pathname.replace(/\/[^/]*$/, "")`; `APP_BASE` = `typeof window === "undefined" ? "" : computeAppBase(window.location.pathname)`; `appUrl` เหมือนตัวอย่าง

- [ ] **Step 5: รัน test** → PASS 4 tests

- [ ] **Step 6: Astro config + shell**
  - `astro.config.mjs`: copy ตัวอย่าง; ไม่ใช้ `@astrojs/tailwind` แต่ใส่ `vite.plugins: [tailwindcss()]`; `vite.resolve.alias '@' → ./src`; proxy `/api` ไป `const PHP_TARGET = process.env.PHP_TARGET ?? 'http://localhost:8080/master_aoi'` (ไม่มี cookie rewrite/`/uploads`/`/vendor` ใน Phase 1)
  - `tsconfig.json`: เหมือนตัวอย่าง (`extends astro/tsconfigs/strict`, paths `@/*`, jsx react-jsx)
  - `env.d.ts`: เหมือนตัวอย่าง + `interface ImportMetaEnv { readonly PUBLIC_API_IP: string }`
  - `vitest.config.ts`: alias `@` → `./src`, environment `node`
  - `SmfLayout.astro`: `Props { title?: string }` default `"Smart Factory Dashboard"`; `<html lang="th">`, import `../index.css` + `../App.css`; favicon `assets/favicon.png` (copy `public/icon/FujiLogo.png` → `public/assets/favicon.png`); body `<SmfApp client:only="react" />`; ไม่ต้องมี curtain loader ของตัวอย่าง
  - `pages/index.astro`: `<SmfLayout />`
  - `.gitignore`: เพิ่ม `/dist`, `/_astro/`, `/*.html`, `frontend/.astro`

- [ ] **Step 7: Build** — `cd frontend && npm run build` → สำเร็จ, มี `../dist/index.html` ที่อ้าง `./_astro/…`; `npm run check` ไม่มี error

- [ ] **Step 8: Dev smoke** — `npm run dev` เปิด `http://localhost:4321/` → Drawer, AppBar, ThemeSwitcher เปลี่ยนธีมได้ (MUI สีตามธีม)

- [ ] **Step 9: Commit** — `git add -A && git commit -m "build: move template to Astro static build under frontend/"`

### Task 2: Route config แบบไฟล์เรียบ + หน้าอัตโนมัติ + เมนู spa/php

**Files:**
- Create: `frontend/src/routes/pages.ts`, `frontend/src/pages/[page].astro`, `frontend/src/routes/routes.test.ts`
- Modify: `frontend/src/routes/config.tsx`, `frontend/src/components/smf/SmfApp.tsx`, `frontend/src/Layout/LayoutDrawer/AppBar.tsx`, `.../Components/DrawerMenuGroup.tsx`, `.../Components/DrawerMenuFlat.tsx`, `.../Components/Other/SearchBar.tsx`, `.../Components/Other/LogoText.tsx`, `.../Drawer.Config/DrawerMenu.tsx`, `.../Drawer.tsx`

**Interfaces:**
- Produces (`pages.ts`, ไม่มี React เพื่อให้ `getStaticPaths` import ได้): `export const PAGE_META: readonly { file: string; title: string }[]` — `file` ไม่มี `.html`, ไม่รวม `index`
- Produces (`config.tsx`): `type NavType = "spa" | "php"`; `AppRoute` เดิม + `type?: NavType` (default `"spa"`); `HOME_PATH = "/index.html"`; `routes`, `routes_general`, `routes_prd`, `routes_flat`, `routes_External`, `allRoutes` ชื่อเดิม; `pagePath(file: string): string` → `"/" + file + ".html"`; `findRouteTitle(pathname: string): string | undefined`
- Consumes: `appUrl` (Task 1)

- [ ] **Step 1: เขียน `routes.test.ts`**

```ts
import { allRoutes, findRouteTitle, HOME_PATH } from "./config";
import { PAGE_META } from "./pages";
test("paths are flat .html files", () =>
  allRoutes.forEach((r) => expect(r.path).toMatch(/^\/[a-z0-9_]+\.html$/)));
test("paths unique", () =>
  expect(new Set(allRoutes.map((r) => r.path)).size).toBe(allRoutes.length));
test("every spa route has a page file", () => {
  const files = new Set(PAGE_META.map((p) => `/${p.file}.html`));
  allRoutes.filter((r) => (r.type ?? "spa") === "spa").forEach((r) => expect(files.has(r.path)).toBe(true));
});
test("exactly one default", () => expect(allRoutes.filter((r) => r.isDefault)).toHaveLength(1));
test("exact title match", () => {
  const smt = allRoutes.find((r) => r.path === "/dashboard_smt.html")!;
  expect(findRouteTitle("/dashboard_smt.html")).toBe(smt.Title);
  expect(findRouteTitle("/dashboard_smart.html")).not.toBe(smt.Title);
  expect(findRouteTitle("/dashboard_smt")).toBe(smt.Title); // dev ไม่มี .html
  expect(findRouteTitle(HOME_PATH)).toBeUndefined();
});
```

- [ ] **Step 2: รัน** `npx vitest run src/routes` → FAIL

- [ ] **Step 3: แปลง config** — path เดิม `${BASE}/dashboard/smart` → `pagePath("dashboard_smart")` (กฎ: ตัด `${BASE}/`, `/`→`_`, `-`→`_`, lower-case; `InternalAPP` → `internal_app`); ลบ `BASE`; `PAGE_META` ใน `pages.ts` มีทุก file + Title เดิม และ config อ่าน Title จาก `PAGE_META` (ไม่เขียนซ้ำ); `findRouteTitle` เทียบ `path === pathname` หรือ `path === pathname + ".html"`

- [ ] **Step 4: รัน** → PASS 5 tests

- [ ] **Step 5: `[page].astro`** — `getStaticPaths = () => PAGE_META.map((p) => ({ params: { page: p.file }, props: { title: p.title } }))`; render `<SmfLayout title={Astro.props.title} />`

- [ ] **Step 6: SmfApp** — เหมือนตัวอย่าง: `/`, `HOME_PATH` → `<Navigate to={defaultRoute.path} replace/>`; route spa ทุกตัว → `<Route>`; alias ไม่มี `.html` → Navigate; `*` → HOME_PATH; `<Suspense fallback={<Loading/>}>`

- [ ] **Step 7: เมนู/AppBar**
  - `DrawerMenuGroup`/`DrawerMenuFlat`: `type === "php"` → `<a href={appUrl(path.slice(1))}>` แทน `<Link>`; ลบ state `currentPath` + useEffect ใช้ `location.pathname` ตรง
  - `AppBar`: `findRouteTitle(location.pathname) ?? "Smart Factory Dashboard"`
  - `SearchBar`: spa → `navigate(path)`, php → `window.location.href = appUrl(path.slice(1))`, external → `window.open`
  - `DrawerMenu.tsx:15` `@/assets/Icon/` → `@/assets/icon/`; `LogoText` `"flex]"` → `"flex"`; `Drawer.tsx` ถอด `AnimatePresence` ที่ไม่มีผล

- [ ] **Step 8: Build + ตรวจ** — `npm run build` → `ls ../dist/*.html | wc -l` = `PAGE_META.length + 1`; `npm test` PASS; dev: คลิกทุกเมนู URL เป็น `/<name>.html`, refresh แล้วอยู่หน้าเดิม, AppBar Title ถูก

- [ ] **Step 9: Commit** — `git add -A && git commit -m "feat: flat .html routes generated from route config"`

### Task 3: Deploy สู่ root + Apache + ตรวจผล build

**Files:**
- Create: `.htaccess` (root), `frontend/.htaccess`, `docs/.htaccess`, `frontend/scripts/check-dist.mjs`
- Modify: `frontend/package.json` (scripts `deploy`, `check:dist`), `README.md`

**Interfaces:**
- Consumes: ผล build ใน `dist/` (Task 1–2)

- [ ] **Step 1: เขียน `check-dist.mjs`** — รับ path (default `../dist`); อ่านทุก `*.html` และ `_astro/*.{js,css}`; exit 1 พร้อมชื่อไฟล์ถ้าเจอ: `src="/_astro` หรือ `href="/_astro`, `"/_astro/` ใน js, `_astro/_astro/`, หรือ `<script`/`<link` ที่ `src`/`href` ขึ้นต้น `http://`, `https://`, `//`; ผ่านแล้วพิมพ์ `OK <n> pages` exit 0

- [ ] **Step 2: รัน** `node scripts/check-dist.mjs ../dist` → `OK` (ถ้า FAIL แก้ astro config จนผ่าน)

- [ ] **Step 3: scripts**
  - `check:dist`: `node scripts/check-dist.mjs ../dist`
  - `deploy`: `astro build && node scripts/check-dist.mjs ../dist && mkdir -p ../_astro && cp -r ../dist/* ../ && find ../_astro -type f -mtime +14 -delete`

- [ ] **Step 4: `.htaccess`**
  - root: copy `smt_machine_request/.htaccess` (DirectoryIndex, deny dotfiles + `.sql`, rewrite: ไม่แตะ `.php`/`api/`, ส่งไฟล์จริง, `/<name>` → `<name>.html`, cache headers) + `<FilesMatch "\.(md|log|zip)$"> Require all denied </FilesMatch>`
  - `frontend/.htaccess`, `docs/.htaccess`: `Require all denied`

- [ ] **Step 5: XAMPP verify** — `npm run deploy`; วางโปรเจกต์ใน `htdocs/master_aoi/` และ `htdocs/tmpl_test/` (หรือ container `php_app_web` `/var/www/html/…` ถ้าไม่มี XAMPP — ระบุในรายงานว่าใช้ตัวไหน):
  - `/master_aoi/` → ไปหน้า default; คลิกทุกเมนู; hard refresh ทุกหน้า; `/master_aoi/dashboard_smart` ได้หน้าเดิม
  - ทำซ้ำที่ `/tmpl_test/` ผลเหมือนกัน
  - `/master_aoi/frontend/package.json`, `/master_aoi/docs/…` → 403
  - DevTools Network: ไม่มี request ออกนอก host, ไม่มี 404

- [ ] **Step 6: README** — แทนส่วน Vite/Docker เดิม: โครงสร้าง (`frontend/` = ซอร์ส, root = htdocs), `npm install`/`dev`/`deploy`/`test`, วิธีเพิ่มหน้า (`pages.ts` + route ใน `config.tsx`), `type: "php"` สำหรับหน้า PHP เดิม, `PHP_TARGET` สำหรับ dev proxy

- [ ] **Step 7: Commit** — `git add -A && git commit -m "feat: XAMPP deploy with relative-path check and Apache rules"`

---

Phase 2 (`aoi_react` + ย้ายหน้า Programs/Boards/Admin) จะเขียนเป็นแผนแยกหลัง Phase 1 ผ่าน เพราะต้องอิงโครงที่ได้จริงจาก Phase 1
