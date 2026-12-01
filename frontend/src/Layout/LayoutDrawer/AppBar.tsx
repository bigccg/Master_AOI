import { useLocation } from 'react-router-dom';
import { Lock, ShieldCheck } from 'lucide-react';
import ThemeSwitcher from '@/components/Theme/ThemeSwitcher';
import { findPageRoute } from '@/routes/config';
import { useBootstrap } from '@/context/BootstrapContext';
import { useHeaderActions } from '@/context/HeaderActionsContext';
import LiveClock from '@/components/common/LiveClock';
import LiveSyncBadge from '@/components/common/LiveSyncBadge';
import LogoText from '@/Layout/LayoutDrawer/Components/Other/LogoText';
import SearchBar from '@/Layout/LayoutDrawer/Components/Other/SearchBar';

const AppBar = () => {
  const { pathname } = useLocation();
  const { isAdmin, data } = useBootstrap();
  const { actions, liveSync, openAdminModal } = useHeaderActions();

  const currentRoute = findPageRoute(pathname);
  const title = currentRoute?.title || data?.line_name || 'Master AOI';

  return (
    <header className="relative flex items-center gap-2 bg-base-200 px-3 sm:px-4 border-b border-base-300 h-14 shrink-0">
      {/* Title: ชิดซ้ายบนจอเล็ก, กึ่งกลางแบบ template บนจอ xl ขึ้นไป (พื้นที่พอไม่ชนปุ่มด้านขวา) */}
      <h1
        className="min-w-0 truncate font-bold text-base sm:text-lg xl:text-xl text-base-content/90 drop-shadow-sm
          xl:absolute xl:left-1/2 xl:top-1/2 xl:-translate-x-1/2 xl:-translate-y-1/2 xl:max-w-[40%] xl:text-center xl:pointer-events-none"
      >
        <LogoText text={title} />
      </h1>

      <div className="ml-auto flex items-center gap-2 min-w-0">
        {actions ? <div className="flex items-center gap-1.5">{actions}</div> : null}

        <SearchBar />
        <LiveClock />

        {liveSync ? (
          <LiveSyncBadge status={liveSync.status} onSyncNow={liveSync.onSyncNow} />
        ) : null}

        <button
          type="button"
          onClick={openAdminModal}
          className={`btn btn-sm gap-1.5 ${
            isAdmin ? 'btn-success btn-outline' : 'btn-ghost border border-base-300'
          }`}
          title={isAdmin ? 'จัดการสิทธิ์ผู้ดูแลระบบ / Manage Admin Session' : 'เข้าสู่ระบบผู้ดูแล / Admin Sign-In'}
        >
          {isAdmin ? <ShieldCheck size={15} /> : <Lock size={15} />}
          <span className="hidden sm:inline text-xs font-semibold">
            {isAdmin ? 'Admin' : 'Sign In'}
          </span>
        </button>

        <ThemeSwitcher />
      </div>
    </header>
  );
};

export default AppBar;
