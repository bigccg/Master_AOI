// Run by `npm run deploy` after deploy-clean: copies the build to the root.
// Plain Node (fs.cpSync), so the deploy works wherever Node runs — Windows
// cmd, PowerShell, Git Bash, Linux.
//
// Order matters: _astro/ and _static/ (and any other non-page entry) go
// first, the .html pages last, so a page is never online before the files it
// points at. Old _astro/ files are kept — tabs opened before the deploy still
// ask for them — and removed once they are older than 14 days (a file's
// mtime is refreshed every time a deploy copies it, so only files the build
// no longer has age).
//
//   node scripts/deploy-copy.mjs [distDir] [rootDir]   (default ../dist ..)
import { readdirSync, statSync, rmSync, cpSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_AGE_DAYS = 14;

const isHtml = (name) => name.endsWith(".html");

// Top-level dist entries in copy order: everything else first, pages last.
// Dotfiles (.htaccess, .DS_Store ...) are skipped, as `cp -r dist/*` did: the
// root's own .htaccess must never be overwritten by a build file.
export const copyOrder = (names) => {
  const visible = names.filter((n) => !n.startsWith("."));
  return [...visible.filter((n) => !isHtml(n)), ...visible.filter(isHtml)];
};

// Paths of the files ({ path, mtimeMs }) last modified more than maxAgeDays ago.
export const expiredFiles = (files, now, maxAgeDays) =>
  files.filter((f) => now - f.mtimeMs > maxAgeDays * DAY_MS).map((f) => f.path);

export function copyBuild(distDir, rootDir, copy = cpSync) {
  const order = copyOrder(readdirSync(distDir));
  for (const n of order) copy(path.join(distDir, n), path.join(rootDir, n), { recursive: true, force: true });
  return order;
}

// Deletes the files directly in dir (Astro's _astro/ is flat; subfolders are
// left alone) older than maxAgeDays; returns their names. No `recursive`
// readdir, so any Node >= 18 works.
export function pruneOld(dir, maxAgeDays = MAX_AGE_DAYS, now = Date.now()) {
  if (!existsSync(dir)) return [];
  const files = readdirSync(dir)
    .map((name) => ({ path: name, stat: statSync(path.join(dir, name), { throwIfNoEntry: false }) }))
    .filter((f) => f.stat?.isFile())
    .map((f) => ({ path: f.path, mtimeMs: f.stat.mtimeMs }));
  const expired = expiredFiles(files, now, maxAgeDays);
  for (const rel of expired) rmSync(path.join(dir, rel));
  return expired;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [distDir = "../dist", rootDir = ".."] = process.argv.slice(2);
  const copied = copyBuild(distDir, rootDir);
  console.log(`Copied ${copied.length} entries from ${distDir} to ${rootDir} (pages last)`);
  const pruned = pruneOld(path.join(rootDir, "_astro"));
  console.log(pruned.length ? `Removed ${pruned.length} _astro files older than ${MAX_AGE_DAYS} days` : "No old _astro files");
}
