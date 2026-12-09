import { useLocation, Link } from "react-router-dom";
import MenuIcon from "./MenuIcon";
import { normalizePath, type AppRoute } from "@/routes/config";
import { appUrl } from "@/utility/appBase";
import { FADE_CLASS, fadeStyle } from "./drawerMotion";

interface DrawerMenuFlatProps {
  isOpen: boolean;
  title?: string;
  iconPaths?: { img: string }[];
  links: AppRoute[];
  closeDrawer?: () => void;
  toggleDrawer?: () => void;
}

const DrawerMenuFlat = ({
  isOpen,
  title,
  iconPaths = [],
  links,
  closeDrawer,
}: // toggleDrawer,
DrawerMenuFlatProps) => {
  const location = useLocation();

  return (
    <div className="w-full">
      {/* Header Optional */}
      {title && isOpen && (
        <div
          className={`flex items-center p-2 rounded-lg select-none ${
            isOpen ? "justify-start" : "justify-center"
          }`}
        >
          {iconPaths.map((path, index) => (
            <MenuIcon key={index} src={path.img} size={26} className="text-primary" />
          ))}
          <span className="font-bold text-sm ml-2 text-base-content/80">
            {title}
          </span>
        </div>
      )}

      {/* Flat Menu List */}
      <ul
        className={`flex flex-col gap-1 transition-all duration-300 ease-in-out ${
          isOpen ? "px-0" : "px-0"
        }`}
      >
        {links.map((link, index) => {
          const isActive = normalizePath(location.pathname) === link.path;
          // fixed icon position in both drawer widths (nav 8px + pl-5 20px, 24px icon -> centred at 40px)
          const className = `flex items-center gap-3 pl-5 pr-3 py-2 rounded-lg transition-colors duration-200 motion-reduce:transition-none text-nowrap
                  ${
                    isActive
                      ? "bg-primary text-primary-content shadow-sm"
                      : "hover:bg-base-300 text-base-content/80"
                  }
                `;
          const content = (
            <>
                {/* 🔹 Icon */}
                {link.icon && (
                  <MenuIcon
                    src={link.icon}
                    size={24}
                    className={`transition-all duration-200 ${isActive ? "scale-110" : ""}`}
                  />
                )}

                {/* 🔹 Label */}
                <span style={fadeStyle(isOpen)} className={`text-sm ${FADE_CLASS} ${isActive ? "font-bold" : "font-normal"}`}>
                  {link.label}
                </span>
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
  );
};

export default DrawerMenuFlat;
