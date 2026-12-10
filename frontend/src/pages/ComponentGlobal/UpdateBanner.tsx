import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { watchForUpdate } from '@/utility/appUpdate'

const SNOOZE_MS = 10 * 60_000

// Started once per page load (StrictMode mounts components twice in dev).
let apply: (() => void) | null = null
const listeners = new Set<() => void>()
watchForUpdate((fn) => {
  apply = fn
  listeners.forEach((notify) => notify())
})

export function UpdateBanner() {
  const [visible, setVisible] = useState(apply !== null)
  const [snoozed, setSnoozed] = useState(false)

  useEffect(() => {
    const show = () => setVisible(true)
    listeners.add(show)
    if (apply) show()
    return () => {
      listeners.delete(show)
    }
  }, [])

  useEffect(() => {
    if (!snoozed) return
    const timer = setTimeout(() => setSnoozed(false), SNOOZE_MS)
    return () => clearTimeout(timer)
  }, [snoozed])

  if (!visible || snoozed) return null
  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-xl border border-base-300 bg-base-100 p-3 shadow-lg"
    >
      <p className="font-bold">มีเวอร์ชันใหม่</p>
      <p className="text-sm">บันทึกงานให้เสร็จก่อนกดอัปเดต ข้อมูลที่กรอกค้างจะหาย</p>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSnoozed(true)}>
          ไว้ทีหลัง
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => apply?.()}>
          <RefreshCw className="size-4" aria-hidden="true" /> อัปเดต
        </button>
      </div>
    </div>
  )
}
