import { useState } from 'react'
import type { FormEvent } from 'react'
import DateTimeSheet from '../../shared/components/DateTimeSheet'
import { formatScheduleDate } from './scheduleData'
import { formatScheduleTime, type ScheduleDraft } from './scheduleApi'

export default function ScheduleForm({ date, onSave, onClose }: {
  date: string
  onSave: (draft: ScheduleDraft) => Promise<void>
  onClose: () => void
}) {
  const [title, setTitle] = useState('')
  const [memo, setMemo] = useState('')
  const [dateTime, setDateTime] = useState(() => {
    const value = new Date(`${date}T14:00:00`)
    return value
  })
  const [picker, setPicker] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    if (!title.trim()) { setError('일정 제목을 입력해주세요.'); return }
    const pad = (n: number) => String(n).padStart(2, '0')
    setPending(true)
    setError('')
    try {
      await onSave({
        title: title.trim(), memo: memo.trim(),
        scheduledDate: `${dateTime.getFullYear()}-${pad(dateTime.getMonth() + 1)}-${pad(dateTime.getDate())}`,
        scheduledTime: `${pad(dateTime.getHours())}:${pad(dateTime.getMinutes())}`,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : '일정을 저장하지 못했어요.')
    } finally { setPending(false) }
  }

  return <main className="mobile-form flex h-full min-h-0 flex-col overflow-hidden" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
    <header className="relative flex shrink-0 items-center justify-center">
      <button type="button" onClick={onClose} disabled={pending} aria-label="일정 추가 닫기" className="absolute left-3 flex size-11 items-center justify-center">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19" /></svg>
      </button>
      <h1>일정 추가</h1>
    </header>
    <div data-input-scroll-container className="min-h-0 flex-1 overflow-y-auto px-7 pb-6">
      <form id="schedule-form" onSubmit={submit} className="space-y-4 bg-white px-[18px] py-5">
        <fieldset disabled={pending} className="space-y-4">
          <label className="block font-bold">일정 제목
            <input value={title} onChange={e => setTitle(e.target.value)} maxLength={100} placeholder="예: 소아과 정기검진" required className="mt-2 block w-full rounded-xl border px-3 py-3 font-normal" />
          </label>
          <div>
            <span className="font-bold">날짜 · 시간</span>
            <button type="button" onClick={() => setPicker(true)} className="mt-2 flex w-full items-center justify-between rounded-xl border border-[#d3dff2] bg-[#edf1f7] px-3 py-3 text-left">
              {formatScheduleDate(`${dateTime.getFullYear()}-${String(dateTime.getMonth() + 1).padStart(2, '0')}-${String(dateTime.getDate()).padStart(2, '0')}`)} · {formatScheduleTime(`${dateTime.getHours()}:${dateTime.getMinutes()}`)} <span aria-hidden="true">⌄</span>
            </button>
          </div>
          <label className="block font-bold">메모 (선택)
            <textarea value={memo} onChange={e => setMemo(e.target.value)} maxLength={500} placeholder="특이사항을 입력해 주세요" className="mt-2 block min-h-16 w-full resize-none rounded-xl border px-3 py-3 font-normal" />
          </label>
        </fieldset>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </form>
    </div>
    <div className="mobile-form-save"><button form="schedule-form" type="submit" className="babi-primary w-full" disabled={pending}>{pending ? '저장 중…' : '저장하기'}</button></div>
    {picker && <DateTimeSheet value={dateTime} title="날짜 · 시간 선택" withTime onSelect={value => { setDateTime(value); setPicker(false) }} onClose={() => setPicker(false)} />}
  </main>
}
