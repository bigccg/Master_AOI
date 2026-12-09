// Drawer icon: a Carbon icon (assets/icon/menuDrawer/carbon/*.svg, the Carbon set of
// shadcn.io/icons) painted with the current text colour through a CSS mask, so it
// follows the active theme (light / dark) and the active / hover colours of its item.
interface MenuIconProps {
  src: string;
  size: number;
  className?: string;
}

const MenuIcon = ({ src, size, className = "" }: MenuIconProps) => (
  <span
    aria-hidden="true"
    className={`inline-block shrink-0 bg-current ${className}`}
    style={{
      width: size,
      height: size,
      maskImage: `url("${src}")`,
      WebkitMaskImage: `url("${src}")`,
      maskRepeat: "no-repeat",
      WebkitMaskRepeat: "no-repeat",
      maskSize: "contain",
      WebkitMaskSize: "contain",
      maskPosition: "center",
      WebkitMaskPosition: "center",
    }}
  />
);

export default MenuIcon;
