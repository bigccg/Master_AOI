import React from 'react'

export interface InfoCell {
  label: string
  value: React.ReactNode
  mono?: boolean
}

interface Props {
  cells: InfoCell[]
  /** Tailwind grid-cols classes. Defaults to auto-fit. */
  className?: string
}

export const InfoCells: React.FC<Props> = ({ cells, className = 'grid-cols-[repeat(auto-fit,minmax(120px,1fr))]' }) => (
  <div className={`grid gap-2 ${className}`}>
    {cells.map((c) => (
      <div key={c.label} className="min-w-0 rounded-2xl border border-base-content/[0.07] bg-base-100/55 px-3.5 py-2.5">
        <small className="block text-[11px] text-base-content/60">{c.label}</small>
        <b className={`block break-words text-[13px] sm:text-sm ${c.mono ? 'font-mono' : ''}`}>{c.value}</b>
      </div>
    ))}
  </div>
)
