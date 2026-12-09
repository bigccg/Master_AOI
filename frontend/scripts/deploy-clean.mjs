// Run by `npm run deploy` before the build is copied to the root: removes
// root-level *.html pages that the new build no longer has (a page deleted from
// pages.ts would otherwise stay online). Only top-level files ending in
// ".html" are touched — never folders, symlinks, PHP files or anything else
// (lstat: a broken symlink in the root is skipped, not an error).
//
//   node scripts/deploy-clean.mjs [distDir] [rootDir]   (default ../dist ..)
import { readdirSync, lstatSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const isHtml = (name) => name.endsWith(".html");

// Names in `rootNames` that are .html files not present in `distNames`.
export const staleHtml = (rootNames, distNames) => {
  const built = new Set(distNames.filter(isHtml));
  return rootNames.filter((n) => isHtml(n) && !built.has(n));
};

export function removeStaleHtml(distDir, rootDir) {
  const distNames = readdirSync(distDir);
  // An empty or broken build must not wipe the live pages.
  if (!distNames.some(isHtml)) throw new Error(`deploy-clean: no .html pages in ${distDir}`);
  const rootFiles = readdirSync(rootDir).filter((n) => lstatSync(path.join(rootDir, n)).isFile());
  const stale = staleHtml(rootFiles, distNames);
  for (const n of stale) rmSync(path.join(rootDir, n));
  return stale;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [distDir = "../dist", rootDir = ".."] = process.argv.slice(2);
  const removed = removeStaleHtml(distDir, rootDir);
  console.log(removed.length ? `Removed stale pages: ${removed.join(", ")}` : "No stale pages");
}
