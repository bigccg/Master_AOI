import type { CSSProperties } from 'react';
import { useEffect } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { appUrl } from '@/utility/appBase';
import { spaPath, isSamePage } from '@/routes/config';

export interface DrawerLinkItem {
  path: string;
  label?: string;
  type?: 'spa' | 'php';
  icon?: unknown;
}

interface DrawerMenuGroupProps {
  index: number;
  isOpen: boolean;
  title: string;
  iconPaths?: { img?: unknown; icon?: unknown }[];
  icon?: unknown;
  links: DrawerLinkItem[];
  expanded: boolean;
  onRowClick: () => void;
  onActive?: () => void;
  closeDrawer?: () => void;
}

const toSrc = (val: unknown): string => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'src' in val) {
    return String((val as { src: string }).src);
  }
  return String(val);
};

const renderIcon = (iconItem: unknown, size = 22, className = 'object-contain shrink-0') => {
  if (!iconItem) return null;
  if (typeof iconItem === 'string' || (typeof iconItem === 'object' && iconItem !== null && 'src' in iconItem)) {
    return <img src={toSrc(iconItem)} alt="" width={size} height={size} className={className} />;
  }
  if (
    typeof iconItem === 'function' ||
    (typeof iconItem === 'object' && iconItem !== null && ('render' in iconItem || '$$typeof' in iconItem))
  ) {
    const IconComp = iconItem as React.ComponentType<{ size?: number; className?: string }>;
    return <IconComp size={size} className={className} />;
  }
  return null;
};

const DrawerMenuGroup = ({
  index,
  isOpen,
  title,
  iconPaths,
  icon,
  links,
  expanded,
  onRowClick,
  onActive,
  closeDrawer,
}: DrawerMenuGroupProps) => {
  const location = useLocation();

  const isLinkActive = (link: DrawerLinkItem) => {
    if (link.type === 'spa') {
      return isSamePage(location.pathname, spaPath(link.path));
    }
    if (typeof window !== 'undefined') {
      return window.location.pathname.endsWith(link.path);
    }
    return false;
  };

  const hasActive = links.some(isLinkActive);

  useEffect(() => {
    if (hasActive) onActive?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const base = Math.min(index * 3, 14);
  const stagger = (n: number) => ({ '--i': Math.min(base + n, 14) }) as CSSProperties;

  return (
    <div className="w-full" data-dw-group={index} data-dw-active={hasActive ? '' : undefined}>
      <div
        role="button"
        tabIndex={0}
        onClick={onRowClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onRowClick();
          }
        }}
        title={isOpen ? undefined : title}
        className={`dw-row flex items-center h-11 rounded-lg cursor-pointer text-nowrap select-none ${
          expanded ? 'dw-row-open' : ''
        }`}
      >
        <span className="w-16 shrink-0 grid place-items-center">
          <span className="dw-chip w-11 h-11 rounded-lg grid place-items-center">
            {iconPaths && iconPaths.length > 0 ? (
              iconPaths.map((path, i) =>
                path.img ? (
                  <img
                    key={i}
                    src={toSrc(path.img)}
                    alt=""
                    width={28}
                    height={28}
                    className="object-contain shrink-0"
                  />
                ) : path.icon ? (
                  renderIcon(path.icon, 24)
                ) : null,
              )
            ) : icon ? (
              renderIcon(icon, 28)
            ) : null}
          </span>
        </span>
        <span className="dw-lbl flex-1 min-w-0 truncate font-bold text-sm" style={stagger(0)}>
          {title}
        </span>
        <span className="dw-lbl shrink-0 pr-3" style={stagger(0)}>
          <ChevronDown size={16} className="dw-chev" />
        </span>
      </div>

      <div className={`dw-sub ${expanded ? 'dw-open' : ''}`}>
        <div className="dw-sub-inner">
          <ul className="ml-6 pt-1 flex flex-col gap-1">
            {links.map((link, k) => {
              const isActive = isLinkActive(link);
              const linkClasses = `relative flex items-center gap-3 px-2 py-1.5 rounded-lg transition-colors duration-200 ${
                isActive
                  ? 'text-primary font-bold'
                  : 'hover:bg-base-300/60 text-base-content/80 font-normal'
              }`;

              const content = (
                <>
                  {renderIcon(link.icon, 20)}
                  <span className="dw-lbl text-sm truncate" style={stagger(1 + k)}>
                    {link.label}
                  </span>
                </>
              );

              return (
                <li key={k}>
                  {link.type === 'spa' ? (
                    <Link
                      to={spaPath(link.path)}
                      onClick={closeDrawer}
                      aria-current={isActive ? 'page' : undefined}
                      className={linkClasses}
                    >
                      {content}
                    </Link>
                  ) : (
                    <a
                      href={appUrl(link.path)}
                      onClick={closeDrawer}
                      aria-current={isActive ? 'page' : undefined}
                      className={linkClasses}
                    >
                      {content}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default DrawerMenuGroup;
