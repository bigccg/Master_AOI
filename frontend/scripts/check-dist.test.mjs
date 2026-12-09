// @vitest-environment node
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkDist } from "./check-dist.mjs";

let dir;
const write = (rel, text) => {
  const file = path.join(dir, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
};
const goodPage = '<link rel="stylesheet" href="./_astro/a.css"><script type="module" src="./_astro/a.js"></script>';

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "check-dist-"));
  write("index.html", goodPage);
  write("dashboard.html", goodPage);
  write("_astro/a.js", 'import("./b.js");');
  write("_astro/a.css", "@font-face{src:url(inter.woff2)}");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test("relative build passes and counts pages", () => {
  expect(checkDist(dir)).toEqual({ pages: 2, problems: [] });
});

test.each([
  ["root-absolute script src", "index.html", '<script src="/_astro/a.js"></script>'],
  ["root-absolute link href", "index.html", '<link href="/_astro/a.css">'],
  ["root-absolute island component-url", "index.html", '<astro-island component-url="/_astro/x.js"></astro-island>'],
  ["root-absolute island renderer-url", "index.html", "<astro-island renderer-url='/_astro/c.js'></astro-island>"],
  ["doubled _astro", "index.html", '<script src="./_astro/_astro/a.js"></script>'],
  ["external https script", "index.html", '<script src="https://cdn.example.com/x.js"></script>'],
  ["external http link", "index.html", '<link rel="stylesheet" href="http://example.com/x.css">'],
  ["protocol-relative script", "index.html", '<script src="//cdn.example.com/x.js"></script>'],
  ["root-absolute path in js", "_astro/a.js", 'fetch("/_astro/b.js")'],
  ["doubled _astro in js", "_astro/a.js", 'import("_astro/_astro/b.js")'],
  ["doubled _astro in css", "_astro/a.css", "url(./_astro/_astro/x.woff2)"],
])("fails on %s, naming the file", (_name, file, text) => {
  write(file, text);
  const { problems } = checkDist(dir);
  expect(problems.length).toBeGreaterThan(0);
  expect(problems.join("\n")).toContain(file);
});

test("an <a href> to an external site is allowed", () => {
  write("index.html", goodPage + '<a href="https://example.com/">x</a>');
  expect(checkDist(dir).problems).toEqual([]);
});

test("no pages is a problem", () => {
  rmSync(path.join(dir, "index.html"));
  rmSync(path.join(dir, "dashboard.html"));
  expect(checkDist(dir).problems.length).toBeGreaterThan(0);
});
