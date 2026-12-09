import React, { createContext, useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { APP_BASE } from '@/utility/appBase';
import { allRoutes, HOME_PATH } from '@/routes/config';

// Pages this app renders: HOME_PATH ("/index.html", also "/") plus every
// React ("spa") route, all flat "/<file>.html" files. "php" routes are full
// page loads and are left to the browser.
const PAGE_PATHS: string[] = [
  HOME_PATH,
  ...allRoutes.filter((r) => (r.type ?? 'spa') === 'spa').map((r) => r.path),
];

// "/master_aoi/x.html?q#h", "/x.html", "/x" (Astro dev) -> "/x"; "/", "/index", "/index.html" -> "/".
const normalizeRoutePath = (path: string): string => {
  const clean = (path || '/').split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  const stripped =
    APP_BASE && clean.startsWith(APP_BASE) ? clean.slice(APP_BASE.length) || '/' : clean;
  const noExt = stripped.replace(/\.html$/, '');
  return noExt === '/index' ? '/' : noExt || '/';
};

const isSamePage = (a: string, b: string): boolean =>
  normalizeRoutePath(a) === normalizeRoutePath(b);

const findPagePath = (pathname: string): string | undefined =>
  PAGE_PATHS.find((p) => isSamePage(p, pathname));

const MIN_SHOW = 480;
const CAP = 92;
const HOLD_AT_FULL = 180;
const LIFT = 340;
const COVER_MS = 260;
const GRACE = 250;
const NET_CAP = 8000;
const SAFETY_MS = 15000;

interface RouteMeta {
  title: string;
  sub: string;
  code: string;
}

const FALLBACK_META: RouteMeta = {
  title: 'MASTER AOI',
  sub: 'กำลังเตรียมระบบตรวจสอบ',
  code: 'SMF // AOI SYSTEM',
};

// Keep in sync with the boot script's label map M in layouts/SmfLayout.astro.
const ROUTE_META: Record<string, RouteMeta> = {
  '/index.html': {
    title: 'Master Board',
    sub: 'กำลังเตรียมข้อมูลบอร์ดและตำแหน่ง Rack',
    code: 'MOD-01 // BOARD & RACK',
  },
  '/spi.html': {
    title: 'Master SPI',
    sub: 'กำลังเตรียมข้อมูลบอร์ดและตำแหน่ง Rack',
    code: 'MOD-01 // BOARD & RACK',
  },
  '/dummy.html': {
    title: 'Master Dummy',
    sub: 'กำลังเตรียมข้อมูลบอร์ดและตำแหน่ง Rack',
    code: 'MOD-01 // BOARD & RACK',
  },
  '/programs.html': {
    title: 'AOI Program Tracker',
    sub: 'กำลังซิงก์สถานะงานสร้างโปรแกรม AOI',
    code: 'MOD-02 // 4-STAGE PIPELINE',
  },
  '/admin.html': {
    title: 'Administrator',
    sub: 'กำลังตรวจสอบสิทธิ์และการตั้งค่าระบบ',
    code: 'MOD-03 // SYSTEM CONTROL',
  },
};

const STATUS_LOADING = 'กำลังปรับเทียบ • CALIBRATING';
const STATUS_READY = 'พร้อมใช้งาน • READY';

const metaFor = (path: string): RouteMeta => {
  const page = findPagePath(path);
  if (page && ROUTE_META[page]) return ROUTE_META[page];
  const title = page && allRoutes.find((r) => r.path === page)?.Title;
  return title ? { ...FALLBACK_META, title } : FALLBACK_META;
};

declare global {
  interface Window {
    __pt?: { boot: boolean; p: number; set: (v: number) => void };
    __ptFetchPatched?: boolean;
  }
}

const net = {
  open: typeof window !== 'undefined' && Boolean(window.__pt?.boot),
  total: 0,
  done: 0,
  epoch: 0,
};
const netListeners = new Set<() => void>();

if (typeof window !== 'undefined' && !window.__ptFetchPatched) {
  window.__ptFetchPatched = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (...args: Parameters<typeof fetch>) => {
    const counted = net.open;
    const epoch = net.epoch;
    if (counted) net.total++;
    const req = nativeFetch(...args);
    const end = () => {
      if (counted && epoch === net.epoch) {
        net.done++;
        netListeners.forEach((fn) => fn());
      }
    };
    req.then(end, end);
    return req;
  };
}

interface Ctl {
  pending: (delta: 1 | -1) => void;
  fail: () => void;
}
const PtContext = createContext<Ctl | null>(null);

export const PtPending: React.FC = () => {
  const ctl = useContext(PtContext);
  useLayoutEffect(() => {
    ctl?.pending(1);
    return () => ctl?.pending(-1);
  }, [ctl]);
  return null;
};

const STALE_CHUNK =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i;
const RELOAD_KEY = 'smf:stale-chunk-reload';

function reloadForNewBuild(err: unknown): boolean {
  if (!(err instanceof Error) || !STALE_CHUNK.test(err.message)) return false;
  try {
    const last = JSON.parse(sessionStorage.getItem(RELOAD_KEY) || 'null') as {
      path: string;
      at: number;
    } | null;
    if (last && last.path === location.pathname && Date.now() - last.at < 60_000) return false;
    sessionStorage.setItem(RELOAD_KEY, JSON.stringify({ path: location.pathname, at: Date.now() }));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

class PtErrorBoundary extends React.Component<
  { resetKey: string; onError: () => void; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    if (reloadForNewBuild(err)) return;
    console.error('[PageTransition] page failed to load', err);
    this.props.onError();
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        className="alert alert-error max-w-lg mx-auto mt-10 flex-col items-start gap-3"
      >
        <span>โหลดหน้านี้ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง / Failed to load this page.</span>
        <button type="button" className="btn btn-sm" onClick={() => window.location.reload()}>
          โหลดหน้าใหม่ / Reload
        </button>
      </div>
    );
  }
}

export const PageTransition: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const navRef = useRef(navigate);
  navRef.current = navigate;

  const sentinelRef = useRef<HTMLSpanElement>(null);

  const s = useRef({
    active: false,
    waiting: false,
    from: pathname,
    now: pathname,
    pending: 0,
    t0: 0,
    p: 0,
    token: 0,
    ticker: 0,
    timers: [] as number[],
    safety: 0,
    gate: 0,
    netCap: 0,
    navTimer: 0,
  }).current;

  const getRoot = () => document.getElementById('pt-root');

  const setProgress = (v: number) => {
    s.p = v;
    const root = getRoot();
    root?.style.setProperty('--pt-p', v.toFixed(1));
    const pct = root?.querySelector('[data-pt-pct]');
    if (pct) pct.textContent = String(Math.round(v));
  };

  const setText = (attr: string, text: string) => {
    const el = getRoot()?.querySelector(`[${attr}]`);
    if (el) el.textContent = text;
  };

  const setLabels = (path: string | null) => {
    const m = path === null ? FALLBACK_META : metaFor(path);
    setText('data-pt-route', m.title);
    setText('data-pt-sub', m.sub);
    setText('data-pt-code', m.code);
  };

  const setDone = (done: boolean) => {
    getRoot()?.classList.toggle('pt-done', done);
    setText('data-pt-status', done ? STATUS_READY : STATUS_LOADING);
  };

  const clearTimers = () => {
    s.timers.forEach(clearTimeout);
    s.timers = [];
    clearTimeout(s.gate);
    clearTimeout(s.netCap);
    s.gate = s.netCap = 0;
  };

  const later = (fn: () => void, ms: number) => {
    s.timers.push(window.setTimeout(fn, ms));
  };

  const focusContent = () => {
    const el = sentinelRef.current?.nextElementSibling as HTMLElement | null;
    if (!el) return;
    const active = document.activeElement;
    if (active && active !== el && el.contains(active)) return;
    el.setAttribute('tabindex', '-1');
    el.setAttribute('data-pt-focused', '');
    el.focus({ preventScroll: true });
  };

  const target = () => {
    if (s.now === s.from) return 10;
    if (s.pending > 0) return 60;
    if (net.open) return 70;
    return net.total ? 70 + 22 * Math.min(1, net.done / net.total) : 90;
  };

  const startTicker = () => {
    clearInterval(s.ticker);
    s.ticker = window.setInterval(() => {
      const t = Math.min(CAP, target());
      if (t > s.p) setProgress(Math.min(t, s.p + (t - s.p) * 0.3 + 0.2));
    }, 100);
  };

  const finish = () => {
    if (!s.active || !s.waiting) return;
    s.waiting = false;
    net.open = false;
    clearTimeout(s.safety);
    const token = ++s.token;
    clearTimers();
    clearInterval(s.ticker);

    setProgress(100);
    setDone(true);
    const hold = Math.max(HOLD_AT_FULL, MIN_SHOW - (performance.now() - s.t0));
    later(() => {
      const root = getRoot();
      root?.classList.remove('pt-on');
      root?.setAttribute('aria-hidden', 'true');
      focusContent();
      later(() => {
        if (token !== s.token) return;
        s.active = false;
        setDone(false);
        setLabels(null);
        setProgress(0);
      }, LIFT);
    }, hold);
  };

  const begin = (from: string, dest: string) => {
    const root = getRoot();
    if (!root) return;
    s.from = from;
    s.waiting = true;
    s.t0 = performance.now();
    s.token++;
    clearTimers();
    clearTimeout(s.safety);

    net.epoch++;
    net.total = net.done = 0;
    net.open = true;

    if (!root.classList.contains('pt-on') || s.p >= 100) setProgress(0);
    setDone(false);
    setLabels(dest);
    root.classList.add('pt-on');
    root.setAttribute('aria-hidden', 'false');
    s.active = true;

    startTicker();
    s.safety = window.setTimeout(finish, SAFETY_MS);
  };

  const tryFinish = () => {
    if (!s.waiting || s.now === s.from || s.pending > 0) return;
    if (net.open) {
      if (!s.gate) {
        s.gate = window.setTimeout(() => {
          s.gate = 0;
          net.open = false;
          s.netCap = window.setTimeout(finish, NET_CAP);
          tryFinish();
        }, GRACE);
      }
      return;
    }
    if (net.done < net.total) return;
    const token = s.token;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (token === s.token && s.pending === 0) finish();
      }),
    );
  };

  const ctl = useRef<Ctl>({
    pending: (d) => {
      s.pending = Math.max(0, s.pending + d);
      if (s.pending === 0) tryFinish();
    },
    fail: () => {
      s.pending = 0;
      s.from = '';
      s.t0 = -MIN_SHOW;
      net.open = false;
      finish();
    },
  }).current;

  useEffect(() => {
    netListeners.add(tryFinish);
    const boot = window.__pt;
    if (boot?.boot && getRoot()) {
      boot.boot = false;
      s.from = '';
      s.waiting = true;
      s.active = true;
      s.t0 = 0;
      setLabels(window.location.pathname);
      setProgress(Math.max(boot.p, 30));
      startTicker();
      s.safety = window.setTimeout(finish, SAFETY_MS);
      tryFinish();
    }
    return () => {
      netListeners.delete(tryFinish);
      clearTimers();
      clearInterval(s.ticker);
      clearTimeout(s.safety);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const prevPath = useRef(pathname);
  useEffect(() => {
    s.now = pathname;
    if (prevPath.current !== pathname) {
      if (!s.waiting) begin(prevPath.current, pathname);
      else setLabels(pathname);
      prevPath.current = pathname;
      tryFinish();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || !url.pathname.startsWith(APP_BASE)) return;
      const to = url.pathname.slice(APP_BASE.length) || '/';
      if (!findPagePath(to)) return;
      if (isSamePage(to, s.now) && !s.waiting) return;
      e.preventDefault();
      e.stopPropagation();
      clearTimeout(s.navTimer);
      if (!s.waiting) begin(s.now, to);
      else setLabels(to);
      s.navTimer = window.setTimeout(() => {
        if (isSamePage(to, s.now)) {
          s.from = '';
          tryFinish();
        } else {
          navRef.current(to + url.search + url.hash);
        }
      }, COVER_MS);
    };
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      clearTimeout(s.navTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <PtContext.Provider value={ctl}>
      <span ref={sentinelRef} hidden />
      <PtErrorBoundary resetKey={pathname} onError={ctl.fail}>
        {children}
      </PtErrorBoundary>
    </PtContext.Provider>
  );
};

export default PageTransition;
