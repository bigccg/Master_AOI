import React from 'react'
import { X, type LucideIcon } from 'lucide-react'
import { FOCUS } from './styles'

interface ModalHeaderProps {
  icon: LucideIcon
  titleId: string
  title: string
  subtitle: string
  onClose: () => void
  closeDisabled?: boolean
  /** Extra content (e.g. status pill) placed before the close button. */
  children?: React.ReactNode
  /** Mark the close button as the initial focus target. */
  autoFocusClose?: boolean
}

export const ModalHeader: React.FC<ModalHeaderProps> = ({
  icon: Icon,
  titleId,
  title,
  subtitle,
  onClose,
  closeDisabled,
  children,
  autoFocusClose,
}) => (
  <header className="flex items-center gap-3">
    <div
      className="flex size-[42px] shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-primary to-info text-primary-content"
      style={{ boxShadow: '0 8px 20px -6px color-mix(in srgb, var(--color-primary) 70%, transparent)' }}
    >
      <Icon className="size-[21px]" aria-hidden="true" />
    </div>
    <div className="min-w-0 flex-1">
      <h2 id={titleId} className="text-base font-bold leading-tight text-base-content sm:text-lg">
        {title}
      </h2>
      <p className="mt-0.5 text-xs text-base-content/60">{subtitle}</p>
    </div>
    {children}
    <button
      type="button"
      data-autofocus={autoFocusClose ? '' : undefined}
      className={`btn btn-circle btn-ghost size-10 min-h-10 shrink-0 ${FOCUS}`}
      onClick={onClose}
      disabled={closeDisabled}
      aria-label="ปิด"
    >
      <X className="size-[18px]" aria-hidden="true" />
    </button>
  </header>
)
