import React, { Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import LayoutDrawer from "@/Layout/LayoutDrawer/Layout.Drawer";
import { PageTransition, PtPending } from "@/components/PageTransition";
import { allRoutes, HOME_PATH } from "@/routes/config";
import { APP_BASE } from "@/utility/appBase";
import { aoiProviders, AoiAppBarActions, AoiOverlay, AoiPageGate } from "@/aoi/AoiShell";

// One React app for every page. Each Astro page (index.astro, [page].astro)
// builds to its own HTML file that mounts this, so Apache can serve a hard
// refresh of any page directly (no URL rewriting needed); React Router then
// shows the matching route and handles in-app navigation from there.
// "php" routes are not React pages: the menu opens them with a full load.
//
// The default route's path is HOME_PATH ("/index.html", built by
// index.astro); it is also rendered at "/" (a directory URL serves
// index.html), with no redirect.
//
// The AOI contexts, app bar buttons and admin modal come in through the
// LayoutDrawer slots (aoi/AoiShell.tsx); AoiPageGate holds the page back
// until the AOI bootstrap is loaded (the drawer and app bar stay mounted).

const spaRoutes = allRoutes.filter((r) => (r.type ?? "spa") === "spa");
const defaultRoute = spaRoutes.find((r) => r.isDefault) ?? spaRoutes[0];

export const SmfApp: React.FC = () => (
  <React.StrictMode>
    <LayoutDrawer
      basename={APP_BASE || "/"}
      providers={aoiProviders}
      appBarActions={<AoiAppBarActions />}
      overlay={<AoiOverlay />}
    >
      <PageTransition>
        <Suspense fallback={<PtPending />}>
          <AoiPageGate>
            <Routes>
              <Route path="/" element={defaultRoute.element} />
              {spaRoutes.map(({ path, element }) => (
                <Route key={path} path={path} element={element} />
              ))}
              {/* The Astro dev server also serves pages without ".html". */}
              {spaRoutes.map(({ path }) => (
                <Route
                  key={`${path}-alias`}
                  path={path.replace(/\.html$/, "")}
                  element={<Navigate to={path} replace />}
                />
              ))}
              <Route path="*" element={<Navigate to={HOME_PATH} replace />} />
            </Routes>
          </AoiPageGate>
        </Suspense>
      </PageTransition>
    </LayoutDrawer>
  </React.StrictMode>
);

export default SmfApp;
