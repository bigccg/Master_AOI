// The page-transition curtain is markup in SmfLayout.astro, styled by
// PageTransition.css. The boot script and PageTransition.tsx reach it only
// through #pt-root, --pt-p, .pt-on / .pt-done and the data-pt-* hooks, so a
// restyle must keep those and leave no unstyled or orphaned classes behind.
import { readFileSync } from 'node:fs';

const layout = readFileSync('src/layouts/SmfLayout.astro', 'utf8');
const css = readFileSync('src/components/PageTransition.css', 'utf8');

// #pt-root and everything inside it, up to the boot script that follows.
const start = layout.indexOf('id="pt-root"');
const curtain = layout.slice(start, layout.indexOf('<script is:inline>', start));

const curtainClasses = [
  ...new Set([...curtain.matchAll(/class="([^"]+)"/g)].flatMap(([, list]) => list.split(/\s+/))),
];

// Body of the first CSS rule whose selector list is exactly `selector`.
const ruleBody = (selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
};

test('curtain keeps each hook the boot script and PageTransition write to, once', () => {
  for (const hook of ['data-pt-pct', 'data-pt-route', 'data-pt-sub', 'data-pt-code', 'data-pt-status']) {
    expect(curtain.split(hook).length - 1, hook).toBe(1);
  }
});

test('curtain is the liquid orb: the liquid level and the edge bar follow --pt-p', () => {
  expect(curtainClasses).toEqual(expect.arrayContaining(['lo-orb', 'lo-liquid', 'lo-bar-fill']));
  expect(ruleBody('.lo-liquid')).toMatch(/height:[^;]*var\(--pt-p\)/);
  expect(ruleBody('.lo-bar-fill')).toMatch(/transform:[^;]*var\(--pt-p\)/);
});

test('every class in the curtain markup has a rule in PageTransition.css', () => {
  const unstyled = curtainClasses.filter((c) => !new RegExp(`\\.${c}(?![\\w-])`).test(css));
  expect(unstyled).toEqual([]);
});

test('PageTransition.css has no curtain rules for classes the markup no longer uses', () => {
  // .pt-on / .pt-done are toggled by script; .pt-inline / .pt-il* belong to the inline loader.
  const scripted = ['pt-on', 'pt-done'];
  const orphans = [...new Set([...css.matchAll(/\.((?:pt|lo)-[\w-]+)/g)].map(([, c]) => c))].filter(
    (c) => !curtainClasses.includes(c) && !scripted.includes(c) && !/^pt-(inline|il)/.test(c) && c !== 'pt-r',
  );
  expect(orphans).toEqual([]);
});

// User 2026-12-07: Light Glass is the curtain of the "light" theme (exact
// palette, also when no theme is set); every other theme gets the same glass
// recoloured from its own daisyUI tokens.
const lum = (hex: string) => {
  const n = parseInt(hex, 16);
  return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};
const LIGHT_SEL = ':root[data-theme="light"] .pt-root,\n:root:not([data-theme]) .pt-root';

test('light theme: exact Light Glass palette (pale background, navy ink, light scheme)', () => {
  const light = ruleBody(LIGHT_SEL);
  expect(light).toMatch(/color-scheme:\s*light/);
  const bg = /--lg-bg:\s*#([0-9a-f]{6})/i.exec(light)?.[1];
  const ink = /--lg-ink:\s*#([0-9a-f]{6})/i.exec(light)?.[1];
  expect(bg && lum(bg)).toBeGreaterThan(0.85);
  expect(ink && lum(ink)).toBeLessThan(0.2);
  expect(css).not.toMatch(/#07061a/i);
});

test('other themes: the palette comes from the theme tokens', () => {
  const root = ruleBody('.pt-root');
  for (const token of ['--color-base-200', '--color-base-content', '--color-primary', '--color-secondary', '--color-info', '--color-success']) {
    expect(root, token).toContain(`var(${token})`);
  }
  expect(root).toMatch(/color-scheme:\s*inherit/); // light / dark from the theme
});

test('curtain colours go through the --lg-* palette, no fixed colours outside it', () => {
  const curtainCss = css.slice(css.indexOf('/* Background light */'), css.indexOf('[data-pt-focused]'));
  expect(curtainCss).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(\s*\d/i);
  expect(ruleBody('.lo-pill')).toMatch(/backdrop-filter:\s*blur/);
});
