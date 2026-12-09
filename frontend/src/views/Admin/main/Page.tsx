// Administrator page: the one place for administrator work (the app bar no longer has admin buttons).
//  - not signed in: a sign-in button (the same popup api/client.ts opens on a 401 / 403);
//  - signed in: pick the data line (AOI / SPI / Dummy), edit its zones and shelves right on the page
//    (components/Console: tree + rack map + edit form + Ctrl+K), open the backup window (AOI data only), sign out.
import { useEffect, useState } from 'react';
import { History, LogOut } from 'lucide-react';
import { useBootstrapState } from '@/aoi/BootstrapContext';
import { adminLogout, getAdminAuthStatus } from '@/aoi/api/endpoints';
import { openAdminLogin } from '@/aoi/adminLoginStore';
import { openAdminModal } from '@/aoi/adminModalsStore';
import type { DataLine } from '@/aoi/dataLine';
import { showFlash } from '@/aoi/flash';
import Console from '../components/Console';
import SignInBand from '../components/SignInBand';

const LINES: { key: DataLine; label: string }[] = [
  { key: 'aoi', label: 'AOI' },
  { key: 'spi', label: 'SPI' },
  { key: 'dummy', label: 'Dummy' },
];

const AdminPage = () => {
  const { value, refresh } = useBootstrapState();
  const [line, setLine] = useState<DataLine>('aoi');
  const [configured, setConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    getAdminAuthStatus()
      .then((s) => live && setConfigured(!!s.configured))
      .catch(() => live && setConfigured(null));
    return () => {
      live = false;
    };
  }, []);

  const signOut = async () => {
    try {
      const res = await adminLogout();
      await refresh();
      showFlash('ok', res.message || 'ออกจากระบบผู้ดูแลเรียบร้อยแล้ว');
    } catch (err) {
      console.error('Admin logout error:', err);
    }
  };

  if (!value) return null;
  const isAdmin = !!value.data.isAdmin;

  if (!isAdmin) {
    return <SignInBand configured={configured} onSignIn={() => void openAdminLogin()} />;
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="ชุดข้อมูล / Data line" className="join">
          {LINES.map((l) => (
            <button
              key={l.key}
              type="button"
              role="tab"
              aria-selected={line === l.key}
              className={`btn btn-sm join-item ${line === l.key ? 'btn-primary' : 'btn-ghost border border-base-300'}`}
              onClick={() => setLine(l.key)}
            >
              {l.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {line === 'aoi' ? (
            <button type="button" aria-haspopup="dialog" className="btn btn-ghost btn-sm gap-1.5 border border-base-300 text-xs" onClick={() => openAdminModal('backup')}>
              <History size={14} className="text-indigo-600" aria-hidden="true" />
              สำรอง/ย้อนข้อมูล
            </button>
          ) : null}
          <button type="button" className="btn btn-ghost btn-sm gap-1.5 border border-base-300 text-xs hover:text-error" onClick={() => void signOut()}>
            <LogOut size={13} aria-hidden="true" />
            ออกจากระบบ
          </button>
        </div>
      </div>
      <Console key={line} line={line} onLine={setLine} onBackup={() => openAdminModal('backup')} onSignOut={() => void signOut()} />
    </div>
  );
};

export default AdminPage;
