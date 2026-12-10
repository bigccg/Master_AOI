// =========================================
// 📁 routes/config.tsx
// =========================================

import React from "react";
import { documentTitleOf, HOME_DOCUMENT_TITLE, HOME_TITLE, PAGE_META } from "./pages";

// =========================================
// 🧩 ICON IMPORTS
// =========================================
import MasterBoardPIC from "@/assets/icon/menuDrawer/carbon/data-table.svg?url";
import DefectMatrixPIC from "@/assets/icon/menuDrawer/carbon/heat-map.svg?url";
import ProgramsPIC from "@/assets/icon/menuDrawer/carbon/code.svg?url";
import PmPIC from "@/assets/icon/menuDrawer/carbon/calendar-tools.svg?url";
import AdminPIC from "@/assets/icon/menuDrawer/carbon/user-admin.svg?url";

// =========================================
// 🧭 PAGE IMPORTS (Lazy Loading)
// =========================================
const MasterBoardPage = React.lazy(() => import("@/views/MasterBoard/main/Page"));
const MasterSpiPage = React.lazy(() => import("@/views/MasterSpi/main/Page"));
const MasterDummyPage = React.lazy(() => import("@/views/MasterDummy/main/Page"));
const DefectMatrixPage = React.lazy(() => import("@/views/DefectMatrix/main/Page"));
const ProgramsPage = React.lazy(() => import("@/views/Programs/main/Page"));
const PmPage = React.lazy(() => import("@/views/Pm/main/Page"));
const AdminPage = React.lazy(() => import("@/views/Admin/main/Page"));

// =========================================
// ⚙️ PATHS
// =========================================
// Every page is a flat file at the app root ("/programs.html"), so
// Apache serves a hard refresh of any page directly; React Router (under the
// APP_BASE basename) then shows the matching route.

// In-app links and redirects go to "/index.html", never "/": under the
// basename, React Router renders "/" as "/master_aoi" without the trailing
// slash, and relative URLs (favicon, ./_astro images) then resolve one
// directory too high.
export const HOME_PATH = "/index.html";

// "programs" -> "/programs.html"
export const pagePath = (file: string): string => `/${file}.html`;

// "spa": a React route in this app (needs a PAGE_META entry, so Astro builds
// its .html file). "php": a PHP page at the app root, opened with a full
// page load; its path is "/<name>.php".
export type NavType = "spa" | "php";

export type AppRoute = {
  path: string; // เส้นทางสำหรับหน้าที่จะไป
  element: React.ReactNode; // code หลักของหน้า
  label?: string; // สำหรับไว้สร้าง label
  Title?: string; // สำหรับไว้สร้าง Title (app bar)
  documentTitle?: string; // browser tab title (default Title); from pages.ts
  isDefault?: boolean; // true = หน้าแรก: path ต้องเป็น HOME_PATH, Title = HOME_TITLE
  icon: string | null; // ไม่ต้องการแสดงส่ง null
  type?: NavType; // default "spa"
};

// path + titles of a built page, read from PAGE_META (titles live there only).
const page = (file: string): Pick<AppRoute, "path" | "Title" | "documentTitle"> => {
  const meta = PAGE_META.find((p) => p.file === file);
  if (!meta) throw new Error(`routes/config: "${file}" is missing from PAGE_META`);
  return { path: pagePath(file), Title: meta.title, documentTitle: documentTitleOf(meta) };
};

// =========================================
// 🟦 AOI OPERATIONS (drawer group "AOI Operations")
// =========================================
export const routes_aoi: AppRoute[] = [
  {
    // The default route is index.html itself (index.astro), not a PAGE_META
    // page: SmfApp renders it at "/" and HOME_PATH, no redirect.
    path: HOME_PATH,
    Title: HOME_TITLE,
    documentTitle: HOME_DOCUMENT_TITLE,
    element: <MasterBoardPage />,
    label: "Master Board",
    isDefault: true,
    icon: MasterBoardPIC,
  },
  {
    // the Defect Matrix of the Master Board on a page of its own
    ...page("defect_matrix"),
    element: <DefectMatrixPage />,
    label: "Defect Matrix",
    icon: DefectMatrixPIC,
  },
  {
    ...page("programs"),
    element: <ProgramsPage />,
    label: "AOI Programs",
    icon: ProgramsPIC,
  },
  {
    ...page("pm"),
    element: <PmPage />,
    label: "AOI PM",
    icon: PmPIC,
  },
];

// =========================================
// 🟩 SPI OPERATIONS (drawer group "SPI Operations")
// =========================================
export const routes_spi: AppRoute[] = [
  {
    // Master Board on the SPI data set (line=spi)
    ...page("spi"),
    element: <MasterSpiPage />,
    label: "Master SPI",
    icon: MasterBoardPIC,
  },
];

// =========================================
// 🟨 DUMMY OPERATIONS (drawer group "Dummy Operations")
// =========================================
// Dummy boards: the same pages on their own data set (dummy_* tables), used to fool the machines.
export const routes_dummy: AppRoute[] = [
  {
    ...page("dummy"),
    element: <MasterDummyPage />,
    label: "Master Dummy",
    icon: MasterBoardPIC,
  },
];

// every production page (AOI, SPI, then Dummy), in drawer order
export const routes: AppRoute[] = [...routes_aoi, ...routes_spi, ...routes_dummy];

// =========================================
// 🟥 ADMINISTRATION (drawer group "Administration")
// =========================================
export const routes_admin: AppRoute[] = [
  {
    ...page("admin"),
    element: <AdminPage />,
    label: "Administrator",
    icon: AdminPIC,
  },
];

// Full URLs to other apps, opened in a new tab; not part of allRoutes.
// (none at the moment: the Instruction link was removed)
export const routes_External: AppRoute[] = [];

export const allRoutes: AppRoute[] = [...routes, ...routes_admin];

// Route path for a router location: SmfApp renders the default route at "/"
// as well as at HOME_PATH (no redirect), so "/" is HOME_PATH. Use it wherever
// a location is compared with a route path (title, active menu item).
export const normalizePath = (pathname: string): string =>
  pathname === "/" ? HOME_PATH : pathname;

// Route for the current location. Exact match only, so "/programs.html"
// never matches "/programs.htm"; the Astro dev server also serves pages
// without ".html".
const findRoute = (pathname: string): AppRoute | undefined => {
  const p = normalizePath(pathname);
  return allRoutes.find((r) => r.path === p || r.path === `${p}.html`);
};

// App bar title for the current location.
export const findRouteTitle = (pathname: string): string | undefined =>
  findRoute(pathname)?.Title;

// Browser tab title for the current location: the same string as the built
// page's <title> (pages.ts), so in-app navigation matches a full page load.
export const findRouteDocumentTitle = (pathname: string): string | undefined => {
  const r = findRoute(pathname);
  return r ? (r.documentTitle ?? r.Title) : undefined;
};
