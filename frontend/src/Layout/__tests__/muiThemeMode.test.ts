import { muiModeFor, MUI_FONT_FAMILY } from "@/Layout/LayoutDrawer/muiTheme";

// MUI (DataGrid dividers, checkboxes, icons, pagination) follows the daisyUI
// theme: dark when base-100 is dark.
test.each([
  ["#ffffff", "light"],
  ["#f8f7f2", "light"], // calm-day base-100
  ["#1d232a", "dark"], // daisyUI dark base-100
  ["#130d1c", "dark"], // Dark-Purple base-100
  ["#808080", "dark"], // luma 128 < 135
  ["#909090", "light"],
])("base-100 %s -> %s", (hex, mode) => expect(muiModeFor(hex)).toBe(mode));

test.each([null, undefined, "", "red", "#fff"])("unknown base-100 %s -> light", (v) =>
  expect(muiModeFor(v)).toBe("light"),
);

test("MUI font: the app's sans stack, Prompt for Thai, unquoted generic family", () => {
  expect(MUI_FONT_FAMILY).toContain("Prompt");
  expect(MUI_FONT_FAMILY).toMatch(/, sans-serif$/);
  expect(MUI_FONT_FAMILY).not.toContain("'sans-serif'");
});
