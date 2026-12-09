// Administrator sign-in, shown on the Administrator page until someone is signed in.
// A full-width frosted band (revealed from its centre line) over a slowly breathing defect heat matrix.
// Colours come from the active daisyUI theme, so every theme gets a matching band. Light follows the pointer.
import { useEffect, useRef } from 'react';
import { Lock, LogIn } from 'lucide-react';

const CELL = 22;
const GAP = 3;
const PITCH = CELL + GAP;

type Props = {
  /** false = the server has no administrator password; null = not known yet */
  configured: boolean | null;
  onSignIn: () => void;
};

function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function themeColor(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

const prefersReducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const SignInBand = ({ configured, onSignIn }: Props) => {
  const hostRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);

  // Defect heat matrix behind the band.
  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!host || !canvas || !ctx) return undefined; // jsdom has no canvas

    const reduce = prefersReducedMotion();
    let cols = 0;
    let rows = 0;
    let w = 0;
    let h = 0;
    let value = new Float32Array(0);
    let phase = new Float32Array(0);
    let base = '';
    let ok = '';
    let warn = '';
    let bad = '';
    let raf = 0;
    let last = 0;

    const readColors = () => {
      base = themeColor('--color-base-content', '#888');
      ok = themeColor('--color-success', '#3ddc9f');
      warn = themeColor('--color-warning', '#e0a020');
      bad = themeColor('--color-error', '#e5484d');
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
          const i = y * cols + x;
          const v = value[i];
          if (v > 0.14) {
            ctx.fillStyle = v > 0.7 ? bad : v > 0.42 ? warn : ok;
            ctx.globalAlpha = Math.min(1, 0.25 + v) * (reduce ? 1 : 0.8 + 0.2 * Math.sin(t / 1500 + phase[i]));
          } else {
            ctx.fillStyle = base;
            ctx.globalAlpha = 0.09;
          }
          ctx.fillRect(x * PITCH, y * PITCH, CELL, CELL);
        }
      }
      ctx.globalAlpha = 1;
    };

    const build = () => {
      const rect = host.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / PITCH);
      rows = Math.ceil(h / PITCH);
      const r = rng(55);
      const spots = Array.from({ length: 9 }, () => [r() * cols, r() * rows, 3 + r() * 7, 0.5 + r() * 0.5]);
      value = new Float32Array(cols * rows);
      phase = new Float32Array(cols * rows);
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
          let v = r() * 0.1;
          for (const [sx, sy, sr, sw] of spots) {
            const d = ((x - sx) ** 2 * 0.55 + (y - sy) ** 2) / (sr * sr);
            v = Math.max(v, Math.exp(-d) * sw * (0.55 + r() * 0.45));
          }
          value[y * cols + x] = v;
          phase[y * cols + x] = r() * 6.28;
        }
      }
      readColors();
      draw(performance.now());
    };

    const loop = (ts: number) => {
      if (!document.hidden && ts - last > 66) {
        draw(ts);
        last = ts;
      }
      raf = requestAnimationFrame(loop);
    };

    build();
    if (!reduce) raf = requestAnimationFrame(loop);

    const resize = new ResizeObserver(build);
    resize.observe(host);
    const theme = new MutationObserver(() => {
      readColors();
      draw(performance.now());
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      theme.disconnect();
    };
  }, []);

  // Light on the glass follows the pointer, eased so it never overshoots.
  useEffect(() => {
    const host = hostRef.current;
    const band = bandRef.current;
    if (!host || !band || prefersReducedMotion()) return undefined;
    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let raf = 0;
    const step = () => {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      band.style.setProperty('--lx', `${cx.toFixed(0)}px`);
      band.style.setProperty('--ly', `${cy.toFixed(0)}px`);
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.4 ? requestAnimationFrame(step) : 0;
    };
    const move = (e: PointerEvent) => {
      const r = band.getBoundingClientRect();
      tx = e.clientX - r.left;
      ty = e.clientY - r.top;
      if (!raf) raf = requestAnimationFrame(step);
    };
    host.addEventListener('pointermove', move);
    return () => {
      host.removeEventListener('pointermove', move);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section ref={hostRef} className="relative isolate flex min-h-[70vh] items-center overflow-hidden" aria-labelledby="admin-signin-title">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 -z-10 h-full w-full" />
      <div
        ref={bandRef}
        className="relative w-full border-y border-base-content/15 bg-base-100/60 py-8 shadow-[inset_0_1px_0_color-mix(in_oklab,var(--color-base-content)_12%,transparent)] backdrop-blur-xl backdrop-saturate-150 [animation:band-open_1.1s_cubic-bezier(.22,1,.36,1)_both] motion-reduce:[animation:none]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 mix-blend-soft-light"
          style={{ background: 'radial-gradient(320px circle at var(--lx, 50%) var(--ly, 50%), rgba(255,255,255,.3), transparent 62%)' }}
        />
        <div className="relative mx-auto flex max-w-4xl flex-wrap items-center gap-5 px-4">
          <div className="grid size-16 shrink-0 place-items-center rounded-[18px] bg-base-100/30 ring-1 ring-base-content/15">
            <Lock size={28} strokeWidth={1.7} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 basis-60">
            <h1 id="admin-signin-title" className="text-2xl font-bold leading-snug text-balance">
              เข้าสู่ระบบผู้ดูแล
            </h1>
            <p className="mt-0.5 text-sm text-base-content/60">Administrator sign-in · จัดการโซน, Shelf และสำรองข้อมูล</p>
          </div>
          {configured === false ? (
            <p role="alert" className="flex-1 basis-72 rounded-xl border border-error/50 bg-base-100/30 px-4 py-3 text-sm leading-relaxed text-error">
              ยังไม่ได้ตั้งรหัสผ่านผู้ดูแล / Administrator password is not configured.
            </p>
          ) : (
            <button type="button" className="btn btn-success h-12 gap-2 rounded-2xl px-7 text-base max-md:w-full" onClick={onSignIn}>
              <LogIn size={18} aria-hidden="true" />
              เข้าสู่ระบบ
            </button>
          )}
        </div>
      </div>
    </section>
  );
};

export default SignInBand;
