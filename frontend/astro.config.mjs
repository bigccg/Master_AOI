import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

process.env.ASTRO_TELEMETRY_DISABLED = '1';
process.env.ASTRO_DISABLE_UPDATE_CHECK = 'true';

const apiProxyTarget =
  process.env.PUBLIC_API_PROXY_TARGET || 'http://localhost:8080/aoi-web-php';

export default defineConfig({
  output: 'static',
  outDir: '../dist',
  devToolbar: { enabled: false },
  integrations: [react()],
  build: {
    format: 'file',
    assetsPrefix: '.',
  },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    build: {
      modulePreload: false,
    },
    experimental: {
      renderBuiltUrl(filename, { type, hostType }) {
        if (type !== 'asset') return;
        if (hostType === 'js' && filename.endsWith('.css')) {
          return { relative: true };
        }
        return `./${filename}`;
      },
    },
    server: {
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
          cookiePathRewrite: {
            '/aoi-web-php/': '/',
          },
        },
      },
    },
  },
});
