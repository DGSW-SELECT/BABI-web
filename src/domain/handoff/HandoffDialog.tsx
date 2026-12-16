import { useEffect, useId, useRef, useState } from 'react'
import HandoffPage from './HandoffPage'

type HandoffDialogProps = {
  trigger: HTMLButtonElement
  babyId?: number
  onClose: () => void
  onDelivered: () => void
  height: number
  offsetTop: number
}

export default function HandoffDialog({ trigger, babyId, onClose, onDelivered, height, offsetTop }: HandoffDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [mode, setMode] = useState<'check' | 'send' | null>(null)
  const titleId = useId()
  const [closing, setClosing] = useState(false)

  function dismiss() {
    if (closing) return
    if (!mode || window.matchMedia('(prefers-reduced-motion: reduce)').matches) onClose()
    else setClosing(true)
  }

  useEffect(() => {
    if (!closing) return
    const timer = window.setTimeout(onClose, 220)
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
      className={`fixed overflow-hidden border-0 bg-white p-0 text-[#121212] shadow-xl outline-none backdrop:bg-[#1e2d49]/55 ${mode ? 'handoff-page-dialog inset-x-0 m-0 mx-auto max-h-none w-full max-w-[402px] rounded-none' : 'inset-0 m-auto w-[calc(100%_-_32px)] max-w-[310px] rounded-2xl'}`}>
      {mode ? <div className="handoff-page-panel h-full"><HandoffPage key={`${mode}:${babyId ?? ''}`} mode={mode} babyId={babyId} onClose={dismiss} onDelivered={onDelivered} /></div> : <>
        <div className="relative px-5 py-[17px] text-center text-[#1e2d49]">
          <h2 ref={titleRef} id={titleId} tabIndex={-1} className="text-base font-bold focus-visible:outline-2 focus-visible:outline-[#399fff]">인수인계 하시겠습니까?</h2>
          <button type="button" onClick={onClose} aria-label="인수인계 닫기"
            className="absolute top-1 right-1 flex size-8 cursor-pointer items-center justify-center rounded-full text-lg text-[#68777e] hover:bg-[#f3f6f7] focus-visible:outline-2 focus-visible:outline-[#399fff]">×</button>
        </div>
        <div className="grid grid-cols-2 divide-x divide-[#dce5f7] border-t border-[#dce5f7] text-xs text-[#405eae]">
          <button type="button" onClick={() => setMode('check')} className="min-h-11 cursor-pointer px-2 hover:bg-[#f2f7ff] focus-visible:bg-[#eaf3ff] focus-visible:outline-none">인수할 정보 확인하기</button>
          <button type="button" onClick={() => setMode('send')} className="min-h-11 cursor-pointer px-2 hover:bg-[#f2f7ff] focus-visible:bg-[#eaf3ff] focus-visible:outline-none">인계할 정보 전달하기</button>
        </div>
      </>}
    </dialog>
  )
}
