import { Menu } from "lucide-react";
import FujiLogo from "../assets/pic/Fuji.png?url";
import LogoText from "../Components/Other/LogoText";
import { FADE_CLASS, fadeStyle } from "../Components/drawerMotion";

interface DrawerHeaderProps {
  isOpen: boolean;
  toggleDrawer: () => void;
}

// Logo and menu button are always mounted (no swap animation): the button is
// anchored to the right edge, so it glides with the drawer and lands centred
// in the closed drawer (w-20 = 80px: pr-6 24px + btn-sm 32px -> centre at 40px);
// the logo fades / slides out and is clipped by the drawer.
const DrawerHeader = ({ isOpen, toggleDrawer }: DrawerHeaderProps) => {
  return (
    <div className="relative flex items-center h-14 shrink-0 pr-6 border-b border-base-300 overflow-hidden bg-base-200">
      <div
        aria-hidden={!isOpen}
        style={fadeStyle(isOpen, -12)}
        className={`absolute left-3 flex items-center gap-2 font-bold text-lg select-none ${FADE_CLASS} ${
          isOpen ? "" : "pointer-events-none"
        }`}
      >
        <img src={FujiLogo} alt="Fuji Logo" className="w-8 h-8 object-contain" />
        <LogoText text={"FUJIKURA P1"} />
      </div>

      <button
        type="button"
        onClick={toggleDrawer}
        aria-label={isOpen ? "ย่อเมนู" : "ขยายเมนู"}
        aria-expanded={isOpen}
        title={isOpen ? "ย่อเมนู" : "ขยายเมนู"}
        className="ml-auto btn btn-sm btn-ghost btn-circle active:scale-95 transition-transform motion-reduce:transition-none"
      >
        <Menu size={20} />
      </button>
    </div>
  );
};

export default DrawerHeader;
