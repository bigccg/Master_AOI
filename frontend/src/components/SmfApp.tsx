import React, { Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import LayoutDrawer from '@/Layout/LayoutDrawer/Layout.Drawer';
import { PAGE_ROUTES, HOME_PATH } from '@/routes/config';
import { APP_BASE } from '@/utility/appBase';
import { PageTransition, PtPending } from '@/components/PageTransition';

export const SmfApp: React.FC = () => (
  <LayoutDrawer basename={APP_BASE || '/'}>
    <PageTransition>
      <Suspense fallback={<PtPending />}>
        <Routes>
          {PAGE_ROUTES.flatMap(({ path, aliases = [], element }) =>
            [path, ...aliases].map((p) => <Route key={p} path={p} element={element} />),
          )}
          {PAGE_ROUTES.filter((r) => r.path !== HOME_PATH).map(({ path }) => (
            <Route
              key={`${path}-alias`}
              path={path.replace(/\.html$/, '')}
              element={<Navigate to={path} replace />}
            />
          ))}
          <Route path="*" element={<Navigate to={HOME_PATH} replace />} />
        </Routes>
      </Suspense>
    </PageTransition>
  </LayoutDrawer>
);

export default SmfApp;
