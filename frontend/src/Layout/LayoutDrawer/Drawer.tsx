import DrawerHeader from "./Drawer.Config/DrawerHeader";
import DrawerMenu from "./Drawer.Config/DrawerMenu";
import DrawerFooter from "./Drawer.Config/DrawerFooter";
import { DRAWER_EASE, DRAWER_MS } from "./Components/drawerMotion";

interface DrawerProps {
  isOpen: boolean;
  toggleDrawer: () => void;
}

// Width-only transition on one no-overshoot curve (drawerMotion.ts); the
// content inside never remounts, it fades. overflow-hidden clips the labels
// while the drawer is narrow; shrink-0 keeps w-68 / w-20 exact.
const Drawer = ({ isOpen, toggleDrawer }: DrawerProps) => {
  return (
    <div
      data-testid="app-drawer"
      data-open={isOpen ? "true" : "false"}
      style={{ transitionTimingFunction: DRAWER_EASE, transitionDuration: `${DRAWER_MS}ms`, willChange: "width" }}
      className={`bg-base-200 border-r border-base-300 shrink-0 overflow-hidden flex flex-col
      transition-[width] motion-reduce:transition-none ${isOpen ? "w-68" : "w-20"}`}
    >
      <DrawerHeader isOpen={isOpen} toggleDrawer={toggleDrawer} />
      <DrawerMenu isOpen={isOpen} toggleDrawer={toggleDrawer} />
      <DrawerFooter isOpen={isOpen} />
    </div>
  );
};

export default Drawer;
