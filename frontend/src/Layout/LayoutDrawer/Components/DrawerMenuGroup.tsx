import { useLocation, Link } from "react-router-dom";
import MenuIcon from "./MenuIcon";
import { ChevronDown } from "lucide-react";
import { useState, useEffect } from "react";
import { normalizePath, type AppRoute } from "@/routes/config";
import { appUrl } from "@/utility/appBase";
import { DRAWER_EASE, DRAWER_MS, FADE_CLASS, fadeStyle } from "./drawerMotion";

export type MenuBadge = {
  count: number;
  tone: "error" | "warning";
  title?: string;
};

interface DrawerMenuGroupProps {
  isOpen: boolean;
  title: string;
  iconPaths: { img: string }[];
  links: AppRoute[];
  badges?: Record<string, MenuBadge | undefined>;
  closeDrawer?: () => void;
  toggleDrawer?: () => void;
  defaultExpanded?: boolean; // sub-menu open at first (default true)
}

// Smooth motion (drawerMotion.ts): the group icon keeps one position in both
// drawer widths (nav p-2 8px + pl-[18px] = 26px, a 28px icon -> centred in the
// 80px closed drawer), so it never jumps; title and chevron fade; the
// sub-menu stays mounted and animates its height (grid rows 0fr <-> 1fr),
// hidden (visibility) once collapsed so it is out of the tab order.
const DrawerMenuGroup = ({
  isOpen,
  title,
  iconPaths,
  links,
  badges,
  closeDrawer,
  toggleDrawer,
  defaultExpanded = true,
}: DrawerMenuGroupProps) => {
  const location = useLocation();
  const [expanded, setExpanded] = useState(defaultExpanded);

  useEffect(() => {
    if (!isOpen) setExpanded(false);
  }, [isOpen]);

  const handleClick = () => {
    if (!isOpen && toggleDrawer) {
      // drawer widens and the sub-menu unfolds together, on the same curve
      toggleDrawer();
      setExpanded(true);
    } else {
      setExpanded((prev) => !prev);
    }
  };

  const panelId = `drawer-submenu-${title}`;
  const motion = { transitionTimingFunction: DRAWER_EASE, transitionDuration: `${DRAWER_MS}ms` };

  return (
    <div className="w-full">
      {/* Header Group */}
      <button
        type="button"
        onClick={handleClick}
        aria-expanded={expanded}
        aria-controls={panelId}
        title={isOpen ? undefined : title}
        className={`flex w-full items-center gap-3 py-2 pl-[18px] pr-2 rounded-lg cursor-pointer text-left hover:bg-base-300 transition-colors duration-200 motion-reduce:transition-none ${
          expanded ? "bg-base-300" : ""
        }`}
      >
        {iconPaths.map((path, index) => (
          <MenuIcon key={index} src={path.img} size={28} className="text-primary" />
        ))}
        <span style={fadeStyle(isOpen)} className={`font-bold text-sm ${FADE_CLASS}`}>
          {title}
        </span>
        <span style={fadeStyle(isOpen)} className={`ml-auto ${FADE_CLASS}`} aria-hidden="true">
          <ChevronDown
            size={16}
            style={motion}
            className={`transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`}
          />
        </span>
      </button>

      {/* Sub-menu: height animates via grid rows; visibility switches at the end of collapsing */}
      <div
        id={panelId}
        data-testid={panelId}
        style={{
          gridTemplateRows: expanded ? "1fr" : "0fr",
          visibility: expanded ? "visible" : "hidden",
          transitionProperty: "grid-template-rows, visibility",
          ...motion,
        }}
        className="grid motion-reduce:transition-none"
      >
        <ul className="min-h-0 overflow-hidden ml-6 flex flex-col gap-1">
          <li aria-hidden="true" className="h-0.5" />
          {links.map((link, index) => {
            const isActive = normalizePath(location.pathname) === link.path;
            const badge = badges?.[link.path];
            const badgeTone = badge?.tone === "error" ? "badge-error" : "badge-warning";
            const className = `flex items-center gap-3 px-2 py-1.5 rounded-lg transition-colors duration-200 motion-reduce:transition-none ${
              isActive ? "bg-primary text-primary-content" : "hover:bg-base-300"
            }`;
            const content = (
              <>
                {link.icon && (
                  <MenuIcon src={link.icon} size={24} />
                )}
                <span
                  style={fadeStyle(isOpen)}
                  className={`text-sm ${FADE_CLASS} ${isActive ? "font-bold" : "font-normal text-base-content/80"}`}
                >
                  {link.label}
                </span>
                {badge && badge.count > 0 ? (
                  <span
                    style={fadeStyle(isOpen)}
                    title={badge.title}
                    className={`ml-auto badge badge-xs font-mono font-bold ${badgeTone} ${FADE_CLASS}`}
                  >
                    {badge.count > 99 ? "99+" : badge.count}
                  </span>
                ) : null}
              </>
            );
            return (
              <li key={index}>
                {link.type === "php" ? (
                  // Not a React page: full page load of the PHP file.
                  <a href={appUrl(link.path.slice(1))} className={className}>
                    {content}
                  </a>
                ) : (
                  <Link to={link.path} onClick={closeDrawer} className={className}>
                    {content}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};

export default DrawerMenuGroup;
