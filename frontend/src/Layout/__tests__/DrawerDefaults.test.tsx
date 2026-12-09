import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import LayoutDrawer from "@/Layout/LayoutDrawer/Layout.Drawer";
import DrawerMenuGroup from "@/Layout/LayoutDrawer/Components/DrawerMenuGroup";
import { allRoutes } from "@/routes/config";

// Menu groups start open, and the drawer starts closed on
// narrow screens (below the lg breakpoint, 1072px).

test("a menu group starts expanded", () => {
  render(
    <MemoryRouter>
      <DrawerMenuGroup isOpen title="Grp" iconPaths={[]} links={allRoutes} />
    </MemoryRouter>,
  );
  expect(screen.getByText(allRoutes[0].label!)).toBeInTheDocument();
});

test("a menu group can start collapsed", () => {
  render(
    <MemoryRouter>
      <DrawerMenuGroup isOpen title="Grp" iconPaths={[]} links={allRoutes} defaultExpanded={false} />
    </MemoryRouter>,
  );
  // stays mounted (height animation) but hidden
  expect(screen.getByText(allRoutes[0].label!)).not.toBeVisible();
});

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

// The drawer shows group titles only when open (closed: mounted, faded out).
test.each([
  [true, true],
  [false, false],
])("wide screen %s -> drawer open %s", async (wide, open) => {
  if (!window.matchMedia) window.matchMedia = (() => ({})) as unknown as typeof window.matchMedia;
  mockMatchMedia(wide);
  await act(async () => {
    render(<LayoutDrawer basename="/" />);
  });
  const title = screen.getByText("AOI Operations");
  if (open) expect(title).toBeVisible();
  else expect(title).not.toBeVisible();
  vi.restoreAllMocks();
});
