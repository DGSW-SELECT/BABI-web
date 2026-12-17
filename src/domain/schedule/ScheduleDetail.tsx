import { useRef, useState } from 'react'
import Modal from '../../shared/components/Modal'
import DateTimeSheet from '../../shared/components/DateTimeSheet'
import { ACTION_DENIED_MESSAGE } from '../../global/api/sessionClient'
import { formatScheduleTime, type GeneralSchedule, type ScheduleDraft } from './scheduleApi'

type Props = {
  schedule: GeneralSchedule
  canEdit: boolean
  onClose: () => void
  onSave: (draft: ScheduleDraft) => Promise<void>
  onDelete: () => Promise<void>
}

export default function ScheduleDetail({ schedule, canEdit, onClose, onSave, onDelete }: Props) {
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [title, setTitle] = useState(schedule.title)
  const [memo, setMemo] = useState(schedule.memo ?? '')
  const [dateTime, setDateTime] = useState(() => new Date(`${schedule.scheduledDate}T${schedule.scheduledTime.length === 5 ? schedule.scheduledTime + ':00' : schedule.scheduledTime}`))
  const [picker, setPicker] = useState(false)
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const [error, setError] = useState('')
  const pad = (n: number) => String(n).padStart(2, '0')
  const date = `${dateTime.getFullYear()}-${pad(dateTime.getMonth() + 1)}-${pad(dateTime.getDate())}`
  const time = `${pad(dateTime.getHours())}:${pad(dateTime.getMinutes())}`

  function startEdit() {
    setTitle(schedule.title)
    setMemo(schedule.memo ?? '')
    setDateTime(new Date(`${schedule.scheduledDate}T${schedule.scheduledTime.length === 5 ? schedule.scheduledTime + ':00' : schedule.scheduledTime}`))
    setError('')
    setEditing(true)
  }

  async function perform(action: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError('')
    try {
      await action()
      onClose()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '요청을 처리하지 못했어요.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return <Modal title={editing ? '일정 수정' : '일정 상세'} variant="sheet"
    className="member-invite-sheet vaccination-detail-sheet" closeDisabled={pending}
    onClose={() => { if (!busy.current) onClose() }}>
    {editing ? <form onSubmit={event => {
      event.preventDefault()
      if (!title.trim()) { setError('일정 제목을 입력해주세요.'); return }
      void perform(() => onSave({ title: title.trim(), memo: memo.trim(), scheduledDate: date, scheduledTime: time }))
    }} className="space-y-4">
      <fieldset disabled={pending} className="space-y-4">
        <label className="block text-sm font-semibold">일정 제목
          <input value={title} onChange={event => setTitle(event.target.value)} maxLength={100} required
            className="mt-2 min-h-12 w-full rounded-2xl border border-[#d6d6d6] px-3 text-base font-normal" />
        </label>
        <div>
          <p className="mb-2 text-sm font-semibold">날짜 · 시간</p>
          <button type="button" onClick={() => setPicker(true)} className="min-h-12 w-full rounded-xl border border-[#d6e1f5] bg-[#f4f7fc] px-3 text-left">
            {date} · {formatScheduleTime(time)} <span aria-hidden="true">⌄</span>
          </button>
        </div>
        <label className="block text-sm font-semibold">메모 (선택)
          <textarea value={memo} onChange={event => setMemo(event.target.value)} maxLength={500}
            className="mt-2 block min-h-20 w-full resize-none rounded-2xl border border-[#d6d6d6] px-3 py-2 text-base font-normal" />
        </label>
        <button type="submit" className="babi-primary w-full">{pending ? '저장 중…' : '수정 저장'}</button>
        <button type="button" onClick={() => { setEditing(false); setError('') }} className="babi-secondary w-full">취소</button>
      </fieldset>
    </form> : <>
      <h3 className="mb-2 break-words text-xl font-bold">{schedule.title}</h3>
      <dl className="space-y-2 rounded-xl bg-[#f4f7fc] p-3 text-sm">
        <div><dt className="text-xs text-[#7c7589]">날짜</dt><dd className="mt-1 font-medium">{schedule.scheduledDate}</dd></div>
        <div><dt className="text-xs text-[#7c7589]">시간</dt><dd className="mt-1 font-medium">{formatScheduleTime(schedule.scheduledTime)}</dd></div>
        <div><dt className="text-xs text-[#7c7589]">메모</dt><dd className="mt-1 whitespace-pre-wrap wrap-anywhere">{schedule.memo || '메모 없음'}</dd></div>
      </dl>
      {canEdit && <>
        <button type="button" disabled={pending} onClick={startEdit} className="babi-secondary mt-4 w-full">수정하기</button>
        {confirmDelete ? <div className="mt-4 rounded-xl bg-[#f4f7fc] p-3">
          <p className="text-sm">이 일정을 삭제할까요?</p>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={pending} onClick={() => setConfirmDelete(false)} className="min-h-11 flex-1 rounded-xl border border-[#d6e1f5] bg-white text-sm font-semibold">취소</button>
            <button type="button" disabled={pending} onClick={() => void perform(onDelete)} className="min-h-11 flex-1 rounded-xl bg-[#dc2626] text-sm font-semibold text-white">{pending ? '삭제 중…' : '삭제'}</button>
          </div>
        </div> : <button type="button" onClick={() => setConfirmDelete(true)} className="mt-4 min-h-11 w-full text-sm font-semibold text-red-700">일정 삭제</button>}
      </>}
    </>}
    {error && error !== ACTION_DENIED_MESSAGE && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    {picker && <DateTimeSheet value={dateTime} title="날짜 · 시간 선택" withTime onSelect={value => { setDateTime(value); setPicker(false) }} onClose={() => setPicker(false)} />}
  </Modal>
}
