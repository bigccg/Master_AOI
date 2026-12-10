import DrawerMenuGroup, { type MenuBadge } from "../Components/DrawerMenuGroup";
import DrawerMenuItemExternal from "../Components/DrawerMenuItemExternal";

import { pagePath, routes_aoi, routes_spi, routes_dummy, routes_admin, routes_External } from "@/routes/config";
import { useOptionalBootstrapState } from "@/aoi/BootstrapContext";

import aoi_group from "@/assets/icon/menuDrawer/carbon/image-search.svg?url";
import spi_group from "@/assets/icon/menuDrawer/carbon/chip.svg?url";
import dummy_group from "@/assets/icon/menuDrawer/carbon/copy-file.svg?url";
import admin_group from "@/assets/icon/menuDrawer/carbon/user-admin.svg?url";

interface DrawerMenuProps {
  isOpen: boolean;
  toggleDrawer: () => void;
}

const DrawerMenu = ({ isOpen, toggleDrawer }: DrawerMenuProps) => {
  const boot = useOptionalBootstrapState();
  const pmSummary = boot?.value?.data.pmSummary;
  const aoiBadges: Record<string, MenuBadge | undefined> | undefined =
    pmSummary && pmSummary.action_needed > 0
      ? {
          [pagePath("pm")]: {
            count: pmSummary.action_needed,
            tone: pmSummary.overdue > 0 ? "error" : "warning",
            title: `เลยกำหนด ${pmSummary.overdue} · ถึงรอบเดือนนี้ ${pmSummary.due_this_month} · ใกล้ถึงรอบ ${pmSummary.due_soon}`,
          },
        }
      : undefined;

  return (
    <nav className="flex-1 flex flex-col gap-2 p-2 overflow-y-auto">
      <DrawerMenuGroup
        isOpen={isOpen}
        toggleDrawer={toggleDrawer}
        title="AOI Operations"
        iconPaths={[{ img: aoi_group }]} // รูปหัวข้อหลัก
        links={routes_aoi}
        badges={aoiBadges}
      />
      <DrawerMenuGroup
        isOpen={isOpen}
        toggleDrawer={toggleDrawer}
        title="SPI Operations"
        iconPaths={[{ img: spi_group }]}
        links={routes_spi}
      />
      <DrawerMenuGroup
        isOpen={isOpen}
        toggleDrawer={toggleDrawer}
        title="Dummy Operations"
        iconPaths={[{ img: dummy_group }]}
        links={routes_dummy}
      />
      <DrawerMenuGroup
        isOpen={isOpen}
        toggleDrawer={toggleDrawer}
        title="Administration"
        iconPaths={[{ img: admin_group }]} // รูปหัวข้อหลัก
        links={routes_admin}
      />

      {routes_External.map((link) => (
        <DrawerMenuItemExternal
          key={link.path}
          icon={link.icon ?? ""}
          label={link.label ?? link.Title ?? link.path}
          href={link.path}
          isOpen={isOpen}
          newTab
        />
      ))}
    </nav>
  );
};

export default DrawerMenu;
