import React from 'react';

export interface StatusBadgeProps {
  value: string;
  size?: 'xs' | 'sm' | 'md';
}

const BADGE_CLASSES: Record<string, string> = {
  G: 'badge-success',
  D: 'badge-error',
  GD: 'badge-warning',
  Bare: 'badge-info',
  'Bad Mark': 'badge-secondary',
};

const SIZE_CLASSES: Record<NonNullable<StatusBadgeProps['size']>, string> = {
  xs: 'badge-xs',
  sm: 'badge-sm',
  md: 'badge-md',
};

const StatusBadge: React.FC<StatusBadgeProps> = ({ value, size = 'sm' }) => {
  const clean = (value || '').trim();
  if (!clean) {
    return <span className="text-base-content/40 text-xs">—</span>;
  }
  const colorClass = BADGE_CLASSES[clean] || 'badge-ghost';
  return (
    <span className={`badge ${colorClass} ${SIZE_CLASSES[size]} font-semibold whitespace-nowrap`}>
      {clean}
    </span>
  );
};

export default StatusBadge;
