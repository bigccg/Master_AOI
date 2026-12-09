// @vitest-environment node
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, symlinkSync, lstatSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { staleHtml, removeStaleHtml } from "./deploy-clean.mjs";

test("picks root .html files missing from the build, nothing else", () => {
  const root = ["index.html", "old_page.html", "dashboard.html", "report.php", "README.md", "notes.HTML", "_astro", "x.html.bak"];
  const dist = ["index.html", "dashboard.html", "_astro"];
  expect(staleHtml(root, dist)).toEqual(["old_page.html"]);
});

test("nothing to remove when the root matches the build", () =>
  expect(staleHtml(["index.html", "a.php"], ["index.html", "new.html"])).toEqual([]));

describe("removeStaleHtml", () => {
  let tmp;
  beforeEach(() => (tmp = mkdtempSync(path.join(tmpdir(), "deploy-clean-"))));
  afterEach(() => rmSync(tmp, { recursive: true, force: true }));

  test("deletes only stale top-level .html files", () => {
    const root = path.join(tmp, "root");
    const dist = path.join(root, "dist");
    mkdirSync(path.join(root, "sub"), { recursive: true });
    mkdirSync(dist);
    for (const f of ["index.html", "old.html", "keep.php", "sub/old.html"]) writeFileSync(path.join(root, f), "");
    writeFileSync(path.join(dist, "index.html"), "");
    expect(removeStaleHtml(dist, root)).toEqual(["old.html"]);
    expect(existsSync(path.join(root, "old.html"))).toBe(false);
    expect(existsSync(path.join(root, "index.html"))).toBe(true);
    expect(existsSync(path.join(root, "keep.php"))).toBe(true);
    expect(existsSync(path.join(root, "sub/old.html"))).toBe(true);
  });

  test("a broken symlink in the root does not abort the clean", () => {
    const dist = path.join(tmp, "dist");
    mkdirSync(dist);
    writeFileSync(path.join(dist, "index.html"), "");
    writeFileSync(path.join(tmp, "old.html"), "");
    symlinkSync(path.join(tmp, "nowhere"), path.join(tmp, "dangling"));
    expect(removeStaleHtml(dist, tmp)).toEqual(["old.html"]);
    expect(lstatSync(path.join(tmp, "dangling")).isSymbolicLink()).toBe(true);
  });

  test("refuses to clean when the build has no pages", () => {
    const dist = path.join(tmp, "dist");
    mkdirSync(dist);
    writeFileSync(path.join(tmp, "index.html"), "");
    expect(() => removeStaleHtml(dist, tmp)).toThrow();
    expect(existsSync(path.join(tmp, "index.html"))).toBe(true);
  });
});
