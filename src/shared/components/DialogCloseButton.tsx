export default function DialogCloseButton({ title, onClose, disabled = false }: {
  title: string
  onClose: () => void
  disabled?: boolean
}) {
  return (
    <button type="button" disabled={disabled} onClick={onClose} aria-label={`${title} 닫기`}
      className="babi-dialog-close flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#f3f6f7] text-[#68777e] transition-colors hover:bg-[#e9eef0] focus:outline-none focus-visible:bg-[#dce7ec] disabled:cursor-default">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </button>
  )
}
