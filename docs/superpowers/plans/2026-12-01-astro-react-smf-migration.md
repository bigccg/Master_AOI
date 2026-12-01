# Master_AOI React + Astro (SMF Template) Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** แปลงฝั่งหน้าบ้านของระบบ Master_AOI ทั้งหมดเป็น React 19 + TypeScript ด้วยโครงสร้างและ UI/UX จาก `smf-vite-template-v2-main` โดยใช้ Astro 5 (`output: 'static'`) เป็นตัวกลางตามแบบอย่าง `smt_machine_request` รันบน XAMPP Apache + PHP 7.x+ + MySQL (`Master_AoI`) พร้อมนำระบบ Excel Import ออกทั้งหมด

**Architecture:** แยกซอร์สฝั่งหน้าบ้านไว้ใน `frontend/` (ป้องกันด้วย `frontend/.htaccess` `Require all denied`) แล้ว build แบบ static (`build.format: 'file'`, `assetsPrefix: '.'`, `experimental.renderBuiltUrl`) ออกไปยัง `dist/` และคัดลอกลง root (`index.html`, `programs.html`, `admin.html`, `_astro/`) ให้ Apache เสิร์ฟตรงๆ โดยตั้ง `DirectoryIndex index.html index.php` และเปลี่ยน `.php` เดิมเป็น 302 redirect shims; ภายใน React ใช้ `SmfApp` (`BrowserRouter` + `APP_BASE`) หุ้มด้วย `LayoutDrawer` + DaisyUI v5 + MUI v7 Theme sync และเชื่อมกับ PHP JSON APIs (`api/*.php`, `api/bootstrap.php`, `api/export.php`)

**Tech Stack:** Astro 5.18 (`output: 'static'`), React 19, TypeScript (strict), React Router DOM 7, Tailwind CSS 4 (`@tailwindcss/vite`), DaisyUI 5 (`next-themes` + `culori`), MUI v7 + MUI X DataGrid v8 (MIT), Lucide React, Motion, Axios, SweetAlert2, Vitest, PHP 7.x/8.x PDO MySQL

