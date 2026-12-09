// The Master Board follows the template's daisyUI theme in light and dark mode:
// no hard-coded light colours (white / slate / gray backgrounds, hex or rgb
// literals) and nothing left of AOI's own styling (glass CSS, Font Awesome).
// Colours come from daisyUI classes (bg-base-100, text-error, ...) or the MUI
// theme (which muiTheme.ts builds from the daisyUI theme).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = 'src/views/MasterBoard';
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === '__tests__' ? [] : files(p);
    return /\.(tsx?|css)$/.test(f) ? [p] : [];
  });
const code = (p: string) =>
  readFileSync(p, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const FORBIDDEN: [string, RegExp][] = [
  ['white backgrounds', /\bbg-white\b|\bfrom-white\b|\bwhite\b(?!-space)/],
  ['fixed Tailwind greys', /\b(bg|text|border|ring|from|to|via|divide)-(slate|gray|zinc|neutral|stone)-\d/],
  ['fixed Tailwind hues', /\b(bg|text|border|ring)-(red|emerald|amber|blue|sky|violet|rose|green|yellow)-\d/],
  ['hex colours', /['"`]#[0-9a-f]{3,8}\b/i],
  ['rgb() colours', /\brgba?\(/],
  ['Font Awesome', /\bfa-(solid|regular|brands)\b/],
  ['AOI styles', /aoi\/styles|aoi-board|aoi-search|dm-table|glass-select/],
];

const sources = files(ROOT);

test('there are board sources to check', () => {
  expect(sources.length).toBeGreaterThan(5);
});

test.each(sources)('%s uses theme tokens only', (p) => {
  const text = code(p);
  FORBIDDEN.forEach(([what, re]) => {
    const m = text.match(re);
    expect(m ? `${what}: ${m[0]}` : null).toBeNull();
  });
});

test('AOI stylesheets and Font Awesome are gone', () => {
  expect(() => readdirSync('src/aoi/styles')).toThrow();
  expect(() => readdirSync('src/aoi/webfonts')).toThrow();
  expect(readFileSync('src/layouts/SmfLayout.astro', 'utf8')).not.toMatch(/fontawesome|aoi\/styles/);
});
