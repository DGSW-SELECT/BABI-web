import { useRef } from 'react'
import type { PointerEvent } from 'react'
import './Modal.css'

const dismissDistance = 64

export default function SheetHandle({ onDismiss, disabled = false }: { onDismiss: () => void; disabled?: boolean }) {
  const drag = useRef<{ pointerId: number; startY: number; sheet: HTMLDialogElement } | null>(null)

  function start(event: PointerEvent<HTMLDivElement>) {
    if (disabled || drag.current || !event.isPrimary || event.button !== 0) return
    const sheet = event.currentTarget.closest('dialog')
    if (!sheet) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointerId: event.pointerId, startY: event.clientY, sheet }
    sheet.dataset.sheetDragging = 'true'
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (!active || event.pointerId !== active.pointerId) return
    active.sheet.style.setProperty('--sheet-drag-offset', `${Math.max(0, event.clientY - active.startY)}px`)
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (!active || event.pointerId !== active.pointerId) return
    drag.current = null
    delete active.sheet.dataset.sheetDragging
    const distance = event.clientY - active.startY
    if (!disabled && event.type === 'pointerup' && distance >= dismissDistance) {
      active.sheet.style.setProperty('--sheet-drag-offset', `${distance}px`)
      onDismiss()
    } else {
      active.sheet.style.removeProperty('--sheet-drag-offset')
    }
  }

  return <div className="babi-sheet-handle" aria-hidden="true" data-disabled={disabled || undefined}
    onPointerDown={start} onPointerMove={move} onPointerUp={finish}
    onPointerCancel={finish} onLostPointerCapture={finish} />
}