**Spec:** [2026-12-01-astro-react-smf-migration-design.md](file:///home/fujikura/my-php-app/src/aoi-web-php/docs/superpowers/specs/2026-12-01-astro-react-smf-migration-design.md)

## Global Constraints

- **No Node.js at runtime:** Production on XAMPP runs Apache + PHP + MySQL (`Master_AoI`) only; built static HTML (`index.html`, `programs.html`, `admin.html`) and `_astro/` assets must be deployed to repo root and committed on branch `Lab_Astro`.
- **100% Offline-capable:** Zero external CDNs (`fonts.googleapis.com`, `unpkg`, `jsdelivr`); disable Astro telemetry (`ASTRO_TELEMETRY_DISABLED=1`) and devToolbar (`devToolbar: { enabled: false }`); bundle `@fontsource*` + local `Prompt` and `JetBrains Mono` fonts.
- **Arbitrary XAMPP subpath & no `mod_rewrite` dependency:** Astro `build.format: 'file'`, `assetsPrefix: '.'`, `vite.build.modulePreload: false`, `experimental.renderBuiltUrl`, and runtime `APP_BASE` resolution so app works under `/aoi-web-php/`, `/`, or any folder name.
- **PHP 7.x compatibility:** Any PHP files created or modified (`api/bootstrap.php`, `api/export.php`, `api/admin_auth.php`, `includes/admin-auth.php`) must avoid PHP 8-only syntax (`match`, `?->`, non-capturing `catch`, `str_contains` without `config/database.php` polyfill).
- **MUI X DataGrid MIT limit & sorting rules:** Master Board DataGrid `pageSize` options are strictly `10 / 25 / 50 / 100` (never > 100); column sorting is disabled when `sheet === 'ALL'` (preserves `created_at ASC, id ASC` in `api/boards.php`) and disabled on `zone` / `mag_slot` columns.
- **Import system completely removed, Export preserved:** Delete all `import_*` UI/API/helper/test files; retain `includes/xlsx-writer.php` and `api/export.php` for full Export Station (`.xlsx` & `.csv`).
- **Security parity:** Keep `config/admin.php` read-only from web; expose only `{ mode, ip_allowed, ip_signed_out }` booleans/enum in `admin_auth` JSON; keep CSRF (`csrf()` / `hash_equals`), `requireAdminJson()`, and `.htaccess` protections (`frontend/`, `config/`, `includes/`, `docs/`, `scripts/`, `tests/`, dotfiles, `.sql`, `package*.json`).

## Review Focus

1. **XAMPP Cookie & Session Path Mismatch during `astro dev` vs Apache Subpath:** PHP session cookie (`PHPSESSID`) issued under `/aoi-web-php/` won't be sent by browser on `localhost:4321` unless Vite proxy rewrites cookie path (`cookiePathRewrite`) and Axios sends `credentials: true` (`withCredentials: true`). Pin with `apiClient` CSRF/credential test + live dev proxy config verification.
2. **DaisyUI v5 CSS Variables vs `Drawer.css` (`oklch(var(--b3))`):** `smt_machine_request` uses DaisyUI v4 `--b3`/`--p` syntax which silently fails (transparent backgrounds/borders) under DaisyUI v5 (`--color-base-300`/`--color-primary`). Pin with CSS verification test checking `Drawer.css` contains `--color-base-300` and zero `--b3`/`--p` tokens.
3. **Stale CSRF Token after Admin Login/Logout (`session_regenerate_id`):** `api/admin_auth.php` and `adminSignIn`/`adminSignOut` rotate session state and return `{ csrf }`. If Axios or `BootstrapContext` fails to replace `csrfToken` after login/logout or on 403 retry, subsequent saves/deletes fail with 403. Pin with `apiClient` + `BootstrapContext` CSRF rotation test and PHP `tests/bootstrap-export-api-test.php`.
4. **MUI `ThemeProvider` Crash or Invalid Hex when `themeUtils.ts` Reads DaisyUI v5 `oklch()` Variables:** If `themeUtils.ts` returns `null`/empty before CSS mounts or on an unknown DaisyUI theme, `createTheme({ palette: { primary: { main: ... } } })` throws if given non-CSS color strings. Pin with `themeUtils` fallback/hex conversion unit test.
5. **Apache `DirectoryIndex` + Legacy `.php` Bookmark Priority:** If `index.php` still serves the old PHP page or `DirectoryIndex` prefers `index.php` without a shim, visiting `/aoi-web-php/` loads old UI instead of Astro `index.html`. Pin with `.htaccess` `DirectoryIndex index.html index.php` + HTTP check verifying `/`, `/index.php`, `/programs.php`, `/admin.php` serve/redirect to Astro `.html` pages.

---

## File Structure Map

- **PHP Backend & Config (`api/`, `includes/`, `config/`, `.htaccess`, root shims):**
  - Remove Import system: `api/import_template.php`, `api/import_preview.php`, `api/import_commit.php`, `includes/import-template.php`, `includes/import-validate.php`, `includes/xlsx-reader.php`, `components/import-station.php`, `assets/js/components/import-station.js`, `assets/css/components/import-station.css`, `tests/import-test.php`
  - Modify: `config/database.php` (remove unused `IMPORT_*` constants), `includes/admin-auth.php` (`adminStatus()` respects `$_SESSION['aoi_admin_ip_signed_out']`; `adminSignIn()` clears it), `api/admin_auth.php` (add `action=ip_login` + `admin_auth` metadata)
  - Create: `api/bootstrap.php`, `api/export.php`
  - Replace on cutover: `.htaccess`, `index.php`, `programs.php`, `admin.php` (302 shims); Remove legacy PHP frontend folders (`components/`, `includes/actions.php`, `includes/assets.php`, `includes/page-data.php`, `includes/request.php`, `includes/export.php`, `assets/js/`, `assets/css/`, `assets/fonts/`, `assets/webfonts/`, `assets/icons/`)
- **Astro + React Frontend (`frontend/`):**
  - Root delegate: `package.json`, `.gitignore`
  - Astro/Vite/TS config: `frontend/.htaccess`, `frontend/package.json`, `frontend/astro.config.mjs`, `frontend/tsconfig.json`, `frontend/eslint.config.js`, `frontend/vitest.config.ts`
  - Static assets: `frontend/public/` (icons, favicon), `frontend/src/assets/` (Fuji & menu icons, `Prompt` + `JetBrains Mono` local fonts)
  - Core shell: `frontend/src/layouts/SmfLayout.astro`, `frontend/src/pages/{index,programs,admin}.astro`, `frontend/src/index.css`, `frontend/src/themeUtils.ts`, `frontend/src/routes/config.tsx`, `frontend/src/components/SmfApp.tsx`, `frontend/src/components/PageTransition.tsx`, `frontend/src/components/Loading.tsx`, `frontend/src/components/Theme/*`, `frontend/src/Layout/LayoutDrawer/*`
  - Shared state & services: `frontend/src/types/*`, `frontend/src/utility/appBase.ts`, `frontend/src/utility/Service/API/*`, `frontend/src/utility/Sweet_alert/*`, `frontend/src/context/BootstrapContext.tsx`, `frontend/src/hooks/useLiveSync.ts`, `frontend/src/components/common/*`
  - Feature Views: `frontend/src/views/MasterBoard/**`, `frontend/src/views/Programs/**`, `frontend/src/views/Admin/**`
- **Tests (`tests/`, `frontend/src/**/__tests__/`):**
  - PHP: `tests/bootstrap-export-api-test.php` (new), updated `tests/period-filter-test.php`, `tests/number-code-test.php`, `tests/topology-test.php`, existing `tests/admin-auth-test.php`, `tests/backup-test.php`, `tests/program-sync-test.php`, `tests/program-stage-interactive-test.php`, `tests/shelf-drag-reorder-test.php`
  - Frontend (Vitest + Testing Library): unit & component tests per task

---

### Task 1: Remove Excel Import System & Preserve Export Writer

**Files:**
- Delete: `api/import_template.php`, `api/import_preview.php`, `api/import_commit.php`, `includes/import-template.php`, `includes/import-validate.php`, `includes/xlsx-reader.php`, `components/import-station.php`, `assets/js/components/import-station.js`, `assets/css/components/import-station.css`, `tests/import-test.php`
- Modify: `config/database.php:135-161`, `includes/export.php:13-16`, `includes/assets.php:31,60`, `components/layout/app-header.php:93-95`, `components/export-station.php:340-355`, `index.php:70`
- Test: `tests/import-removal-test.php`

**Interfaces:**
- Preserves: `buildMasterBoardsSheet()`, `buildDefectMatrixSheet()`, `buildXlsxWorkbookBytes()` in `includes/xlsx-writer.php`

- [ ] **Step 1: Write failing test `tests/import-removal-test.php`**

Assert that:
1. None of the deleted import files exist (`api/import_*.php`, `includes/import-*.php`, `includes/xlsx-reader.php`, `components/import-station.php`, `assets/js/components/import-station.js`, `assets/css/components/import-station.css`, `tests/import-test.php`).
2. `config/database.php` defines zero `IMPORT_*` constants.
3. `includes/xlsx-writer.php` still builds valid ZIP-prefixed (`PK\x03\x04`) `.xlsx` bytes via `buildXlsxWorkbookBytes([buildMasterBoardsSheet([], 'test')])`.

- [ ] **Step 2: Run test to verify it fails**

Run: `php tests/import-removal-test.php`
Expected: FAIL reporting existing import files and `IMPORT_*` constants.

- [ ] **Step 3: Delete import files and remove import references**

Delete the 10 import files listed above, remove lines 135-160 (`IMPORT_*` constants) from `config/database.php`, remove lines 13-16 (`import_template` branch) from `includes/export.php`, and remove the UI/asset references in `includes/assets.php`, `components/layout/app-header.php`, `components/export-station.php`, and `index.php`.

- [ ] **Step 4: Run tests to verify pass**

Run: `php tests/import-removal-test.php && php tests/admin-auth-test.php && docker exec php_app_web php /var/www/html/aoi-web-php/tests/backup-test.php`
Expected: PASS on all 3 scripts (0 failures).

- [ ] **Step 5: Commit**

```bash
git add -A api/ includes/ components/ assets/ config/database.php index.php tests/
git commit -m "chore: remove Excel import system while preserving xlsx-writer export"
```
*(Wait: note that `config/database.php`, `includes/admin-auth.php`, `includes/programs-data.php`, `includes/topology-manager.php`, `includes/xlsx-writer.php`, `scripts/check-duplicate-codes.php`, `.gitignore` had pre-existing XAMPP/PHP7 edits on `Lab_Astro`; stage only import-removal files explicitly rather than `git add -A` so Task 1 stays scoped, OR stage `config/database.php` clean.)*

---

### Task 2: Add `api/bootstrap.php`, `api/export.php`, and Admin IP Sign-out Support

**Files:**
- Create: `api/bootstrap.php`, `api/export.php`
- Modify: `includes/admin-auth.php:188-221,309-317`, `api/admin_auth.php:21-29,61-127`
- Modify: `tests/period-filter-test.php:223`
- Test: `tests/bootstrap-export-api-test.php`

**Interfaces:**
- `GET api/bootstrap.php` -> `{ success: true, csrf: string, is_admin: bool, admin_configured: bool, admin_auth: { mode: string, ip_allowed: bool, ip_signed_out: bool }, line_name: string, shift_label: string, magazine_size: int, magazine_limit: int, rack_per_page: int, per_page: int, next_code: string, topology: array, constants: array, programs: { owners: string[], operators: string[] } }`
- `GET api/export.php?export_preview=1&...` -> JSON telemetry + `zones` / `sheets` metadata
- `GET api/export.php?export=1&format=xlsx|csv&...` -> `.xlsx` or `.csv` attachment
- `POST api/admin_auth.php { action: 'ip_login', csrf: string }` -> `{ success: bool, is_admin: bool, admin_auth: {...}, csrf: string }`

- [ ] **Step 1: Write failing test `tests/bootstrap-export-api-test.php`**

Write PHP test covering:
1. `GET api/bootstrap.php` (with SQLite/MySQL throwaway DB or test env) returns `success === true`, `csrf`, `topology.defaultZone`, `constants.defect_labels`, `constants.program_stages`, `admin_auth` without exposing `allowed_ips` or `admin_password`.
2. `GET api/export.php?export_preview=1` returns JSON `total_boards`, `matrix_rows`, `years`, `months`, `zone_counts`, `sheet_counts`, and `GET api/export.php?export=1&format=xlsx` outputs `PK\x03\x04` bytes while `format=csv` outputs CSV header `Number Code`.
3. `adminStatus()` returns `'ok'` initially on whitelisted IP (`ip_or_password`), returns `'none'` after `adminSignOut()` (honoring `$_SESSION['aoi_admin_ip_signed_out']`), and returns `'ok'` again after clearing via `ip_login` or `adminSignIn()`.
4. `php -l` syntax check passes and contains zero PHP 8-only syntax (`match`, `?->`).

- [ ] **Step 2: Run test to verify it fails**

Run: `docker exec php_app_web php /var/www/html/aoi-web-php/tests/bootstrap-export-api-test.php`
Expected: FAIL (`api/bootstrap.php` / `api/export.php` not found).

- [ ] **Step 3: Implement `api/bootstrap.php`, `api/export.php`, and `admin-auth` IP sign-out updates**

- Update `includes/admin-auth.php`: in `adminStatus()`, check `if ($mode === 'ip_or_password' && $ipAllowed && empty($_SESSION['aoi_admin_ip_signed_out'])) { return 'ok'; }`. Also add `adminAuthMeta(): array` returning `['mode' => $cfg['mode'], 'ip_allowed' => isClientIpAllowed(), 'ip_signed_out' => !empty($_SESSION['aoi_admin_ip_signed_out'])]`.
- Update `api/admin_auth.php`: include `admin_auth => adminAuthMeta()` in GET and POST responses; add `action === 'ip_login'` (after CSRF check) verifying `isClientIpAllowed() && adminConfig()['mode'] === 'ip_or_password'`, unsetting `$_SESSION['aoi_admin_ip_signed_out']` and setting `$_SESSION['aoi_admin']`.
- Create `api/bootstrap.php`: require `config/database.php`, `includes/admin-auth.php`, `includes/programs-data.php`, `includes/backup-manager.php`; connect via `$pdo = db()`, run non-fatal `ensureMonthlyAutoSnapshot($pdo)` when `boards` has rows, emit JSON matching interface above (`JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES`).
- Create `api/export.php`: move the query builder, preview JSON handler, and XLSX/CSV export engine from `includes/export.php` (requesting `$zone`, `$sheet`, `$q`, `$boardTypeF`, `$statusF`, `$otherF`, `$shelfF`, `$periodF`, `$sort`, `$dir` via `qs()`), adding `zones_meta` & `sheets_meta` to `export_preview=1` JSON so Export Station React UI doesn't need PHP inline arrays. Keep `includes/export.php` delegating to `api/export.php` temporarily until Task 9 cutover so `index.php` keeps working during migration!
- Update `tests/period-filter-test.php:223` to require `api/export.php`.

- [ ] **Step 4: Run PHP tests to verify pass**

Run: `docker exec php_app_web php /var/www/html/aoi-web-php/tests/bootstrap-export-api-test.php && docker exec php_app_web php /var/www/html/aoi-web-php/tests/admin-auth-test.php && docker exec php_app_web php /var/www/html/aoi-web-php/tests/period-filter-test.php`
Expected: PASS on all three suites.

- [ ] **Step 5: Commit**

```bash
git add api/bootstrap.php api/export.php api/admin_auth.php includes/admin-auth.php includes/export.php tests/bootstrap-export-api-test.php tests/period-filter-test.php
git commit -m "feat(api): add bootstrap and export endpoints plus IP sign-out handling"
```

---

### Task 3: Scaffold Astro 5 + React 19 + SMF Template `frontend/` Workspace

**Files:**
- Create: `package.json`, `frontend/.htaccess`, `frontend/package.json`, `frontend/astro.config.mjs`, `frontend/tsconfig.json`, `frontend/eslint.config.js`, `frontend/vitest.config.ts`, `frontend/src/env.d.ts`, `frontend/src/index.css`, `frontend/src/themeUtils.ts`, `frontend/src/utility/appBase.ts`, `frontend/src/utility/__tests__/appBase.test.ts`
- Copy/Migrate static assets: `assets/icons/*` + template `Fuji.png`/`FujiLogo.png` -> `frontend/public/assets/` and `frontend/src/assets/`; `assets/fonts/ui/prompt-*.woff2` + `assets/fonts/font_{0,4,5}.woff` -> `frontend/src/assets/fonts/`
- Modify: `.gitignore`

**Interfaces:**
- `APP_BASE`: `string` (`window.location.pathname.replace(/\/[^/]*$/, "")`)
- `appUrl(path: string): string`
- `getThemeColors(): Record<string, string | null>` and `observeThemeChanges(cb?: () => void): MutationObserver`

- [ ] **Step 1: Initialize `package.json`, `frontend/package.json`, and Astro/Vite/TS/Vitest configs**

- Root `package.json` matches `smt_machine_request`: `dev`, `build`, `deploy`, `preview`, `test`, `lint`, `typecheck` delegating via `npm --prefix frontend ...`.
- `frontend/package.json`: `astro@^5.18.2`, `@astrojs/react@^4.4.2`, `@tailwindcss/vite@^4.1.13`, `tailwindcss@^4.1.13`, `daisyui@^5.1.10`, `react@^19.1.1`, `react-dom@^19.1.1`, `react-router-dom@^7.8.2`, `@mui/material@^7.3.2`, `@mui/icons-material@^7.3.2`, `@mui/x-data-grid@^8.11.2`, `@emotion/react@^11.14.0`, `@emotion/styled@^11.14.1`, `axios@^1.12.0`, `culori@^4.0.2`, `lucide-react@^0.544.0`, `motion@^12.23.22`, `next-themes@^0.4.6`, `sweetalert2@^11.23.0`, `@fontsource-variable/inter`, `@fontsource/bangers`, `@fontsource/luckiest-guy`, plus devDeps `typescript`, `@types/react`, `@types/react-dom`, `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`.
- `frontend/astro.config.mjs`: mirrors `smt_machine_request` (`ASTRO_TELEMETRY_DISABLED = '1'`, `ASTRO_DISABLE_UPDATE_CHECK = 'true'`, `output: 'static'`, `build: { format: 'file', assetsPrefix: '.' }`, `outDir: '../dist'`, `devToolbar: { enabled: false }`, `integrations: [react()]`, `vite: { plugins: [tailwindcss()], build: { modulePreload: false }, experimental: { renderBuiltUrl }, server: { proxy: { '/api': phpProxy } } }`). Note: `phpProxy.target` defaults to `process.env.PUBLIC_API_PROXY_TARGET || 'http://localhost:8080/aoi-web-php'` with `cookiePathRewrite: { '/aoi-web-php/': '/' }`.
- `frontend/deploy` script: `astro build && mkdir -p ../_astro && cp -r ../dist/* ../ && find ../_astro -type f -mtime +14 -delete`.
- Install packages with `npm --prefix frontend install`.

- [ ] **Step 2: Write failing Vitest tests for `appBase.ts` and `themeUtils.ts`**

Create `frontend/src/utility/__tests__/appBase.test.ts` testing:
1. `resolveAppBase("/aoi-web-php/programs.html")` -> `"/aoi-web-php"`
2. `resolveAppBase("/index.html")` -> `""`
3. `appUrl("api/boards.php")` under `"/aoi-web-php"` -> `"/aoi-web-php/api/boards.php"`
4. `getThemeColors()` falls back cleanly when CSS vars are missing or invalid without throwing.

- [ ] **Step 3: Run Vitest to verify tests fail**

Run: `npm --prefix frontend test -- --run src/utility/__tests__/appBase.test.ts`
Expected: FAIL (`appBase` / `themeUtils` missing).

- [ ] **Step 4: Implement `appBase.ts`, `themeUtils.ts`, `index.css`, assets, and `.gitignore`**

- Copy icons & fonts cleanly into `frontend/public/assets/` and `frontend/src/assets/fonts/` + template drawer icons into `frontend/src/assets/icon/`.
- Write `frontend/src/index.css` from `smf-vite-template-v2-main/src/index.css` adding local `@font-face` rules for `Prompt` (400/500/600) and `JetBrains Mono` (400/500/700) and setting default font-family stack `"'Inter Variable', 'Prompt', sans-serif"`.
- Implement `appBase.ts` and `themeUtils.ts` (safe hex fallback when `--color-*` missing).
- Update `.gitignore` to ignore `dist/`, `node_modules/`, `frontend/node_modules/`, `.astro/`, `frontend/.astro/`, `*.log`, `xampp-config.zip`.

- [ ] **Step 5: Run Vitest & TypeScript check**

Run: `npm --prefix frontend test -- --run src/utility/__tests__/appBase.test.ts && npm --prefix frontend exec tsc -- --noEmit`
Expected: PASS (4/4 tests) and `tsc` exit 0.

- [ ] **Step 6: Commit**

```bash
git add package.json .gitignore frontend/.htaccess frontend/package.json frontend/package-lock.json frontend/astro.config.mjs frontend/tsconfig.json frontend/eslint.config.js frontend/vitest.config.ts frontend/public frontend/src/
git commit -m "chore(frontend): scaffold Astro 5 + React 19 + SMF Tailwind v4/DaisyUI v5 workspace"
```

---

### Task 4: Typed API Client, Domain Types, SweetAlert2 Helpers, Bootstrap Context & Live Sync Hook

**Files:**
- Create: `frontend/src/types/{bootstrap,topology,board,program,backup}.ts`
- Create: `frontend/src/utility/Service/API/{apiClient,bootstrapApi,boardsApi,programsApi,adminApi,topologyApi,backupApi,exportApi}.ts`
- Create: `frontend/src/utility/Sweet_alert/{alerts,Swal_custom.css}.ts`
- Create: `frontend/src/context/BootstrapContext.tsx`
- Create: `frontend/src/hooks/useLiveSync.ts`
- Test: `frontend/src/utility/__tests__/apiAndTopology.test.ts`

**Interfaces:**
- `apiClient`: Axios instance (`withCredentials: true`, `headers: { 'X-Requested-With': 'XMLHttpRequest' }`), `apiGet<T>(path, params?)`, `apiPost<T>(path, body?)`, `apiPostForm<T>(path, formData)`, `ApiError` (`status`, `errors: string[]`, `fieldErrors?: Record<string, string>`, `csrf?: string`, `auth?: string`, `locked?: number`).
- `useBootstrap()`: `{ data, loading, error, csrfToken, isAdmin, adminAuth, topology, refreshBootstrap, applyTopology, updateCsrf, setAdminState, normalizeZone, zoneSheets, resolveSheetInZone, insertBlockedReason, zoneOptionLabel }`
- `useLiveSync({ enabled, onSync, intervalMs })`: `{ status: 'ok' | 'syncing' | 'offline', syncNow: () => Promise<void> }`

- [ ] **Step 1: Write failing tests in `frontend/src/utility/__tests__/apiAndTopology.test.ts`**

Test:
1. `normalizeApiError`: parses `{ success: false, errors: ['err1'], csrf: 'new_tok' }` (HTTP 422/403/503) and `{ error: 'bad pass', locked: 300 }` (HTTP 429) cleanly; invokes `onCsrfRotate('new_tok')`.
2. Topology helpers: `normalizeZone('unknown')` falls back to `defaultZone`; `normalizeZone('ALL')` returns `'ALL'`; `insertBlockedReason('ALL', 'ALL')`, empty zone, inactive zone, disabled sheet, and active sheet return exact Thai/English messages or `''`.
3. `shouldSkipAutoSync(isModalOpen, activeTagName, visibilityState)` returns `true` when modal open, `INPUT`/`TEXTAREA`/`SELECT` focused, or `hidden`.

- [ ] **Step 2: Run Vitest to verify tests fail**

Run: `npm --prefix frontend test -- --run src/utility/__tests__/apiAndTopology.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement types, `apiClient`, domain APIs, `Sweet_alert`, `BootstrapContext`, and `useLiveSync`**

- Mirror error strings and topology helpers verbatim from `config/database.php` and `assets/js/core/state.js` / `messages.js`.
- `apiClient` attaches current `csrf` via registered getter/setter (or explicit payload) and updates `BootstrapContext` whenever any API JSON includes `csrf`.
- `Sweet_alert` adapts `smf-vite-template-v2-main/src/utility/Sweet_alert/` to provide `confirmAction()`, `showLoading()`, `showApiError()`, `showSuccessToast()`.

- [ ] **Step 4: Run Vitest & TypeScript check**

Run: `npm --prefix frontend test -- --run && npm --prefix frontend exec tsc -- --noEmit`
Expected: All tests PASS, `tsc` exit 0.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/types frontend/src/utility frontend/src/context frontend/src/hooks
git commit -m "feat(frontend): add typed API layer, BootstrapContext, topology helpers, and live sync"
```

---

### Task 5: Astro Pages, `SmfLayout`, `SmfApp`, `LayoutDrawer`, `ThemeSwitcher`, and `AdminLoginModal`

**Files:**
- Create: `frontend/src/layouts/SmfLayout.astro`, `frontend/src/pages/{index,programs,admin}.astro`
- Create: `frontend/src/routes/config.tsx`, `frontend/src/components/SmfApp.tsx`, `frontend/src/components/PageTransition.{tsx,css}`, `frontend/src/components/Loading.tsx`, `frontend/src/components/Theme/{ThemeSwitcher.tsx,type.ts}`
- Create: `frontend/src/Layout/LayoutDrawer/{Layout.Drawer.tsx,AppBar.tsx,Drawer.tsx,Drawer.css}`, `Drawer.Config/{DrawerHeader.tsx,DrawerMenu.tsx,DrawerFooter.tsx}`, `Components/{DrawerMenuGroup.tsx,DrawerMenuFlat.tsx,Other/LogoText.tsx,Other/SearchBar.tsx}`
- Create: `frontend/src/components/common/{KpiCard.tsx,StatusBadge.tsx,LiveClock.tsx,LiveSyncBadge.tsx,AdminLoginModal.tsx}`
- Test: `frontend/src/Layout/__tests__/LayoutAndRoutes.test.tsx`

**Interfaces:**
- `useAppHeaderActions()` / `HeaderActionsContext`: lets active page (`MasterBoard` or `Programs`) inject action buttons (`Add Board`, `Export Station`, `Sync Now`, `Export CSV`) into `AppBar` or page toolbar cleanly without coupling `AppBar` to feature modals.
- `AdminLoginModal`: opens from `AppBar`/`Drawer` on any page; supports `password` sign-in (`POST api/admin_auth.php`), `ip_login` quick sign-in when `ip_allowed && mode === 'ip_or_password'`, lock timer countdown, and sign-out (`action=logout`).

- [ ] **Step 1: Write failing tests in `frontend/src/Layout/__tests__/LayoutAndRoutes.test.tsx`**

Test:
1. `Drawer.css` uses DaisyUI v5 variables (`--color-base-300`, `--color-primary`) and contains zero `--b3` or `oklch(var(--p))`.
2. `isSamePage('/aoi-web-php/programs.html', '/programs.html')` and route lookup for `index.html`, `programs.html`, `admin.html` resolve the exact page titles (`Master Board`, `AOI Program Tracker`, `Administrator`).
3. `AdminLoginModal` shows IP quick sign-in or password input based on `adminAuth` state and submits `csrf` + `password` to `adminApi.login`.

- [ ] **Step 2: Run Vitest to verify tests fail**

Run: `npm --prefix frontend test -- --run src/Layout/__tests__/LayoutAndRoutes.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement Astro pages, `SmfLayout.astro`, `SmfApp`, `LayoutDrawer`, `ThemeSwitcher`, and `common/*`**

- `SmfLayout.astro`: renders curtain loader (`#pt-root`), local favicons, `<SmfApp client:only="react" />`, and imports `../index.css`, `../Layout/LayoutDrawer/Drawer.css`, `../components/PageTransition.css`, `../utility/Sweet_alert/Swal_custom.css` at layout level so Astro bundles all CSS reliably (lesson from `smt_machine_request/SmfLayout.astro`!).
- `Layout.Drawer.tsx`: combines `next-themes` (`ThemeProvider attribute="data-theme" defaultTheme="calm-day"`), `ThemeProvider_mui` synced via `themeUtils.ts`, `BootstrapProvider`, `BrowserRouter basename={APP_BASE || "/"}`, collapsible `Drawer`, `AppBar`, and `AdminLoginModal`.
- `AppBar.tsx`: displays `LogoText` page title, `SearchBar`, `LiveClock` (`Shift Day (08:00 - 20:00)`), `LiveSyncBadge`, Admin status button (opens `AdminLoginModal` or Admin quick dropdown when signed in), and `ThemeSwitcher`.
- Placeholder lazy views in `src/views/{MasterBoard,Programs,Admin}/main/Page.tsx` so `astro build` compiles cleanly at this milestone before Tasks 6–8 fill them.

- [ ] **Step 4: Run Vitest, TypeScript, and Astro build check**

Run: `npm --prefix frontend test -- --run && npm --prefix frontend exec tsc -- --noEmit && npm --prefix frontend run build`
Expected: All tests PASS, `tsc` exit 0, `dist/{index,programs,admin}.html` and `dist/_astro/` created cleanly.

- [ ] **Step 5: Commit**

```bash
git add frontend/src
git commit -m "feat(frontend): add Astro pages, SmfApp router, LayoutDrawer shell, and ThemeSwitcher"
```

---

### Task 6: Master Board Core View (`ZoneShelfSelector`, `MasterKpiRow`, `BoardFilterBar`, `BoardDataGrid`, `DefectMatrixSection`, `RackMapSection`)

**Files:**
- Create: `frontend/src/views/MasterBoard/hooks/useMasterBoardState.ts`
- Create: `frontend/src/views/MasterBoard/components/{ZoneShelfSelector,MasterKpiRow,BoardFilterBar,BoardDataGrid,DefectMatrixSection,RackMapSection}.tsx`
- Modify: `frontend/src/views/MasterBoard/main/Page.tsx`
- Test: `frontend/src/views/MasterBoard/__tests__/MasterBoardCore.test.tsx`

**Interfaces:**
- `useMasterBoardState()` manages URL query params (`zone`, `sheet`, `q`, `shelf`, `period`, `board_type`, `status`, `other`, `page`, `pageSize`, `sort`, `dir`, `edit`), fetches `boardsApi.list`, `boardsApi.matrix`, `boardsApi.sheetData`, and integrates `useLiveSync`.
- `BoardDataGrid`: wraps `@mui/x-data-grid` with `paginationMode="server"`, `sortingMode="server"`, `pageSizeOptions={[10, 25, 50, 100]}`, row click -> `onEditBoard(id)`.

- [ ] **Step 1: Write failing tests in `frontend/src/views/MasterBoard/__tests__/MasterBoardCore.test.tsx`**

Test:
1. `sanitizePageSize(500)` / `sanitizePageSize('all')` clamps to `100` (preventing MIT DataGrid crash); `sanitizePageSize(25)` returns `25`.
2. `BoardDataGrid` renders `Zone` column only when `isAllZones === true`, disables column sorting when `sheet === 'ALL'`, and triggers `onEditBoard(id)` on row click.
3. `RackMapSection` renders 50 shelves per Magazine, calls `onSelectEmptyShelf(shelf)` for empty cells, and displays `"Magazine is Max"` + confirm flow calling `boardsApi.addMagazine` when `rack.is_max === true`.
4. `DefectMatrixSection` renders single-zone or grouped All-Zones defect rows with `DEFECT_LABELS` legend and OTHER tooltip note.

- [ ] **Step 2: Run Vitest to verify tests fail**

Run: `npm --prefix frontend test -- --run src/views/MasterBoard/__tests__/MasterBoardCore.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `useMasterBoardState` and Master Board core components**

- Implement `ZoneShelfSelector`, `MasterKpiRow`, `BoardFilterBar`, `BoardDataGrid`, `DefectMatrixSection`, `RackMapSection`, and wire them in `MasterBoard/main/Page.tsx` (with Add Board button disabled reason tooltip, Export button, and Admin Manage/Backup buttons when `isAdmin`).

- [ ] **Step 4: Run Vitest, TypeScript, and Astro build**

Run: `npm --prefix frontend test -- --run && npm --prefix frontend exec tsc -- --noEmit && npm --prefix frontend run build`
Expected: PASS and build exits 0.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/views/MasterBoard
git commit -m "feat(master-board): implement KPIs, filters, MUI DataGrid, Defect Matrix, and Rack Map"
```

---

### Task 7: Master Board Modals (`BoardFormModal`, `ExportStationModal`, `TopologyManagerModal`, `BackupManagerModal`) & Admin View

**Files:**
- Create: `frontend/src/views/MasterBoard/components/{BoardFormModal,ExportStationModal,TopologyManagerModal,BackupManagerModal}.tsx`
- Modify: `frontend/src/views/MasterBoard/main/Page.tsx`
- Modify: `frontend/src/views/Admin/main/Page.tsx`
- Test: `frontend/src/views/MasterBoard/__tests__/MasterBoardModals.test.tsx`

**Interfaces:**
- `BoardFormModal`: props `{ open, mode: 'add' | 'edit', editId?, initialShelf?, zone, sheet, sheetData, onClose, onSaved, onDeleted }`
- `ExportStationModal`: props `{ open, initialScope: 'boards' | 'matrix', currentFilters, onClose }` (NO Import links/buttons!)
- `TopologyManagerModal`: props `{ open, onClose, onTopologyChanged }`
- `BackupManagerModal`: props `{ open, onClose, onRestored }`

- [ ] **Step 1: Write failing tests in `frontend/src/views/MasterBoard/__tests__/MasterBoardModals.test.tsx`**

Test:
1. `BoardFormModal`: selecting `Other = "Bare"` or `"Bad Mark"` disables & clears `G/D/G+D` status and closes defect panel; selecting `D` or `GD` reveals `DEFECT_LABELS` checkboxes + `OTHER` note input.
2. `ExportStationModal`: renders format switcher (`xlsx` / `csv`), multi-zone/sheet/year/month chips, calls `api/export.php?export_preview=1`, builds download URL `api/export.php?export=1&...`, and renders ZERO import buttons/text.
3. `Admin/main/Page.tsx`: renders setup guidance when `!adminConfigured`, IP auto-login button when `ip_allowed && ip_signed_out`, password login form, and Sign-out button when signed in.

- [ ] **Step 2: Run Vitest to verify tests fail**

Run: `npm --prefix frontend test -- --run src/views/MasterBoard/__tests__/MasterBoardModals.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement all 4 modals and `Admin/main/Page.tsx`**

- `BoardFormModal`: DaisyUI modal + Defect selector side/bottom panel; handles 422 validation errors and 503 `GET_LOCK` retry feedback; delete confirms via SweetAlert2 -> `boardsApi.remove`.
- `ExportStationModal`: replicates every filter & live telemetry count of `components/export-station.php` without any Import Station buttons.
- `TopologyManagerModal`: full Zone & Sheet create/edit/disable/delete + sheet reorder (up/down buttons + drag-and-drop calling `topologyApi.reorderSheets`), updating `BootstrapContext.applyTopology()` on save.
- `BackupManagerModal`: snapshot timeline + filter (`all`, `monthly_auto`, `manual`, `pre_restore`), create manual checkpoint, update retention (`1..60` months + auto toggle), diff viewer (`+`/`~`/`-`), atomic restore (SweetAlert2 confirmation -> refreshes board data + topology), download & upload `.json`.
- `Admin/main/Page.tsx`: clean DaisyUI card layout for sign-in, IP login, sign-out, and setup steps.

- [ ] **Step 4: Run Vitest, TypeScript, and Astro build**

Run: `npm --prefix frontend test -- --run && npm --prefix frontend exec tsc -- --noEmit && npm --prefix frontend run build`
Expected: PASS and build exits 0.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/views/MasterBoard frontend/src/views/Admin
git commit -m "feat(modals): add Board CRUD, Export Station, Topology Manager, Backup Time-Machine, and Admin view"
```

---

### Task 8: AOI Program Tracker Page (`Programs/main/Page.tsx` & Subcomponents)

**Files:**
- Create: `frontend/src/views/Programs/hooks/useProgramsState.ts`
- Create: `frontend/src/views/Programs/components/{ProgramKpiRow,ProgramCommandBar,StageGuideCard,ProgramsTable,OperatorModal,RemarkModal,UndoToast}.tsx`
- Modify: `frontend/src/views/Programs/main/Page.tsx`
- Test: `frontend/src/views/Programs/__tests__/ProgramsView.test.tsx`

**Interfaces:**
- `useProgramsState()` handles filters (`q`, `machine`, `owner`, `status`, `stage`, `page`, `pageSize`, `sort`, `dir`), `density` (`compact` | `standard` | `comfortable` in `localStorage`), `savedView`, `programsApi` calls, optimistic `version` checks, and `undoToast`.

- [ ] **Step 1: Write failing tests in `frontend/src/views/Programs/__tests__/ProgramsView.test.tsx`**

Test:
1. Clicking a 4-Stage Stepper cell toggles `0 <-> 2` via confirmation (or context menu selects `0`, `1`, `2`, `9`) and calls `programsApi.updateStage` with `expectedVersion`.
2. Pressing `Ctrl+Z` while `UndoToast` is active invokes `programsApi.undo(programId, auditId)`.
3. Clicking Remark opens `RemarkModal` (no `window.prompt()`) and saves via `programsApi.updateMeta`.
4. Clicking Technician opens `OperatorModal`, supporting assign, add new operator, and remove operator option.

- [ ] **Step 2: Run Vitest to verify tests fail**

Run: `npm --prefix frontend test -- --run src/views/Programs/__tests__/ProgramsView.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `useProgramsState` and Programs components**

- Implement `ProgramKpiRow` (5 KPI cards with OMRON/YAMAHA/TRI breakdown), `ProgramCommandBar` (filters, saved view pills, active filter chips, density switcher, page size `10/50/100/500/ALL`, CSV export via `appUrl('api/programs.php?export=1')`), collapsible `StageGuideCard`, `ProgramsTable` (sticky Product column, Side/Machine/Master Samples/Shelf/Technician/Updated+Overdue/Remark, 4-Stage interactive stepper + hover tooltip + context menu + keyboard `1-4`/`Space`/`Enter`/`0`/`2`), `OperatorModal`, `RemarkModal`, and `UndoToast` (`Ctrl+Z`).

- [ ] **Step 4: Run Vitest, TypeScript, ESLint, and Astro build**

Run: `npm --prefix frontend test -- --run && npm --prefix frontend exec tsc -- --noEmit && npm --prefix frontend run lint && npm --prefix frontend run build`
Expected: All PASS, `tsc` exit 0, `lint` exit 0, build exit 0.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/views/Programs
git commit -m "feat(programs): migrate AOI Program Tracker with 4-stage stepper, undo, and modals"
```

---

### Task 9: Apache `.htaccess`, Legacy `.php` Shims, Legacy Cleanup, Test Updates & Full Deploy Verification

**Files:**
- Modify: `.htaccess`, `index.php`, `programs.php`, `admin.php`
- Delete legacy PHP template assets: `components/`, `includes/actions.php`, `includes/assets.php`, `includes/page-data.php`, `includes/request.php`, `includes/export.php`, `assets/js/`, `assets/css/`, `assets/fonts/`, `assets/webfonts/`, `assets/icons/`
- Modify tests: `tests/number-code-test.php`, `tests/topology-test.php`
- Deploy artifacts committed: `index.html`, `programs.html`, `admin.html`, `_astro/`, `assets/`, `favicon.*`

- [ ] **Step 1: Update `.htaccess` and replace `index.php`, `programs.php`, `admin.php` with 302 redirect shims**

- `.htaccess`: follow `smt_machine_request` (`DirectoryIndex index.html index.php`, deny dotfiles/`.sql`/`package.json`/`package-lock.json`/`dist/`, optional `mod_rewrite` clean URL block excluding `.php` and `/api/`, `Cache-Control` for `.html` vs `_astro/*`).
- `index.php`, `programs.php`, `admin.php`: 5-line 302 redirect to `index.html`, `programs.html`, `admin.html` preserving query string.
- Remove legacy `components/`, `includes/{actions,assets,page-data,request,export}.php`, and old `assets/`.

- [ ] **Step 2: Run `npm run deploy` to build and deploy static assets to root**

Run: `npm run deploy`
Expected: `index.html`, `programs.html`, `admin.html`, `_astro/` generated in root without disturbing `api/`, `config/`, `includes/`.

- [ ] **Step 3: Update `tests/number-code-test.php` and `tests/topology-test.php` HTTP assertions**

Update HTTP test sections that previously scraped `index.php` / `admin.php` HTML for CSRF tokens or `<div id="topology-manager">` to use `api/bootstrap.php` (CSRF + topology JSON), `api/admin_auth.php`, `api/save.php`, and verify `.htaccess` / `frontend/.htaccess` web exposure blocks (`frontend/package.json`, `config/database.php`, `package.json`, `.git/`).

- [ ] **Step 4: Run complete test & verification suite**

Run:
1. `npm --prefix frontend test -- --run`
2. `npm --prefix frontend exec tsc -- --noEmit && npm --prefix frontend run lint`
3. `docker exec php_app_web php /var/www/html/aoi-web-php/tests/import-removal-test.php`
4. `docker exec php_app_web php /var/www/html/aoi-web-php/tests/admin-auth-test.php`
5. `docker exec php_app_web php /var/www/html/aoi-web-php/tests/bootstrap-export-api-test.php`
6. `docker exec php_app_web php /var/www/html/aoi-web-php/tests/backup-test.php`
7. `docker exec php_app_web php /var/www/html/aoi-web-php/tests/period-filter-test.php`
8. `docker exec php_app_web php /var/www/html/aoi-web-php/tests/number-code-test.php`
9. `docker exec php_app_web php /var/www/html/aoi-web-php/tests/topology-test.php`
10. Throwaway-DB runs (`AOI_DB_NAME=aoi_test_prog`) for `program-sync-test.php`, `program-stage-interactive-test.php`, `shelf-drag-reorder-test.php` (dropping throwaway DB cleanly afterward).
11. Live browser & Apache verification at `http://localhost:8080/aoi-web-php/` (`index.html`, `programs.html`, `admin.html`, `index.php` 302 redirect, theme switching, Master Board DataGrid + Matrix + Rack Map + Add/Edit/Export, Programs 4-Stage Stepper, and 403/404 security blocks on `/frontend/`, `/config/`, `/includes/`, `/package.json`).

- [ ] **Step 5: Commit cutover & built static outputs**

```bash
git add -A
git commit -m "feat: cut over Master_AOI frontend to Astro + React SMF template and deploy static bundle"
```

---

## Self-Review Checklist

- **Spec coverage:** Import removal (Task 1), `api/bootstrap.php` + `api/export.php` + Admin IP sign-out (Task 2), `frontend/` Astro 5 + Tailwind 4 + DaisyUI 5 + offline fonts + proxy (Task 3), Axios + SweetAlert2 + BootstrapContext + Live Sync (Task 4), `SmfLayout.astro` + `SmfApp` + `LayoutDrawer` + `ThemeSwitcher` + `AdminLoginModal` (Task 5), Master Board core + DataGrid <= 100 + sorting rules + Matrix + Rack Map (Task 6), Board CRUD + Export Station + Topology Manager + Backup Time-Machine + Admin view (Task 7), AOI Programs Tracker + 4-Stage Stepper + Undo (Task 8), Apache `.htaccess` + redirect shims + test updates + deploy verification (Task 9). Every spec requirement has an owning task.
- **Type consistency:** `BootstrapPayload`, `AdminAuthMeta`, `BoardRow`, `ProgramRow`, `useBootstrap()`, `apiClient` signatures are consistent across Tasks 2, 4, 5, 6, 7, 8.
- **Review Focus coverage:**
  1. Dev proxy `cookiePathRewrite` + `withCredentials`: pinned in Task 3 & Task 4.
  2. DaisyUI v5 `--color-base-300`/`--color-primary` in `Drawer.css`: pinned in Task 5 Step 1.
  3. CSRF rotation after login/logout: pinned in Task 2 & Task 4.
  4. `themeUtils.ts` fallback safety: pinned in Task 3 Step 2.
  5. `DirectoryIndex index.html index.php` + 302 shims: pinned in Task 9.
