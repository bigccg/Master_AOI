import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useLocation } from 'react-router-dom';
import { ShieldCheck, ShieldOff } from 'lucide-react';
import DrawerMenuGroup, { type DrawerLinkItem } from '../Components/DrawerMenuGroup';
import { AOI_NAV_GROUPS } from '@/routes/config';
import { useBootstrap } from '@/context/BootstrapContext';
import { useHeaderActions } from '@/context/HeaderActionsContext';

import productionPic from '@/assets/icon/menuDrawer/production/production-app.png';
import dashboardPic from '@/assets/icon/menuDrawer/dashboard/dashboard.png';

interface DrawerMenuProps {
  isOpen: boolean;
  toggleDrawer: () => void;
}

const toSrc = (img: unknown): string =>
  img && typeof img === 'object' && 'src' in img ? String((img as { src: string }).src) : String(img || '');

const GROUP_ICONS = [toSrc(productionPic), toSrc(dashboardPic)];

function placePill(
  nav: HTMLElement,
  pill: HTMLElement,
  isOpen: boolean,
  expanded: boolean[],
  first: boolean,
) {
  const groups = Array.from(nav.querySelectorAll<HTMLElement>(':scope > [data-dw-group]'));
  const active = groups.findIndex((g) => g.hasAttribute('data-dw-active'));
  if (active < 0) {
    pill.classList.remove('dw-pill-on');
    return;
  }
  const rowOf = (g: HTMLElement) => g.querySelector<HTMLElement>('.dw-row')!;
  const listOf = (g: HTMLElement) => g.querySelector<HTMLElement>('.dw-sub ul')!;
  const gap = parseFloat(getComputedStyle(nav).rowGap) || 0;

  let top = groups[0].offsetTop;
  for (let i = 0; i < active; i++) {
    top +=
      rowOf(groups[i]).offsetHeight +
      (isOpen && expanded[i] ? listOf(groups[i]).offsetHeight : 0) +
      gap;
  }

  const g = groups[active];
  const row = rowOf(g);
  const W = row.offsetWidth;
  const H = row.offsetHeight;
  const link = g.querySelector<HTMLElement>('a[aria-current="page"]');
  let x = row.offsetLeft;
  let y = top;
  let w = W;
  let h = H;

  if (!isOpen) {
    const chip = g.querySelector<HTMLElement>('.dw-chip')!;
    x = row.offsetLeft + chip.offsetLeft;
    w = chip.offsetWidth;
    h = chip.offsetHeight;
  } else if (expanded[active] && link) {
    const ul = listOf(g);
    x = link.offsetLeft;
    y = top + row.offsetHeight + (link.offsetTop - ul.offsetTop);
    w = link.offsetWidth;
    h = link.offsetHeight;
  }

  const v = Math.max(0, (H - h) / 2);
  if (first) pill.classList.add('dw-noanim');
  pill.style.width = `${W}px`;
  pill.style.height = `${H}px`;
  pill.style.transform = `translate(${x}px, ${y - v}px)`;
  pill.style.clipPath = `inset(${v}px ${Math.max(0, W - w)}px ${v}px 0px round 0.5rem)`;
  pill.classList.add('dw-pill-on');
  if (first) {
    pill.getBoundingClientRect();
    pill.classList.remove('dw-noanim');
  }
}

function useActivePill(
  navRef: RefObject<HTMLElement | null>,
  pillRef: RefObject<HTMLSpanElement | null>,
  isOpen: boolean,
  expanded: boolean[],
  pathname: string,
) {
  const placed = useRef(false);
  useLayoutEffect(() => {
    const nav = navRef.current;
    const pill = pillRef.current;
    if (!nav || !pill) return;
    placePill(nav, pill, isOpen, expanded, !placed.current);
    placed.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, expanded, pathname]);

  useEffect(() => {
    const onResize = () => {
      if (navRef.current && pillRef.current) {
        placePill(navRef.current, pillRef.current, isOpen, expanded, true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [isOpen, expanded, navRef, pillRef]);
}

const DrawerMenu = ({ isOpen, toggleDrawer }: DrawerMenuProps) => {
  const [expanded, setExpanded] = useState<boolean[]>(() => AOI_NAV_GROUPS.map(() => true));
  const { pathname } = useLocation();
  const { isAdmin } = useBootstrap();
  const { openAdminModal } = useHeaderActions();
  const navRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  useActivePill(navRef, pillRef, isOpen, expanded, pathname);

  const setGroup = (i: number, next: (prev: boolean) => boolean) =>
    setExpanded((prev) => prev.map((v, k) => (k === i ? next(v) : v)));

  const onRowClick = (i: number) => {
    if (!isOpen) {
      toggleDrawer();
      setGroup(i, () => true);
    } else {
      setGroup(i, (v) => !v);
    }
  };

  return (
    <nav ref={navRef} className="relative flex-1 flex flex-col gap-2 p-2 overflow-y-auto overflow-x-hidden">
      <span ref={pillRef} className="dw-pill" aria-hidden="true" />
      {AOI_NAV_GROUPS.map((g, i) => (
        <DrawerMenuGroup
          key={g.groupTitle}
          index={i}
          isOpen={isOpen}
          title={g.groupTitle}
          iconPaths={[{ img: GROUP_ICONS[i % GROUP_ICONS.length] }]}
          links={g.items.map(
            (item): DrawerLinkItem => ({
              label: item.label,
              path: item.href,
              type: item.type,
              icon: item.icon,
            }),
          )}
          expanded={expanded[i]}
          onRowClick={() => onRowClick(i)}
          onActive={() => setGroup(i, () => true)}
        />
      ))}

      <div className="mt-auto pt-2 border-t border-base-300/70">
        <button
          type="button"
          onClick={openAdminModal}
          title={isAdmin ? 'Administrator Signed In' : 'Sign In as Administrator'}
          className="dw-row w-full flex items-center h-11 rounded-lg cursor-pointer text-nowrap select-none text-left"
        >
          <span className="w-16 shrink-0 grid place-items-center">
            <span
              className={`dw-chip w-10 h-10 rounded-lg grid place-items-center ${
                isAdmin ? 'text-success bg-success/10' : 'text-base-content/70'
              }`}
            >
              {isAdmin ? <ShieldCheck size={20} /> : <ShieldOff size={20} />}
            </span>
          </span>
          <span className="dw-lbl flex-1 min-w-0 truncate text-sm font-semibold">
            {isAdmin ? 'Admin Active' : 'Admin Sign-In'}
          </span>
        </button>
      </div>
    </nav>
  );
};

export default DrawerMenu;
