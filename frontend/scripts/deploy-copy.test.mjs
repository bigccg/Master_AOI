// @vitest-environment node
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { cpSync as cpSyncReal } from "node:fs";
import { copyOrder, expiredFiles, copyBuild, pruneOld } from "./deploy-copy.mjs";

const DAY = 24 * 60 * 60 * 1000;

test("copies asset folders and other files before the .html pages", () => {
  expect(copyOrder(["index.html", "_astro", "a.html", "_static", "robots.txt"])).toEqual([
    "_astro",
    "_static",
    "robots.txt",
    "index.html",
    "a.html",
  ]);
});

test("skips dotfiles and dot-folders (cp -r dist/* never copied them)", () => {
  expect(copyOrder([".htaccess", "index.html", ".DS_Store", "_astro", ".git"])).toEqual(["_astro", "index.html"]);
});

test("selects files older than the max age, nothing else", () => {
  const now = 100 * DAY;
  const files = [
    { path: "old.js", mtimeMs: now - 15 * DAY },
    { path: "edge.js", mtimeMs: now - 14 * DAY },
    { path: "new.js", mtimeMs: now - 1 * DAY },
  ];
  expect(expiredFiles(files, now, 14)).toEqual(["old.js"]);
});

describe("on disk", () => {
  let tmp;
  beforeEach(() => (tmp = mkdtempSync(path.join(tmpdir(), "deploy-copy-"))));
  afterEach(() => rmSync(tmp, { recursive: true, force: true }));

  test("copyBuild copies every entry, html last, keeping existing root files", () => {
    const dist = path.join(tmp, "dist");
    const root = path.join(tmp, "root");
    mkdirSync(path.join(dist, "_astro"), { recursive: true });
    mkdirSync(path.join(dist, "_static/icon"), { recursive: true });
    mkdirSync(path.join(root, "_astro"), { recursive: true });
    writeFileSync(path.join(dist, "index.html"), "new");
    writeFileSync(path.join(dist, "_astro/app.1.js"), "js");
    writeFileSync(path.join(dist, "_static/icon/a.png"), "png");
    writeFileSync(path.join(root, "index.html"), "old");
    writeFileSync(path.join(root, "_astro/app.0.js"), "older build");
    writeFileSync(path.join(root, "keep.php"), "php");

    const calls = [];
    const order = copyBuild(dist, root, (src, dest, opts) => {
      calls.push(path.basename(src));
      cpSyncReal(src, dest, opts);
    });
    expect(order).toEqual(["_astro", "_static", "index.html"]);
    expect(calls).toEqual(order);
    expect(readFileSync(path.join(root, "index.html"), "utf8")).toBe("new");
    expect(existsSync(path.join(root, "_astro/app.1.js"))).toBe(true);
    expect(existsSync(path.join(root, "_astro/app.0.js"))).toBe(true); // kept for open tabs
    expect(existsSync(path.join(root, "_static/icon/a.png"))).toBe(true);
    expect(existsSync(path.join(root, "keep.php"))).toBe(true);
  });

  test("copyBuild does not copy dotfiles from dist", () => {
    const dist = path.join(tmp, "dist");
    const root = path.join(tmp, "root");
    mkdirSync(dist, { recursive: true });
    mkdirSync(root, { recursive: true });
    writeFileSync(path.join(dist, "index.html"), "page");
    writeFileSync(path.join(dist, ".htaccess"), "Require all granted");
    expect(copyBuild(dist, root)).toEqual(["index.html"]);
    expect(existsSync(path.join(root, ".htaccess"))).toBe(false);
  });

  test("pruneOld deletes only old top-level files (_astro is flat), leaves subfolders alone", () => {
    const dir = path.join(tmp, "_astro");
    mkdirSync(path.join(dir, "sub"), { recursive: true });
    for (const f of ["old.js", "new.js", "sub/old.css"]) writeFileSync(path.join(dir, f), "");
    const now = Date.now();
    const old = new Date(now - 20 * DAY);
    utimesSync(path.join(dir, "old.js"), old, old);
    utimesSync(path.join(dir, "sub"), old, old);
    utimesSync(path.join(dir, "sub/old.css"), old, old);
    expect(pruneOld(dir, 14, now)).toEqual(["old.js"]);
    expect(existsSync(path.join(dir, "old.js"))).toBe(false);
    expect(existsSync(path.join(dir, "sub/old.css"))).toBe(true);
    expect(existsSync(path.join(dir, "new.js"))).toBe(true);
  });

  test("pruneOld is a no-op when the folder does not exist", () =>
    expect(pruneOld(path.join(tmp, "missing"), 14)).toEqual([]));
});
