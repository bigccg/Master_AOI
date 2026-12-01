import React from 'react';

export interface KpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
  accent?: 'primary' | 'success' | 'warning' | 'error' | 'info' | 'neutral';
  progressPct?: number;
  onClick?: () => void;
  active?: boolean;
}

const ACCENT_BORDER: Record<NonNullable<KpiCardProps['accent']>, string> = {
  primary: 'border-primary/30',
  success: 'border-success/30',
  warning: 'border-warning/30',
  error: 'border-error/30',
  info: 'border-info/30',
  neutral: 'border-base-300',
};

const ACCENT_TEXT: Record<NonNullable<KpiCardProps['accent']>, string> = {
  primary: 'text-primary',
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-error',
  info: 'text-info',
  neutral: 'text-base-content',
};

const PROGRESS_COLOR: Record<NonNullable<KpiCardProps['accent']>, string> = {
  primary: 'progress-primary',
  success: 'progress-success',
  warning: 'progress-warning',
  error: 'progress-error',
  info: 'progress-info',
  neutral: 'progress-primary',
};

const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  accent = 'neutral',
  progressPct,
  onClick,
  active = false,
}) => {
  const clickable = typeof onClick === 'function';

  return (
    <div
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      className={`card bg-base-100 border ${ACCENT_BORDER[accent]} shadow-xs transition-all ${
        clickable ? 'cursor-pointer hover:shadow-md hover:-translate-y-0.5' : ''
      } ${active ? 'ring-2 ring-primary' : ''}`}
    >
      <div className="card-body p-4 gap-2">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-base-content/65">
            {title}
          </span>
          {icon ? <span className={`shrink-0 ${ACCENT_TEXT[accent]}`}>{icon}</span> : null}
        </div>
        <div className={`text-2xl font-bold font-mono tabular-nums ${ACCENT_TEXT[accent]}`}>
          {value}
        </div>
        {typeof progressPct === 'number' ? (
          <progress
            className={`progress w-full h-1.5 ${PROGRESS_COLOR[accent]}`}
            value={Math.max(0, Math.min(100, progressPct))}
            max={100}
          />
        ) : null}
        {subtitle ? (
          <div className="text-xs text-base-content/65 truncate">{subtitle}</div>
        ) : null}
      </div>
    </div>
  );
};

export default KpiCard;
