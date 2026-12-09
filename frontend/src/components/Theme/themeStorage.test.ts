// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { THEME_STORAGE_KEY, DEFAULT_THEME } from "./themeStorage";

const layout = readFileSync(fileURLToPath(new URL("../../layouts/SmfLayout.astro", import.meta.url)), "utf8");

test("the pre-paint script uses the ThemeProvider storage key and default", () => {
  expect(layout).toContain(`localStorage.getItem("${THEME_STORAGE_KEY}")`);
  expect(layout).toContain(`var theme = "${DEFAULT_THEME}";`);
});
