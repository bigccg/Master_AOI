import type { CSSProperties } from 'react';
import FujiLogo from '../assets/pic/Fuji.png';
import LogoText from '../Components/Other/LogoText';

interface DrawerHeaderProps {
  isOpen: boolean;
  toggleDrawer: () => void;
}

const DrawerHeader = ({ isOpen, toggleDrawer }: DrawerHeaderProps) => {
  const logoSrc = (FujiLogo as { src?: string })?.src || String(FujiLogo);

  return (
    <div className="relative h-14 shrink-0 overflow-hidden border-b border-base-300 bg-base-200">
      <div
        className="absolute inset-y-0 left-3 flex items-center gap-2 font-bold text-lg text-nowrap select-none"
        aria-hidden={!isOpen}
      >
        <img src={logoSrc} alt="Fuji Logo" className="dw-logo w-8 h-8 object-contain" />
        <span className="dw-lbl" style={{ '--i': 0 } as CSSProperties}>
          <LogoText text="MASTER AOI" />
        </span>
      </div>

      <button
        type="button"
        onClick={toggleDrawer}
        className="dw-ham"
        aria-label={isOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={isOpen}
      >
        <span className="dw-ham-box" aria-hidden="true">
          <span className="dw-ham-line" />
          <span className="dw-ham-line" />
          <span className="dw-ham-line" />
        </span>
      </button>
    </div>
  );
};

export default DrawerHeader;
