import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// The app and its tooling must work with no internet access: no usage pings or
// version checks from the Astro CLI.
process.env.ASTRO_TELEMETRY_DISABLED = '1';
process.env.ASTRO_DISABLE_UPDATE_CHECK = 'true';

// Dev server -> Apache/XAMPP, where the PHP API lives.
const PHP_TARGET = process.env.PHP_TARGET ?? 'http://localhost:8080/master_aoi';
const php = {
  target: PHP_TARGET,
  changeOrigin: true,
  // PHP's session cookie (admin sign-in) comes back with the Apache path
  // (/master_aoi/); the dev server serves the app at /, so rewrite it or the
  // browser never sends it back.
  cookiePathRewrite: { '/master_aoi/': '/', '/master_aoi': '/' },
};

// https://astro.build/config
export default defineConfig({
  output: 'static',
  build: {
    format: 'file',
    assetsPrefix: '.'
  },
  outDir: '../dist',
  // Its integrations list is fetched from astro.build.
  devToolbar: { enabled: false },
  integrations: [
    react()
  ],
  server: {
    port: 4321
  },
  vite: {
    // Tailwind 4 + daisyUI 5 through the Vite plugin (not @astrojs/tailwind):
    // the themes in src/index.css use the v4/v5 @plugin syntax.
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    build: {
      // Vite's preload helper resolves the relative assetsPrefix against the
      // importing chunk (already in _astro/), requesting _astro/_astro/*.js
      // for lazy-loaded pages. The dynamic imports load the same files fine
      // without it.
      modulePreload: false,
      // The Master Board page chunk is ~680 kB, almost all MUI X DataGrid
      // (same size in aoi-web-php). It is lazy-loaded by that page only and
      // served on the LAN, so allow it rather than warn on every build; a
      // chunk beyond this still warns.
      chunkSizeWarningLimit: 750
    },
    // Same problem for the CSS of a lazy-loaded page: that preload can't be
    // switched off, and a failed one rejects the page's import, so the page
    // never renders. Astro turns every asset URL into "./_astro/<file>"
    // (relative to the page — right for <img src> and the HTML), so here CSS
    // referenced from JS is made relative to the importing chunk instead.
    // Replaces Astro's own renderBuiltUrl (user vite config is merged last);
    // every other URL is returned exactly as before.
    // Assets referenced from a CSS file (the bundled @fontsource fonts) are
    // likewise made relative to that CSS file: every CSS file is emitted into
    // _astro/, next to the assets, so "./_astro/x" would become _astro/_astro/x.
    experimental: {
      renderBuiltUrl(filename, { type, hostType }) {
        if (type !== 'asset') return;
        if (hostType === 'css') return path.posix.relative('_astro', filename);
        if (hostType === 'js' && filename.endsWith('.css')) return { relative: true };
        return `./${filename}`;
      }
    },
    server: {
      proxy: {
        '/api': php,
        // PHP pages at the app root (type: "php" menu links), e.g. /report.php
        '^/[^/]+\\.php(\\?|$)': php
      }
    }
  }
});
