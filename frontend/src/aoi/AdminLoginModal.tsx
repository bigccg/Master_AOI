// Administrator sign-in popup, after AOI components/popups/admin-login-modal.php
// (markup and texts) and assets/js/components/admin-auth.js (behaviour):
//  - opened with openAdminLogin() (AOI openAdminLoginModal): cleared error,
//    empty hidden password, focus on the password field;
//  - empty password -> AOI's message, no request;
//  - POST api/admin_auth.php { action: 'login', password, csrf }; the answer's
//    token becomes the page token; success -> close, flash the server message,
//    onSignedIn (the shell reloads the bootstrap: isAdmin + token; if that
//    fails, an error flash with AOI's network-error text);
//  - failure -> the server's error text as is (wrong password with attempts
//    left, temporary lock, not configured), password selected for retyping;
//  - Esc / Cancel close (openAdminLogin resolves false); Enter submits.
// Mounted once, in the app shell overlay (aoi/AoiShell.tsx).
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { CircleAlert, Eye, EyeOff, Loader2, Lock, ShieldHalf } from 'lucide-react';
import { adminLogin } from './api/endpoints';
import { closeAdminLogin, isAdminLoginOpen, openAdminLogin, subscribeAdminLogin } from './adminLoginStore';
import { showFlash } from './flash';
import { MSG } from './messages';

export { openAdminLogin };

const T = {
  title: 'เข้าสู่ระบบผู้ดูแล',
  subtitle: 'สำหรับจัดการโซน, Shelf และระบบสำรองข้อมูล / Administrator Sign-in',
  label: 'รหัสผ่านผู้ดูแล',
  placeholder: 'กรอกรหัสผ่านผู้ดูแล...',
  toggle: 'แสดง/ซ่อนรหัสผ่าน',
  cancel: 'ยกเลิก / Cancel',
  submit: 'เข้าสู่ระบบ / Sign in',
  checking: 'กำลังตรวจสอบ...',
  empty: 'กรุณากรอกรหัสผ่านผู้ดูแล / Please enter administrator password.',
  failed: 'รหัสผ่านไม่ถูกต้อง หรือเซสชันหมดอายุ กรุณาลองใหม่',
  network: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบเครือข่าย / Network error.',
  signedIn: 'เข้าสู่ระบบผู้ดูแลสำเร็จ',
} as const;

type Props = { onSignedIn?: () => void | Promise<void> };

export default function AdminLoginModal({ onSignedIn }: Props) {
  const open = useSyncExternalStore(subscribeAdminLogin, isAdminLoginOpen, isAdminLoginOpen);
  return open ? <AdminLoginDialog onSignedIn={onSignedIn} /> : null;
}

// Mounted fresh on every open, so the form starts empty (openAdminLoginModal's reset).
function AdminLoginDialog({ onSignedIn }: Props) {
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 150);
    return () => clearTimeout(t);
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!password.trim()) {
      setError(T.empty);
      return;
    }
    setBusy(true);
    setError('');
    let ok = false;
    try {
      const res = await adminLogin(password);
      if (res.success) {
        ok = true;
        showFlash('ok', res.message || T.signedIn);
      } else {
        setError(res.error || T.failed);
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    } catch (err) {
      console.error('Admin login error:', err);
      setError(T.network);
    } finally {
      setBusy(false);
    }
    if (ok) {
      closeAdminLogin(true);
      try {
        await onSignedIn?.();
      } catch (err) {
        // Signed in, but the page could not reload its data (isAdmin, token):
        // say so instead of leaving the header in the signed-out state silently.
        console.error('Admin login: reload after sign-in failed:', err);
        showFlash('err', MSG.networkError);
      }
    }
  };

  return (
    <div
      className="gm-overlay no-print fixed inset-0 z-[1300] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) closeAdminLogin(false);
      }}
    >
      <div
        className="gm-window sm w-full max-w-sm rounded-2xl border border-base-300 bg-base-100 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-login-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            closeAdminLogin(false);
          }
        }}
      >
        <div className="p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100/80 text-xl text-emerald-600 shadow-inner">
            <ShieldHalf size={22} aria-hidden="true" />
          </div>
          <h3 id="admin-login-title" className="text-base font-bold tracking-tight text-base-content">
            {T.title}
          </h3>
          <p className="mb-4 text-xs text-base-content/60">{T.subtitle}</p>

          {error ? (
            <div
              role="alert"
              className="mb-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-left text-xs text-rose-700"
            >
              <CircleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="leading-relaxed">{error}</span>
            </div>
          ) : null}

          <form onSubmit={submit} autoComplete="off" noValidate>
            <div className="mb-4 text-left">
              <label htmlFor="admin-login-password" className="mb-1 block text-xs font-semibold text-base-content/80">
                {T.label} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  ref={inputRef}
                  type={visible ? 'text' : 'password'}
                  id="admin-login-password"
                  name="password"
                  required
                  placeholder={T.placeholder}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input input-sm w-full pr-9 font-mono text-xs"
                />
                <button
                  type="button"
                  title={T.toggle}
                  aria-label={T.toggle}
                  tabIndex={-1}
                  onClick={() => setVisible((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-base-content/40 hover:text-base-content/70"
                >
                  {visible ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-base-200 pt-2">
              <button type="button" className="btn btn-ghost btn-sm text-xs" onClick={() => closeAdminLogin(false)}>
                {T.cancel}
              </button>
              <button
                type="submit"
                disabled={busy}
                aria-label={T.submit}
                className="btn btn-sm gap-1.5 border-0 bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {busy ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : null}
                <span>{busy ? T.checking : T.submit}</span>
              </button>
            </div>
          </form>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-base-200 px-4 py-1.5 text-[10px] text-base-content/50">
          <span className="inline-flex items-center gap-1 font-semibold">
            <Lock size={9} aria-hidden="true" />
            ADMIN AUTH
          </span>
          <span>
            AJAX <b>→</b> Zero Reload
          </span>
          <span>
            <kbd>Esc</kbd> ปิด <kbd>Enter</kbd> ยืนยัน
          </span>
        </div>
      </div>
    </div>
  );
}
