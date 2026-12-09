import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  esbuild: {
    jsx: "automatic",
    jsxImportSource: "react",
  },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./src/vitest.setup.ts"],
    // @mui/x-data-grid 8.11's ESM build imports its own index.css, which
    // Node can't load: let Vite transform the package (CSS is stubbed in tests).
    server: { deps: { inline: ["@mui/x-data-grid"] } },
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.mjs"],
    // Node's own global localStorage (opt-in on Node 22.4+/24, on by default
    // from 25) shadows jsdom's and warns when read without --localstorage-file
    // (next-themes reads it). Turn it off in the test workers so code gets
    // jsdom's localStorage. The flag only exists from Node 22.4; older Nodes
    // reject unknown options, so pass it only when this Node knows it.
    poolOptions: {
      forks: {
        execArgv: process.allowedNodeEnvironmentFlags.has("--experimental-webstorage")
          ? ["--no-experimental-webstorage"]
          : [],
      },
    },
  },
});
