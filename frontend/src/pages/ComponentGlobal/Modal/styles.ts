import type React from 'react'

export const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

/** Glow border + shadow recipe shared with ScanActionModal's result card. */
export const glowStyle = (color: string): React.CSSProperties => ({
  border: `1px solid color-mix(in srgb, ${color} 40%, transparent)`,
  boxShadow: `0 0 0 1px color-mix(in srgb, ${color} 14%, transparent), 0 14px 44px -14px color-mix(in srgb, ${color} 70%, transparent), 0 0 60px -22px ${color}`,
})
