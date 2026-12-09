// Checks an Astro build before it is copied into the htdocs folder.
// The app must work from any folder (/master_aoi/, /tmpl_test/, ...) and with
// no internet access, so every built file must use relative asset URLs and
// load no script or stylesheet from another host.
//
//   node scripts/check-dist.mjs [dir]   (default ../dist)
//   -> "OK <n> pages" and exit 0, or one line per problem and exit 1.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// <script src=...> / <link href=...> pointing at another host.
const EXTERNAL_TAG = /<(script|link)\b[^>]*?\b(src|href)\s*=\s*["']?(https?:\/\/|\/\/)/gi;

const rules = {
  html: [
    // Any attribute: src, href, and the island's component-url / renderer-url /
    // before-hydration-url.
    [/=\s*["']?\/_astro\//gi, 'root-absolute "/_astro/" URL (breaks outside the web root)'],
    [/_astro\/_astro\//g, 'doubled "_astro/_astro/" path'],
    [EXTERNAL_TAG, "script/stylesheet loaded from another host"],
  ],
  js: [
    [/["'`]\/_astro\//g, 'root-absolute "/_astro/" URL (breaks outside the web root)'],
    [/_astro\/_astro\//g, 'doubled "_astro/_astro/" path'],
  ],
  css: [[/_astro\/_astro\//g, 'doubled "_astro/_astro/" path']],
};

const list = (dir, ext) =>
  existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(ext)).map((f) => path.join(dir, f)) : [];

export function checkDist(dir) {
  const pages = list(dir, ".html");
  const astro = path.join(dir, "_astro");
  const files = [
    ...pages.map((f) => [f, rules.html]),
    ...list(astro, ".js").map((f) => [f, rules.js]),
    ...list(astro, ".css").map((f) => [f, rules.css]),
  ];
  const problems = [];
  if (pages.length === 0) problems.push(`${dir}: no .html pages found`);
  for (const [file, fileRules] of files) {
    const text = readFileSync(file, "utf8");
    for (const [re, why] of fileRules) {
      re.lastIndex = 0;
      const m = re.exec(text);
      if (m) problems.push(`${path.relative(dir, file)}: ${why}: ${text.slice(m.index, m.index + 80)}`);
    }
  }
  return { pages: pages.length, problems };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const dir = process.argv[2] ?? "../dist";
  const { pages, problems } = checkDist(dir);
  if (problems.length) {
    console.error(`check-dist FAIL (${dir}):`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log(`OK ${pages} pages`);
}
