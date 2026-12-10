// The AOI parts of the app shell, plugged into the template's LayoutDrawer
// slots by SmfApp (the template's Layout files stay app-agnostic):
//  - aoiProviders: BootstrapProvider around the whole shell (drawer, app bar,
//    page, overlay). Its page comes from the route (programs.html -> 'programs',
//    every other page -> 'board'), and so does the data line (spi.html ->
//    'spi', dataLine.tsx: DataLineProvider for the page, line of the bootstrap); the board's starting zone / sheet are the
//    ?zone= / ?sheet= of the URL, read one by one (never the whole query
//    string: ?page= there is AOI's table paging).
//  - AoiAppBarActions: empty — the administrator buttons (sign-in, Zone & Shelf manager, backup,
//    sign-out) moved to the Administrator page (views/Admin). AOI's live clock card and Live Sync
//    badge are left out on purpose (user decision); the pages still sync in the background (useLiveSync).
//  - AoiPageGate: around the routed page; loading / load error show there.
//  - AoiOverlay: the admin sign-in modal (opened by the Administrator page, or by api/client.ts when an
//    admin endpoint answers 401 / 403) and the backup window (opened from the Administrator page).
import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { BootstrapGate, BootstrapProvider, useBootstrapState } from './BootstrapContext';
import { DataLineProvider, lineOfPath } from './dataLine';
import AdminLoginModal from './AdminLoginModal';
import BackupManager from '@/views/MasterBoard/components/BackupManager';
import type { BootstrapPage } from './types';

export const pageOfPath = (pathname: string): BootstrapPage => {
  if (/\/programs(\.html)?$/.test(pathname)) return 'programs';
  if (/\/pm(\.html)?$/.test(pathname)) return 'pm';
  return 'board';
};

function AoiProviders({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const q = new URLSearchParams(search);
  const line = lineOfPath(pathname);
  return (
    <DataLineProvider line={line}>
      <BootstrapProvider
        page={pageOfPath(pathname)}
        zone={q.get('zone') ?? undefined}
        sheet={q.get('sheet') ?? undefined}
        line={line}
      >
        {children}
      </BootstrapProvider>
    </DataLineProvider>
  );
}

export const aoiProviders = (children: ReactNode): ReactNode => <AoiProviders>{children}</AoiProviders>;

// Around the routed page (SmfApp): spinner / AOI load error + retry in the
// content area until the bootstrap is in; drawer and app bar stay mounted.
export const AoiPageGate = BootstrapGate;

// The app bar carries no administrator buttons any more: sign-in, Zone & Shelf manager, backup and
// sign-out all live on the Administrator page (views/Admin). api/client.ts still opens the sign-in popup
// when an admin endpoint answers 401 / 403.
export const AoiAppBarActions = () => null;

export const AoiOverlay = () => {
  const { refresh } = useBootstrapState();
  return (
    <>
      <AdminLoginModal onSignedIn={refresh} />
      <BackupManager />
    </>
  );
};
