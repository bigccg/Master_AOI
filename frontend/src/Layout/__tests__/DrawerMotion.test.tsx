// Sidebar open / close motion (user 2026-12-07: "ลื่นๆ สมูทๆ ไม่เด้ง"):
// nothing is mounted / unmounted when the drawer toggles (the old header swapped
// the logo and the menu button with an exit-then-enter animation, labels popped
// in and out), only width / opacity / transform animate, on one ease-out curve
// with no overshoot, and reduced motion turns the transitions off.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import LayoutDrawer from "@/Layout/LayoutDrawer/Layout.Drawer";
import DrawerMenuGroup from "@/Layout/LayoutDrawer/Components/DrawerMenuGroup";
import { DRAWER_EASE } from "@/Layout/LayoutDrawer/Components/drawerMotion";
import { routes } from "@/routes/config";

const mockMatchMedia = (wide: boolean) =>
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches: query === "(min-width: 1072px)" ? wide : false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );

async function renderOpen() {
  if (!window.matchMedia) window.matchMedia = (() => ({})) as unknown as typeof window.matchMedia;
  mockMatchMedia(true);
  await act(async () => {
    render(<LayoutDrawer basename="/" />);
  });
}

afterEach(() => vi.restoreAllMocks());

test("no-overshoot ease-out curve (no spring / back easing)", () => {
  const m = /^cubic-bezier\(([^)]+)\)$/.exec(DRAWER_EASE);
  expect(m).not.toBeNull();
  const [x1, y1, x2, y2] = m![1].split(",").map(Number);
  expect([x1, x2].every((x) => x >= 0 && x <= 1)).toBe(true);
  expect([y1, y2].every((y) => y >= 0 && y <= 1)).toBe(true); // y > 1 would overshoot ("เด้ง")
});

test("the drawer animates its width only, with that curve, and not under reduced motion", async () => {
  await renderOpen();
  const drawer = screen.getByTestId("app-drawer");
  expect(drawer.className).toContain("transition-[width]");
  expect(drawer.className).not.toContain("transition-all");
  expect(drawer.className).toContain("motion-reduce:transition-none");
  expect(drawer.style.transitionTimingFunction).toBe(DRAWER_EASE);
});

test("toggling keeps the logo, the menu button and the labels mounted; closed labels fade out", async () => {
  await renderOpen();
  const button = screen.getByRole("button", { name: "ย่อเมนู" });
  const logo = screen.getByAltText("Fuji Logo");
  const group = screen.getByText("AOI Operations");
  expect(button).toHaveAttribute("aria-expanded", "true");
  expect(group).toBeVisible();

  fireEvent.click(button);
  expect(screen.getByRole("button", { name: "ขยายเมนู" })).toBe(button); // same element, no swap
  expect(button).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByAltText("Fuji Logo")).toBe(logo);
  expect(screen.getByText("AOI Operations")).toBe(group);
  expect(group).not.toBeVisible(); // opacity 0 while closed
  expect(screen.getByTestId("app-drawer")).toHaveAttribute("data-open", "false");

  fireEvent.click(button);
  expect(group).toBeVisible();
});

test("a sub-menu opens / closes by animating its height; its links stay mounted", async () => {
  render(
    <MemoryRouter>
      <DrawerMenuGroup isOpen title="Grp" iconPaths={[]} links={routes} />
    </MemoryRouter>,
  );
  const link = screen.getByText(routes[0].label!);
  const panel = screen.getByTestId("drawer-submenu-Grp");
  expect(panel.style.gridTemplateRows).toBe("1fr");
  fireEvent.click(screen.getByText("Grp"));
  expect(screen.getByText(routes[0].label!)).toBe(link);
  expect(panel.style.gridTemplateRows).toBe("0fr");
  expect(link).not.toBeVisible();
});
