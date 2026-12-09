// Flash toast messages (top-right), after AOI assets/js/components/flash-toast.js,
// shown with SweetAlert2 instead of AOI's hand-made #flash-container:
//  - kinds ok / warn / err; unknown kinds fall back to err (styles[type] ?? styles.err)
//  - shown 4 s, warn 6 s
//  - err is announced as an alert, the others as a status (role="alert" / "status")
//  - the message is plain text (AOI escapes it with h())
// Motion follows core/glass-popup.js: no pop-in / pop-out animation when the
// user prefers reduced motion (GM_REDUCED).
import Swal, { type SweetAlertIcon } from 'sweetalert2';

export type FlashKind = 'ok' | 'warn' | 'err';

const ICON: Record<FlashKind, SweetAlertIcon> = { ok: 'success', warn: 'warning', err: 'error' };

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function showFlash(kind: FlashKind, message: string): void {
  const k: FlashKind = kind in ICON ? kind : 'err';
  const reduced = prefersReducedMotion();
  // SweetAlert2's instance is a thenable with .then() / .finally() but no .catch();
  // .then() returns a native Promise so rejections are safely swallowed.
  void Swal.fire({
    toast: true,
    position: 'top-end',
    icon: ICON[k],
    titleText: message,
    showConfirmButton: false,
    timer: k === 'warn' ? 6000 : 4000,
    customClass: { popup: 'no-print aoi-flash' },
    ...(reduced ? { showClass: { popup: '' }, hideClass: { popup: '' } } : {}),
    didOpen: (popup) => popup.setAttribute('role', k === 'err' ? 'alert' : 'status'),
  })
    .then(() => undefined)
    .catch(() => undefined);
}
