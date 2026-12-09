import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import DrawerMenuFlat from "@/Layout/LayoutDrawer/Components/DrawerMenuFlat";
import DrawerMenuGroup from "@/Layout/LayoutDrawer/Components/DrawerMenuGroup";
import { allRoutes, HOME_PATH } from "@/routes/config";

// SmfApp renders the default page at "/" too (no redirect), so its menu item
// must be highlighted there as well as at HOME_PATH.
const def = allRoutes.find((r) => r.isDefault)!;
const other = allRoutes.find((r) => !r.isDefault && (r.type ?? "spa") === "spa")!;
const isActive = (label: string) =>
  screen.getByText(label).closest("a")!.className.includes("bg-primary");

describe.each(["/", HOME_PATH])("at %s the default menu item is active", (at) => {
  test("flat menu", () => {
    render(
      <MemoryRouter initialEntries={[at]}>
        <DrawerMenuFlat isOpen links={[def, other]} />
      </MemoryRouter>,
    );
    expect(isActive(def.label!)).toBe(true);
    expect(isActive(other.label!)).toBe(false);
  });

  test("group menu", () => {
    render(
      <MemoryRouter initialEntries={[at]}>
        <DrawerMenuGroup isOpen title="Grp" iconPaths={[]} links={[def, other]} />
      </MemoryRouter>,
    );
    expect(isActive(def.label!)).toBe(true);
    expect(isActive(other.label!)).toBe(false);
  });
});
