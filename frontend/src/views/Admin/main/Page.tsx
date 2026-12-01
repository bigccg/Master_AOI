import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Network,
  Server,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useBootstrap } from '@/context/BootstrapContext';
import { loginAdmin, loginAdminByIp, logoutAdmin } from '@/utility/Service/API/adminApi';
import { ApiError } from '@/utility/Service/API/apiClient';

const AdminPage: React.FC = () => {
  const { data, isAdmin, adminAuth, updateCsrf, setAdminState } = useBootstrap();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lockSeconds, setLockSeconds] = useState(0);

  useEffect(() => {
    if (lockSeconds <= 0) return undefined;
    const id = window.setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockSeconds]);

  const adminConfigured = data?.admin_configured ?? true;
  const canIpLogin = adminAuth.ip_allowed && adminAuth.mode === 'ip_or_password';
  const showPasswordForm = adminConfigured && adminAuth.mode !== 'ip_only';

  const handleIpLogin = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await loginAdminByIp();
      if (res.csrf) updateCsrf(res.csrf);
      setAdminState(Boolean(res.is_admin), res.admin_auth ?? adminAuth);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.csrf) updateCsrf(err.csrf);
        setErrorMsg(err.errors[0] || 'IP sign-in failed');
      } else {
        setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ / Connection failed');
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
      if (res.csrf) updateCsrf(res.csrf);
      setAdminState(Boolean(res.is_admin), res.admin_auth ?? adminAuth);
      setPassword('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.csrf) updateCsrf(err.csrf);
        if (typeof err.locked === 'number' && err.locked > 0) {
          setLockSeconds(err.locked);
        }
        setErrorMsg(err.errors[0] || 'เข้าสู่ระบบไม่สำเร็จ / Sign-in failed');
      } else {
        setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ / Connection failed');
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
      if (res.csrf) updateCsrf(res.csrf);
      setAdminState(Boolean(res.is_admin), res.admin_auth ?? adminAuth);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.csrf) updateCsrf(err.csrf);
        setErrorMsg(err.errors[0] || 'ออกจากระบบไม่สำเร็จ / Sign-out failed');
      } else {
        setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ / Connection failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-2xl mx-auto space-y-4">
      <div className="card bg-base-100 border border-base-300 shadow-sm">
        <div className="card-body gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`p-3 rounded-2xl ${isAdmin ? 'bg-success/15 text-success' : 'bg-primary/15 text-primary'}`}>
                {isAdmin ? <ShieldCheck size={24} /> : <Lock size={24} />}
              </div>
              <div>
                <h2 className="text-lg font-bold">
                  Administrator Access / จัดการสิทธิ์ผู้ดูแลระบบ
                </h2>
                <p className="text-xs text-base-content/65">
                  โหมดปัจจุบัน: <span className="font-mono font-semibold">{adminAuth.mode}</span> ·
                  IP Allowlist: <span className="font-mono">{adminAuth.ip_allowed ? 'allowed' : 'no'}</span>
                </p>
              </div>
            </div>
            <span className={`badge ${isAdmin ? 'badge-success' : 'badge-ghost'}`}>
              {isAdmin ? 'Signed In' : 'Guest'}
            </span>
          </div>

          {errorMsg ? (
            <div role="alert" className="alert alert-error text-xs">
              <ShieldAlert size={16} className="shrink-0" />
              <div>
                <div>{errorMsg}</div>
                {lockSeconds > 0 ? <div className="font-mono">Retry in {lockSeconds}s</div> : null}
              </div>
            </div>
          ) : null}

          {!adminConfigured ? (
            <div role="alert" className="alert alert-warning text-xs items-start">
              <Server size={16} className="shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">ยังไม่ได้ตั้งค่าผู้ดูแลระบบ / Administrator not configured</p>
                <p>
                  กรุณาแก้ไขไฟล์ <code className="font-mono font-semibold">config/admin.php</code> บนเซิร์ฟเวอร์เพื่อกำหนด IP ที่อนุญาตหรือรหัสผ่าน (ไม่สามารถตั้งค่าผ่านหน้าเว็บได้เพื่อความปลอดภัย)
                </p>
              </div>
            </div>
          ) : null}

          {isAdmin ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-success/10 border border-success/30 text-sm space-y-1">
                <p className="font-bold text-success">เข้าสู่ระบบผู้ดูแลเรียบร้อยแล้ว</p>
                <p className="text-xs text-base-content/75">
                  สามารถใช้งาน Zone & Sheet Manager และ Data Backup Time-Machine จากแถบด้านบนของหน้า Master Board ได้ทันที
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <Link to="/index.html" className="btn btn-primary btn-sm gap-1.5">
                    ไปหน้า Master Board
                    <ArrowRight size={14} />
                  </Link>
                  <Link to="/programs.html" className="btn btn-outline btn-sm gap-1.5">
                    AOI Program Tracker
                  </Link>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleLogout}
                  className="btn btn-error btn-outline btn-sm gap-1.5"
                >
                  <LogOut size={14} />
                  ออกจากระบบ / Sign Out
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {canIpLogin ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleIpLogin}
                  className="btn btn-outline btn-primary w-full gap-2"
                >
                  <Network size={16} />
                  เข้าสู่ระบบด้วย IP ที่อนุญาต / Sign in with Allowed IP
                </button>
              ) : null}

              {adminConfigured && adminAuth.mode === 'ip_only' && !adminAuth.ip_allowed ? (
                <div className="alert alert-info text-xs">
                  <span>
                    โหมด <code>ip_only</code> เปิดใช้งานอยู่ แต่ IP ของเครื่องนี้ไม่ได้อยู่ในรายการอนุญาตใน <code className="font-mono">config/admin.php</code>
                  </span>
                </div>
              ) : null}

              {showPasswordForm ? (
                <form onSubmit={handlePasswordSubmit} className="space-y-3">
                  <label className="form-control w-full">
                    <span className="label-text text-xs font-semibold flex items-center gap-1.5 mb-1">
                      <KeyRound size={14} /> รหัสผ่านผู้ดูแล / Administrator Password
                    </span>
                    <div className="join w-full">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่านผู้ดูแล / Enter password"
                        className="input input-bordered join-item w-full text-sm"
                        autoComplete="current-password"
                        disabled={submitting || lockSeconds > 0}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="btn btn-square join-item border-base-300"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </label>
                  <button
                    type="submit"
                    disabled={submitting || lockSeconds > 0}
                    className="btn btn-primary btn-sm gap-1.5"
                  >
                    {submitting ? <span className="loading loading-spinner loading-xs" /> : <Lock size={14} />}
                    เข้าสู่ระบบ / Sign In
                  </button>
                </form>
              ) : null}
            </div>
          )}

          <div className="pt-3 border-t border-base-300 text-xs text-base-content/60">
            การตั้งค่า IP และรหัสผ่านใน <code className="font-mono">config/admin.php</code> อ่านอย่างเดียวบนหน้าเว็บ (Read-only) เพื่อป้องกันการแก้ไขสิทธิ์จากระยะไกล
          </div>
        </div>
      </div>
    </section>
  );
};

export default AdminPage;
