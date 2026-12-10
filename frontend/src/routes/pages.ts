// =========================================
// 📁 routes/pages.ts — one entry per built page (no React here, so
// src/pages/[page].astro can import it in getStaticPaths)
// =========================================
// `file` is the page's file name without ".html": Astro builds
// "<file>.html" for each entry, and the "spa" routes in config.tsx use
// "/<file>.html" as their path. index.html is index.astro, not listed here:
// it is the default route (HOME_PATH) and its title is HOME_TITLE.
// `title` is the app bar title; `documentTitle` (if set) is the browser tab
// title — the <title> of the HTML file and document.title after in-app
// navigation (AppBar). Without it the tab shows `title`.

export type PageMeta = { file: string; title: string; documentTitle?: string };

// Browser tab title of a page.
export const documentTitleOf = (p: PageMeta): string => p.documentTitle ?? p.title;

// First page (index.html): the default route's app bar title and its tab
// title (index.astro's <title>).
export const HOME_TITLE = "Master Board";
// <title> texts: AOI's (components/layout/head.php, components/programs/head.php, admin.php $pageTitle).
export const HOME_DOCUMENT_TITLE = "AOI Inspection & Shelf Management System | ระบบบันทึกและจัดการสต็อกบอร์ด AOI";

export const PAGE_META: readonly PageMeta[] = [
  {
    file: "spi",
    title: "Master SPI",
    documentTitle: "SPI Inspection & Shelf Management System | ระบบบันทึกและจัดการสต็อกบอร์ด SPI",
  },
  { file: "defect_matrix", title: "Defect Matrix", documentTitle: "Defect Matrix | AOI Inspection & Shelf Management System" },
  {
    file: "dummy",
    title: "Master Dummy",
    documentTitle: "Dummy Inspection & Shelf Management System | ระบบบันทึกและจัดการสต็อกบอร์ด Dummy",
  },
  {
    file: "programs",
    title: "AOI Program Tracker",
    documentTitle: "โปรแกรม AOI | AOI Program Tracker - Precision SMT Hub",
  },
  {
    file: "pm",
    title: "AOI PM",
    documentTitle: "AOI PM | แจ้งเตือนรอบ PM บอร์ด AOI - Master AOI",
  },
  { file: "admin", title: "Administrator", documentTitle: "เข้าสู่ระบบผู้ดูแล / Administrator Sign-in | AOI" },
];
