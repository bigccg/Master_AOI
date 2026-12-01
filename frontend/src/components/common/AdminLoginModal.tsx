import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, LogOut, Network, ShieldCheck, ShieldAlert } from 'lucide-react';
import { useBootstrap } from '@/context/BootstrapContext';
import { loginAdmin, loginAdminByIp, logoutAdmin } from '@/utility/Service/API/adminApi';
import { ApiError } from '@/utility/Service/API/apiClient';

export interface AdminLoginModalProps {
  open: boolean;
  onClose: () => void;
}

const AdminLoginModal: React.FC<AdminLoginModalProps> = ({ open, onClose }) => {
  const { isAdmin, adminAuth, data, updateCsrf, setAdminState } = useBootstrap();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lockSeconds, setLockSeconds] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setPassword('');
    setShowPassword(false);
    setErrorMsg('');
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (lockSeconds <= 0) return undefined;
    const id = window.setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockSeconds]);

  if (!open) return null;

  const adminConfigured = data?.admin_configured ?? true;
  const canIpLogin = adminAuth.ip_allowed && adminAuth.mode === 'ip_or_password';
  const showPasswordForm = adminConfigured && adminAuth.mode !== 'ip_only';

  const applyAuthSuccess = (res: {
    csrf?: string;
    is_admin: boolean;
    admin_auth?: typeof adminAuth;
  }) => {
    if (res.csrf) updateCsrf(res.csrf);
    setAdminState(Boolean(res.is_admin), res.admin_auth ?? adminAuth);
  };

  const handleIpSignIn = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await loginAdminByIp();
      applyAuthSuccess(res);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.csrf) updateCsrf(err.csrf);
        setErrorMsg(err.errors[0] || 'ไม่สามารถเข้าสู่ระบบด้วย IP ได้ / IP sign-in failed');
      } else {
        setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ / Connection error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setErrorMsg('กรุณากรอกรหัสผ่านผู้ดูแล / Please enter administrator password.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await loginAdmin(password);
      applyAuthSuccess(res);
      setPassword('');
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.csrf) updateCsrf(err.csrf);
        if (typeof err.locked === 'number' && err.locked > 0) {
          setLockSeconds(err.locked);
        }
        setErrorMsg(err.errors[0] || 'เข้าสู่ระบบไม่สำเร็จ / Sign-in failed');
      } else {
        setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ / Connection error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await logoutAdmin();
      applyAuthSuccess(res);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.csrf) updateCsrf(err.csrf);
        setErrorMsg(err.errors[0] || 'ไม่สามารถออกจากระบบได้ / Sign-out failed');
      } else {
        setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ / Connection error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      open
      className="modal modal-open z-[120]"
      onClick={onClose}
      aria-modal="true"
      aria-label="Administrator Authentication"
    >
      <div className="modal-box max-w-md bg-base-100 border border-base-300 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary/15 text-primary">
              {isAdmin ? <ShieldCheck size={20} /> : <Lock size={20} />}
            </div>
            <div>
              <h3 className="font-bold text-base">
                {isAdmin ? 'ผู้ดูแลระบบ / Administrator Active' : 'เข้าสู่ระบบผู้ดูแล / Admin Sign-In'}
              </h3>
              <p className="text-xs text-base-content/65">
                Auth mode: <span className="font-mono font-semibold">{adminAuth.mode}</span>
              </p>
            </div>
          </div>
          <button type="button" className="btn btn-sm btn-circle btn-ghost" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {errorMsg ? (
          <div role="alert" className="alert alert-error text-xs mb-4 py-2.5">
            <ShieldAlert size={16} className="shrink-0" />
            <div>
              <div>{errorMsg}</div>
              {lockSeconds > 0 ? (
                <div className="font-mono mt-0.5">Locked: {lockSeconds}s remaining</div>
              ) : null}
            </div>
          </div>
        ) : null}

        {isAdmin ? (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-success/10 border border-success/30 text-sm text-base-content">
              <p className="font-semibold text-success mb-1">สถานะผู้ดูแลระบบเปิดใช้งานอยู่</p>
              <p className="text-xs text-base-content/75">
                สิทธิ์ IP & รหัสผ่านถูกจัดการผ่านไฟล์ config/admin.php บนเซิร์ฟเวอร์ (Read-only on Web)
              </p>
            </div>
            <div className="modal-action mt-2">
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                ปิด / Close
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleLogout}
                className="btn btn-error btn-sm gap-1.5"
              >
                <LogOut size={15} />
                ออกจากระบบ / Sign Out
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {!adminConfigured ? (
              <div className="alert alert-warning text-xs">
                <span>
                  ยังไม่ได้ตั้งค่าผู้ดูแลระบบใน config/admin.php บนเซิร์ฟเวอร์ / Administrator access is not configured on the server.
                </span>
              </div>
            ) : null}

            {canIpLogin ? (
              <button
                type="button"
                disabled={submitting}
                onClick={handleIpSignIn}
                className="btn btn-outline btn-primary w-full gap-2"
              >
                <Network size={16} />
                เข้าสู่ระบบด้วย IP ที่อนุญาต / Sign in with Allowed IP
              </button>
            ) : null}

            {adminConfigured && adminAuth.mode === 'ip_only' && !adminAuth.ip_allowed ? (
              <div className="alert alert-info text-xs">
                <span>IP ของเครื่องคุณไม่ได้รับอนุญาตในโหมด ip_only / Client IP not allowlisted for ip_only mode.</span>
              </div>
            ) : null}

            {showPasswordForm ? (
              <form onSubmit={handlePasswordSubmit} className="space-y-3">
                <label className="form-control w-full">
                  <div className="label pt-0">
                    <span className="label-text text-xs font-semibold flex items-center gap-1.5">
                      <KeyRound size={14} /> รหัสผ่านผู้ดูแล / Administrator Password
                    </span>
                  </div>
                  <div className="join w-full">
                    <input
                      ref={inputRef}
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="รหัสผ่านผู้ดูแล / Administrator Password"
                      className="input input-bordered join-item w-full text-sm"
                      autoComplete="current-password"
                      disabled={submitting || lockSeconds > 0}
                    />
                    <button
                      type="button"
                      className="btn btn-square join-item border-base-300"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>

                <div className="modal-action pt-1">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                    ยกเลิก / Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || lockSeconds > 0}
                    className="btn btn-primary btn-sm gap-1.5"
                  >
                    {submitting ? <span className="loading loading-spinner loading-xs" /> : <Lock size={14} />}
                    เข้าสู่ระบบ / Sign In
                  </button>
                </div>
              </form>
            ) : (
              <div className="modal-action pt-1">
                <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                  ปิด / Close
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
};

export default AdminLoginModal;
