interface DrawerFooterProps {
  isOpen: boolean;
}

const DrawerFooter = ({ isOpen }: DrawerFooterProps) => {
  const year = new Date().getFullYear();
  return (
    <div className="relative shrink-0 p-3 border-t border-base-300 bg-base-100 overflow-hidden select-none text-nowrap">
      <div className="dw-lbl flex flex-col text-left leading-tight text-xs text-base-content/70">
        <span className="font-semibold text-base-content/90">© {year} MASTER AOI</span>
        <span className="text-[11px] opacity-70">Fujikura Electronics (Thailand) Ltd.</span>
        <span className="text-[11px] opacity-80">All rights reserved. Developed by SMF Team.</span>
      </div>
      {!isOpen ? (
        <div className="dw-rail-lbl absolute inset-0 grid place-items-center text-[11px] font-semibold text-base-content/60">
          © SMF
        </div>
      ) : null}
    </div>
  );
};

export default DrawerFooter;
