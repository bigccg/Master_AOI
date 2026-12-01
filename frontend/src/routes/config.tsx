import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { ClipboardList, Cpu, ShieldCheck } from 'lucide-react';
import { APP_BASE } from '@/utility/appBase';

const MasterBoardPage = React.lazy(() => import('@/views/MasterBoard/main/Page'));
const ProgramsPage = React.lazy(() => import('@/views/Programs/main/Page'));
const AdminPage = React.lazy(() => import('@/views/Admin/main/Page'));

export interface NavItem {
  label: string;
  href: string;
  type: 'spa' | 'php';
  icon?: LucideIcon;
  badge?: string;
}

export interface NavGroup {
  groupTitle: string;
  items: NavItem[];
}

export interface PageRoute {
  path: string;
  aliases?: string[];
  title: string;
  label: string;
  icon: LucideIcon;
  element: React.ReactNode;
}

export const HOME_PATH = '/index.html';

export const AOI_NAV_GROUPS: NavGroup[] = [
  {
    groupTitle: 'AOI Operations',
    items: [
      { label: 'Master Board', href: 'index.html', type: 'spa', icon: ClipboardList },
      { label: 'AOI Programs', href: 'programs.html', type: 'spa', icon: Cpu },
    ],
  },
  {
    groupTitle: 'Administration',
    items: [
      { label: 'Administrator', href: 'admin.html', type: 'spa', icon: ShieldCheck },
    ],
  },
];

export const PAGE_ROUTES: PageRoute[] = [
  {
    path: HOME_PATH,
    aliases: ['/'],
    title: 'Master Board',
    label: 'Master Board',
    icon: ClipboardList,
    element: <MasterBoardPage />,
  },
  {
    path: '/programs.html',
    title: 'AOI Program Tracker',
    label: 'AOI Programs',
    icon: Cpu,
    element: <ProgramsPage />,
  },
  {
    path: '/admin.html',
    title: 'Administrator',
    label: 'Administrator',
    icon: ShieldCheck,
    element: <AdminPage />,
  },
];

const KNOWN_ROUTE_SEGMENTS = new Set(['index', 'programs', 'admin']);

export const spaPath = (href: string): string => `/${href.replace(/^\/+/, '')}`;

const normalizeRoutePath = (path: string): string => {
  const clean = (path || '/').split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  const stripped =
    APP_BASE && clean.startsWith(APP_BASE) ? clean.slice(APP_BASE.length) || '/' : clean;
  if (stripped === '/' || stripped === '/index' || stripped === '/index.html') return '/';
  const noExt = stripped.replace(/\.html$/, '');
  const seg = noExt.split('/').filter(Boolean).pop() || '';
  if (noExt === `/${seg}`) return `/${seg}`;
  if (KNOWN_ROUTE_SEGMENTS.has(seg)) return seg === 'index' ? '/' : `/${seg}`;
  return noExt || '/';
};

export const isSamePage = (a: string, b: string): boolean =>
  normalizeRoutePath(a) === normalizeRoutePath(b);

export const findPageRoute = (pathname: string): PageRoute | undefined =>
  PAGE_ROUTES.find(
    (route) =>
      isSamePage(route.path, pathname) ||
      Boolean(route.aliases?.some((alias) => isSamePage(alias, pathname))),
  );
