// The page-transition curtain is labelled twice: by the inline boot script in
// SmfLayout.astro (first load, before React) and by ROUTE_META in
// PageTransition.tsx (in-app navigation). Both must say the same per page.
import { readFileSync } from 'node:fs';

const layout = readFileSync('src/layouts/SmfLayout.astro', 'utf8');
const pt = readFileSync('src/components/PageTransition.tsx', 'utf8');

// 'index.html': ['Title', 'sub', 'code'],
const bootLabels = Object.fromEntries(
  [...layout.matchAll(/'([a-z]+\.html)':\s*\['([^']*)',\s*'([^']*)',\s*'([^']*)'\]/g)].map(
    ([, file, title, sub, code]) => [`/${file}`, { title, sub, code }],
  ),
);

// '/index.html': { title: '..', sub: '..', code: '..' },
const routeMeta = Object.fromEntries(
  [
    ...pt.matchAll(
      /'(\/[a-z]+\.html)':\s*\{\s*title:\s*'([^']*)',\s*sub:\s*'([^']*)',\s*code:\s*'([^']*)',?\s*\}/g,
    ),
  ].map(([, path, title, sub, code]) => [path, { title, sub, code }]),
);

test('boot script and ROUTE_META label the same pages the same way', () => {
  expect(Object.keys(routeMeta).sort()).toEqual(['/admin.html', '/dummy.html', '/index.html', '/programs.html', '/spi.html']);
  expect(bootLabels).toEqual(routeMeta);
});
