import { FADE_CLASS, fadeStyle } from "../Components/drawerMotion";

interface DrawerFooterProps {
  isOpen: boolean;
}

// Both texts stay mounted and cross-fade (no pop-in on load, no remount on toggle).
const DrawerFooter = ({ isOpen }: DrawerFooterProps) => {
  const year = new Date().getFullYear();
  return (
    <div className="relative h-14 shrink-0 p-3 border-t border-base-300 bg-base-100 overflow-hidden text-xs text-base-content/70">
      <div aria-hidden={!isOpen} style={fadeStyle(isOpen)} className={`flex flex-col text-left leading-tight ${FADE_CLASS}`}>
        <span className="font-semibold text-base-content/90">© {year} Smart Fectory P1</span>
        <span className="text-[11px] opacity-70">Fujikura Electronics (Thailand) Ltd.</span>
      </div>
      <div aria-hidden={isOpen} className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-[11px] text-base-content/50">
        <span style={fadeStyle(!isOpen, 6)} className={`inline-block ${FADE_CLASS}`}>
          © {year} SMF
        </span>
      </div>
    </div>
  );
};

export default DrawerFooter;
