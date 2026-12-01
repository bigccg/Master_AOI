import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { useBootstrap } from '@/context/BootstrapContext';

function formatClock(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const LiveClock: React.FC = () => {
  const { data } = useBootstrap();
  const [timeText, setTimeText] = useState<string>(() => formatClock(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => setTimeText(formatClock(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);

  const shiftLabel = data?.shift_label || 'Shift Day (08:00 - 20:00)';

  return (
    <div
      className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-base-100 border border-base-300 text-xs text-base-content/80 shrink-0 select-none"
      title={data?.line_name || 'Master AOI'}
    >
      <Clock size={14} className="text-primary shrink-0" />
      <span className="font-mono font-semibold tabular-nums">{timeText}</span>
      <span className="opacity-50">|</span>
      <span className="truncate max-w-44">{shiftLabel}</span>
    </div>
  );
};

export default LiveClock;
