import React from 'react';
import { RefreshCw, WifiOff, CheckCircle2 } from 'lucide-react';
import type { LiveSyncStatus } from '@/hooks/useLiveSync';

export interface LiveSyncBadgeProps {
  status: LiveSyncStatus;
  onSyncNow?: () => void;
}

const LiveSyncBadge: React.FC<LiveSyncBadgeProps> = ({ status, onSyncNow }) => {
  const isOffline = status === 'offline';
  const isSyncing = status === 'syncing';

  const badgeTone = isOffline
    ? 'bg-warning/15 text-warning border-warning/40'
    : 'bg-success/15 text-success border-success/40';

  const label = isOffline ? 'Offline' : isSyncing ? 'Syncing...' : 'Live Sync';

  return (
    <button
      type="button"
      onClick={onSyncNow}
      disabled={!onSyncNow}
      title={
        isOffline
          ? 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ชั่วคราว กดเพื่อลองซิงค์ใหม่ / Server temporarily unreachable'
          : 'Live AJAX Auto-Sync Active — กดเพื่อซิงค์ทันที / Click to sync now'
      }
      className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium shrink-0 transition-all ${badgeTone} ${
        onSyncNow ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
      }`}
    >
      {isOffline ? (
        <WifiOff size={13} />
      ) : isSyncing ? (
        <RefreshCw size={13} className="animate-spin" />
      ) : (
        <CheckCircle2 size={13} />
      )}
      <span>{label}</span>
    </button>
  );
};

export default LiveSyncBadge;
