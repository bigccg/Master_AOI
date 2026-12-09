// Directory the app is served from: "/master_aoi" on Apache, "" on the Astro
// dev server. Every page is a flat file at that level (index.html,
// dashboard_iot.html, ...), so it is the directory of the document that was
// loaded — read once here, before client-side navigation changes the path.
export const computeAppBase = (pathname: string): string =>
  pathname.replace(/\/[^/]*$/, "");

export const APP_BASE: string =
  typeof window === "undefined" ? "" : computeAppBase(window.location.pathname);

// Absolute URL for a file at the app root (PHP pages, api/*.php).
export const appUrl = (path: string): string =>
  `${APP_BASE}/${path.replace(/^\//, "")}`;
