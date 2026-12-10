import {
  allRoutes,
  findRouteDocumentTitle,
  findRouteTitle,
  HOME_PATH,
  normalizePath,
  routes_External,
} from "./config";
import { documentTitleOf, HOME_DOCUMENT_TITLE, HOME_TITLE, PAGE_META } from "./pages";
const isSpa = (r: (typeof allRoutes)[number]) => (r.type ?? "spa") === "spa";
test("spa paths are flat .html files", () =>
  allRoutes.filter(isSpa).forEach((r) => expect(r.path).toMatch(/^\/[a-z0-9_]+\.html$/)));
test("php paths are flat .php files", () =>
  allRoutes.filter((r) => r.type === "php").forEach((r) => expect(r.path).toMatch(/^\/[a-z0-9_]+\.php$/)));
test("paths unique", () =>
  expect(new Set(allRoutes.map((r) => r.path)).size).toBe(allRoutes.length));
// HOME_PATH ("/index.html") is index.astro; every other spa route is built
// from a PAGE_META entry by [page].astro.
test("every spa route has a page file", () => {
  const files = new Set([HOME_PATH, ...PAGE_META.map((p) => `/${p.file}.html`)]);
  allRoutes.filter(isSpa).forEach((r) => expect(files.has(r.path)).toBe(true));
});
// index.html is index.astro (HOME_PATH, the default route itself), so no
// page may be built as "index".
test("no PAGE_META entry is index", () =>
  expect(PAGE_META.map((p) => p.file)).not.toContain("index"));
test("exactly one default", () => expect(allRoutes.filter((r) => r.isDefault)).toHaveLength(1));
// SmfApp renders it at "/" and HOME_PATH, so it must be a React page.
test("default route is a spa route", () => expect(isSpa(allRoutes.find((r) => r.isDefault)!)).toBe(true));
test("default route lives at HOME_PATH with HOME_TITLE", () => {
  const def = allRoutes.find((r) => r.isDefault)!;
  expect(def.path).toBe(HOME_PATH);
  expect(def.Title).toBe(HOME_TITLE);
});
test("default route title for / and /index.html", () => {
  const def = allRoutes.find((r) => r.isDefault)!;
  expect(findRouteTitle("/")).toBe(def.Title);
  expect(findRouteTitle("/index.html")).toBe(def.Title);
  expect(findRouteTitle("/index")).toBe(def.Title); // dev ไม่มี .html
});
test("exact title match", () => {
  const programs = allRoutes.find((r) => r.path === "/programs.html")!;
  expect(findRouteTitle("/programs.html")).toBe(programs.Title);
  expect(findRouteTitle("/programs")).toBe(programs.Title); // dev ไม่มี .html
  expect(findRouteTitle("/programs.htm")).toBeUndefined();
  expect(findRouteTitle("/nope.html")).toBeUndefined();
});
// The AOI pages and their titles: the short one in the app
// bar, the long one in the browser tab (<title> and document.title).
test.each([
  ["/", "Master Board", "AOI Inspection & Shelf Management System | ระบบบันทึกและจัดการสต็อกบอร์ด AOI"],
  ["/index.html", "Master Board", "AOI Inspection & Shelf Management System | ระบบบันทึกและจัดการสต็อกบอร์ด AOI"],
  ["/spi.html", "Master SPI", "SPI Inspection & Shelf Management System | ระบบบันทึกและจัดการสต็อกบอร์ด SPI"],
  ["/programs.html", "AOI Program Tracker", "โปรแกรม AOI | AOI Program Tracker - Precision SMT Hub"],
  ["/pm.html", "AOI PM", "AOI PM | แจ้งเตือนรอบ PM บอร์ด AOI - Master AOI"],
  ["/admin.html", "Administrator", "เข้าสู่ระบบผู้ดูแล / Administrator Sign-in | AOI"],
])("%s: app bar %s, tab %s", (path, title, documentTitle) => {
  expect(findRouteTitle(path)).toBe(title);
  expect(findRouteDocumentTitle(path)).toBe(documentTitle);
});
test("built pages are exactly the Defect Matrix (AOI only), pm, spi, dummy, programs and admin (index is index.astro)", () =>
  expect(PAGE_META.map((p) => p.file).sort()).toEqual(["admin", "defect_matrix", "dummy", "pm", "programs", "spi"]));
test("document title of a built page: documentTitle, else its title", () => {
  expect(documentTitleOf({ file: "x", title: "X" })).toBe("X");
  expect(documentTitleOf({ file: "x", title: "X", documentTitle: "X — Long" })).toBe("X — Long");
  expect(HOME_DOCUMENT_TITLE).toBe("AOI Inspection & Shelf Management System | ระบบบันทึกและจัดการสต็อกบอร์ด AOI");
});
test("menu: AOI, SPI and Dummy groups in order, no external links", () => {
  expect(allRoutes.map((r) => r.label)).toEqual([
    "Master Board", "Defect Matrix", "AOI Programs", "AOI PM",
    "Master SPI",
    "Master Dummy",
    "Administrator",
  ]);
  expect(routes_External).toEqual([]);
});
test("normalizePath maps / to HOME_PATH, leaves the rest", () => {
  expect(normalizePath("/")).toBe(HOME_PATH);
  expect(normalizePath(HOME_PATH)).toBe(HOME_PATH);
  expect(normalizePath("/programs.html")).toBe("/programs.html");
});
