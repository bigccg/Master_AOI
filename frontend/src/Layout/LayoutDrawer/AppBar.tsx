import { useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import ThemeSwitcher from "@/components/Theme/ThemeSwitcher";
import { findRouteDocumentTitle, findRouteTitle } from "@/routes/config";
import LogoText from "@/Layout/LayoutDrawer/Components/Other/LogoText";
import SearchBar from "@/Layout/LayoutDrawer/Components/Other/SearchBar"; // ✅ เรียกใช้ที่แยกไว้

interface AppBarProps {
  // App-specific buttons (the LayoutDrawer appBarActions slot).
  actions?: ReactNode;
}

const AppBar = ({ actions }: AppBarProps) => {
  const location = useLocation();

  const title = findRouteTitle(location.pathname) ?? "Smart Factory Dashboard";

  // The .html file's <title> is only right for the page that was loaded;
  // in-app navigation (React Router) must update it too, with the same
  // string (the route's documentTitle, else its title).
  const documentTitle = findRouteDocumentTitle(location.pathname) ?? title;
  useEffect(() => {
    document.title = documentTitle;
  }, [documentTitle]);

  return (
    <div
      data-testid="app-bar"
      className="relative flex items-center bg-base-200 px-3 border-b border-base-300 h-14"
    >
      {/* Title */}
      <h1
        className="
    absolute left-1/2 top-1/2 
    -translate-x-1/2 -translate-y-1/2 
    font-bold text-base sm:text-lg lg:text-xl 
    text-center truncate 
    max-w-[70%] sm:max-w-[50%]
    text-base-content/90
    drop-shadow-sm
    hidden lg:block   /* 👈 ซ่อนบน sm/md — แสดงเฉพาะ lg ขึ้นไป */
  "
      >
        <LogoText text={title} />
      </h1>

      {/* App actions + Search bar + Theme switch */}
      <div className="ml-auto flex items-center gap-2">
        {actions}
        <SearchBar /> {/* ✅ Component แยกออกมา */}
        <ThemeSwitcher />
      </div>
    </div>
  );
};

export default AppBar;
