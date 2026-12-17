import { useEffect, useId, useRef, useState } from 'react'
import HandoffPage from './HandoffPage'
import { ApiError } from '../../global/api/sessionClient'
import { getLatestBriefing, getLatestMemo } from './api'

type HandoffDialogProps = {
  trigger: HTMLButtonElement
  babyId?: number
  onClose: () => void
  onDelivered: () => void
  onDenied: () => void
  height: number
  offsetTop: number
}

export default function HandoffDialog({ trigger, babyId, onClose, onDelivered, onDenied, height, offsetTop }: HandoffDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [mode, setMode] = useState<'check' | 'send' | null>(null)
  const titleId = useId()
  const [closing, setClosing] = useState(false)
  const [checking, setChecking] = useState(false)
  const checkRef = useRef<AbortController | null>(null)

  useEffect(() => () => checkRef.current?.abort(), [])

  async function openMode(next: 'check' | 'send') {
    if (checking) return
    if (babyId === undefined) { setMode(next); return }
    const controller = new AbortController()
    checkRef.current = controller
    setChecking(true)
    try {
      const results = await Promise.allSettled([
        getLatestBriefing(babyId, controller.signal),
        getLatestMemo(babyId, controller.signal),
      ])
      if (controller.signal.aborted) return
      if (results.some(result => result.status === 'rejected' && result.reason instanceof ApiError && result.reason.status === 403)) {
        onDenied()
        return
      }
      setMode(next)
    } finally {
      if (!controller.signal.aborted) { checkRef.current = null; setChecking(false) }
    }
  }

  function dismiss() {
    if (closing) return
    if (!mode || window.matchMedia('(prefers-reduced-motion: reduce)').matches) onClose()
    else setClosing(true)
  }

  useEffect(() => {
    if (!closing) return
    const timer = window.setTimeout(onClose, 270)
    return () => window.clearTimeout(timer)
  }, [closing, onClose])

  useEffect(() => {
    if (mode) dialogRef.current?.querySelector('button')?.focus({ preventScroll: true })
  }, [mode])

  useEffect(() => {
    const dialog = dialogRef.current
    const title = titleRef.current
    // Set native autofocus before the dialog runs its initial focus steps.
    title?.setAttribute('autofocus', '')
    dialog?.showModal()
    if (document.activeElement !== title) title?.focus({ preventScroll: true })
    return () => {
      dialog?.close()
      if (trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [trigger])

  return (
    <dialog ref={dialogRef} data-closing={closing} aria-label={mode ? '육아인수인계' : undefined}
      aria-labelledby={mode ? undefined : titleId}
      onCancel={(event) => { event.preventDefault(); dismiss() }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return
        const box = event.currentTarget.getBoundingClientRect()
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dismiss()
      }}
      style={mode ? { top: offsetTop, height: height || '100dvh' } : undefined}
      className={`fixed overflow-hidden border-0 bg-white p-0 text-[#121212] shadow-xl outline-none backdrop:bg-[#1e2d49]/55 ${mode ? 'handoff-page-dialog inset-x-0 m-0 mx-auto max-h-none w-full max-w-(--app-frame-max-width) rounded-none' : 'inset-0 m-auto w-[calc(100%_-_32px)] max-w-[310px] rounded-2xl'}`}>
      {mode ? <div className="handoff-page-panel h-full"><HandoffPage key={`${mode}:${babyId ?? ''}`} mode={mode} babyId={babyId} onClose={dismiss} onDelivered={onDelivered} /></div> : <>
        <div className="relative px-5 py-[17px] text-center text-[#1e2d49]">
          <h2 ref={titleRef} id={titleId} tabIndex={-1} className="text-base font-bold focus-visible:outline-2 focus-visible:outline-[#399fff]">인수인계 하시겠습니까?</h2>
          <button type="button" onClick={onClose} aria-label="인수인계 닫기"
            className="absolute top-1 right-1 flex size-8 cursor-pointer items-center justify-center rounded-full text-lg text-[#68777e] hover:bg-[#f3f6f7] focus-visible:outline-2 focus-visible:outline-[#399fff]">×</button>
        </div>
        <div className="grid grid-cols-2 divide-x divide-[#dce5f7] border-t border-[#dce5f7] text-xs text-[#405eae]">
          <button type="button" disabled={checking} onClick={() => void openMode('check')} className="min-h-11 cursor-pointer px-2 hover:bg-[#f2f7ff] focus-visible:bg-[#eaf3ff] focus-visible:outline-none disabled:opacity-60">인수할 정보 확인하기</button>
          <button type="button" disabled={checking} onClick={() => void openMode('send')} className="min-h-11 cursor-pointer px-2 hover:bg-[#f2f7ff] focus-visible:bg-[#eaf3ff] focus-visible:outline-none disabled:opacity-60">인계할 정보 전달하기</button>
        </div>
      </>}
    </dialog>
  )
}
