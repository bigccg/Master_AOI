import React, { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'motion/react'

interface ModalShellProps {
  titleId: string
  onClose: () => void
  /** When false, Esc and backdrop clicks are ignored (e.g. while saving). */
  closable?: boolean
  /** Extra classes for the dialog box (e.g. `!overflow-visible` so a date-picker panel can extend past it). */
  boxClassName?: string
  /** Extra classes for the backdrop `<dialog>` (e.g. let it scroll when the box is taller than the viewport). */
  dialogClassName?: string
  children: React.ReactNode
}

const SPRING = { type: 'spring', stiffness: 260, damping: 26 } as const

/** Glass dialog shell shared by ScanActionModal-style modals. Focuses `[data-autofocus]` (or the box) on open. */
export const ModalShell: React.FC<ModalShellProps> = ({ titleId, onClose, closable = true, boxClassName = '', dialogClassName = '', children }) => {
  const reduceMotion = useReducedMotion()
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const target = boxRef.current?.querySelector<HTMLElement>('[data-autofocus]') ?? boxRef.current
    target?.focus()
  }, [])

  useEffect(() => {
    if (!closable) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closable, onClose])

  return (
    <dialog className={`modal modal-open z-50 bg-base-content/20 backdrop-blur-sm ${dialogClassName}`} onClick={() => closable && onClose()}>
      <motion.div
        ref={boxRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={reduceMotion ? { duration: 0 } : SPRING}
        className={`modal-box grid w-full max-w-2xl gap-4 overflow-x-hidden rounded-[28px] border border-base-100/70 bg-base-200/50 p-6 outline-none backdrop-blur-2xl backdrop-saturate-150 sm:max-w-3xl sm:p-7 in-data-[theme=Dark-Purple]:border-white/15 in-data-[theme=dark]:border-white/15 ${boxClassName}`}
        style={{
          boxShadow:
            '0 1px 1px rgb(0 0 0 / 0.06), 0 14px 34px -10px rgb(0 0 0 / 0.22), 0 40px 80px -24px rgb(0 0 0 / 0.35), inset 0 1px 0 color-mix(in srgb, white 40%, transparent)',
        }}
      >
        {children}
      </motion.div>
    </dialog>
  )
}
