import { ACTION_DENIED_MESSAGE } from '../../global/api/sessionClient'
import { useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import DateField from '../../shared/components/DateField'
import { getToday, getVaccinationTitle, isValidDate, vaccineOptions } from './vaccinationData'
import type { VaccinationSchedule } from './vaccinationData'
import type { VaccinationDraft } from './vaccinationApi'

type VaccinationFormProps = {
  schedule?: VaccinationSchedule
  onSave: (draft: VaccinationDraft) => Promise<void>
  onClose: () => void
}

export default function VaccinationForm({ schedule, onSave, onClose }: VaccinationFormProps) {
  const formId = useId()
  const busy = useRef(false)
  const [pending, setPending] = useState(false)
  const [vaccineId, setVaccineId] = useState('')
  const [scheduledDate, setScheduledDate] = useState(() => schedule?.scheduledDate ?? getToday())
  const [institution, setInstitution] = useState(schedule?.institution ?? '')
  const [memo, setMemo] = useState(schedule?.memo ?? '')
  const [error, setError] = useState('')
  const vaccine = schedule ?? vaccineOptions.find((item) => String(item.vaccineId) === vaccineId)

  async function saveSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    if (!vaccine) {
      setError('접종할 백신을 선택해주세요.')
      return
    }
    if (!isValidDate(scheduledDate)) {
      setError('올바른 접종 예정일을 선택해주세요.')
      return
    }
    busy.current = true
    setPending(true)
    setError('')
    try {
      await onSave({
        vaccineId: vaccine.vaccineId, doseNumber: vaccine.doseNumber,
        scheduledDate, institution: institution.trim(), memo: memo.trim(),
      })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '접종 일정을 저장하지 못했어요.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  const fieldClass = 'min-h-12 w-full min-w-0 rounded-2xl border border-[#d6d6d6] bg-white px-3 text-base outline-none focus-visible:outline-2 focus-visible:outline-[#aa83ff]'

  return (
    <main className="mobile-form flex h-full min-h-0 flex-col overflow-hidden bg-[#f7f8f9] text-sm text-[#121212]" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <header className="relative z-10 flex min-h-14 shrink-0 items-center justify-center bg-[#f7f8f9] px-5">
        <button type="button" onClick={onClose} disabled={pending} aria-label="예방접종 일정으로 돌아가기"
          className="absolute left-2.5 flex size-11 cursor-pointer items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-[#aa83ff]">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="m4 4 16 16M20 4 4 20" /></svg>
        </button>
        <h1 className="text-[22px] font-bold">{schedule ? '접종 일정 수정' : '예방 접종 일정 추가'}</h1>
      </header>
      <div data-input-scroll-container className="min-h-0 flex-1 overflow-y-auto overscroll-none px-5 pt-3 pb-5 max-[360px]:px-3" style={{ scrollPaddingBlock: 24 }}>
        <form id={formId} onSubmit={saveSchedule} className="rounded-[17px] border border-[#d6d6d6] bg-white px-5 py-5" aria-label="예방접종 일정 입력">
          <fieldset disabled={pending} className="space-y-4">
            {schedule ? <div>
              <p className="mb-2 text-sm font-bold">접종 백신</p>
              <p>{getVaccinationTitle(schedule)}{schedule.doseNumber === 1 && ' 1차'}</p>
            </div> : <>
              <div>
                <label htmlFor={`${formId}-vaccine`} className="mb-2 block text-sm font-bold">접종 백신</label>
                <select id={`${formId}-vaccine`} value={vaccineId} required className={fieldClass}
                  onChange={event => { setVaccineId(event.target.value); setError('') }}>
                  <option value="" disabled>백신을 선택해주세요</option>
                  {vaccineOptions.map((item) => <option key={item.vaccineId} value={item.vaccineId}>{item.vaccineName}</option>)}
                </select>
              </div>
              <div>
                <p className="mb-2 text-sm font-bold">접종 차수</p>
                <p className="text-[#526687]" aria-live="polite">{vaccine ? `${vaccine.doseNumber}차` : '백신을 선택하면 표시돼요'}</p>
              </div>
            </>}
            <div>
              <p className="mb-2 text-sm font-bold">접종 예정일</p>
              <DateField label="예정일 선택" value={scheduledDate} onChange={date => { setScheduledDate(date); setError('') }} />
            </div>
            <div>
              <label htmlFor={`${formId}-institution`} className="mb-2 block text-sm font-bold">접종 기관 <span className="text-[#92979d]">(선택)</span></label>
              <input id={`${formId}-institution`} value={institution} maxLength={255}
                onChange={event => setInstitution(event.target.value)} placeholder="병원이나 보건소 이름을 입력해주세요" className={fieldClass} />
            </div>
            <div>
              <label htmlFor={`${formId}-memo`} className="mb-2 block text-sm font-bold">메모 <span className="text-[#92979d]">(선택)</span></label>
              <textarea id={`${formId}-memo`} value={memo} rows={1} maxLength={255}
                onChange={event => setMemo(event.target.value)} placeholder="메모를 입력하세요" className={`${fieldClass} resize-none py-3`} />
            </div>
          </fieldset>
          {error && error !== ACTION_DENIED_MESSAGE && <p role="alert" className="mt-3 text-red-700">{error}</p>}
        </form>
      </div>
      <div className="mobile-form-save">
        <button form={formId} type="submit" className="babi-primary" disabled={pending}>{pending ? '저장 중…' : '저장하기'}</button>
      </div>
    </main>
  )
}
