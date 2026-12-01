import { Link, useLocation } from 'react-router-dom';
import { isSamePage, spaPath } from '@/routes/config';
import type { DrawerLinkItem } from './DrawerMenuGroup';

interface DrawerMenuFlatProps {
  isOpen: boolean;
  title?: string;
  links: DrawerLinkItem[];
  closeDrawer?: () => void;
}

const DrawerMenuFlat = ({ isOpen, title, links, closeDrawer }: DrawerMenuFlatProps) => {
  const { pathname } = useLocation();

  return (
    <div className="w-full">
      {title && isOpen ? (
        <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-base-content/50">
          {title}
        </div>
      ) : null}
      <ul className="flex flex-col gap-1">
        {links.map((link) => {
          const to = spaPath(link.path);
          const active = isSamePage(pathname, to);
          const IconComp = link.icon as React.ComponentType<{ size?: number }> | undefined;
          return (
            <li key={link.path}>
              <Link
                to={to}
                onClick={closeDrawer}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors text-nowrap ${
                  active
                    ? 'bg-primary text-primary-content shadow-xs font-semibold'
                    : 'hover:bg-base-300/60 text-base-content/80'
                } ${!isOpen ? 'justify-center' : 'justify-start'}`}
              >
                {IconComp ? <IconComp size={18} /> : null}
                {isOpen ? <span className="text-sm">{link.label}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default DrawerMenuFlat;
