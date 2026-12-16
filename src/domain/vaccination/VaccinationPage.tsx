import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import CalendarTabs from '../../global/navigation/CalendarTabs'
import CareToast from '../../shared/components/CareToast'
import DateField from '../../shared/components/DateField'
import Modal from '../../shared/components/Modal'
import '../../shared/components/LoadingSkeleton.css'
import { formatVaccinationDate, getDayLabel, getRecommendedPeriod, getToday, getVaccinationDate, getVaccinationTitle, isValidDate } from './vaccinationData'
import type { VaccinationRecord, VaccinationSchedule } from './vaccinationData'

type VaccinationPageProps = {
  schedules: VaccinationRecord[]
  onChangeStatus: (id: number, completedDate: string | null) => Promise<void>
  onDelete: (id: number) => Promise<void>
}

export default function VaccinationPage({ schedules, onChangeStatus, onDelete }: VaccinationPageProps) {
  const navigate = useNavigate()
  const { state } = useLocation()
  const [today, setToday] = useState(getToday)
  useEffect(() => {
    function updateToday() { setToday(getToday()) }
    const timer = window.setInterval(updateToday, 60000)
    window.addEventListener('focus', updateToday)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', updateToday)
    }
  }, [])
  const [view, setView] = useState<'pending' | 'completed'>(() => state?.completed ? 'completed' : 'pending')
  const [completedCount, setCompletedCount] = useState(0)
  const [selectedId, setSelectedId] = useState<number | null>(() => typeof state?.vaccinationId === 'number' ? state.vaccinationId : null)
  const selectedSchedule = schedules.find(item => item.vaccinationScheduleId === selectedId)
  const completed = schedules.filter(item => item.completed)
    .sort((first, second) => (second.completedDate ?? '').localeCompare(first.completedDate ?? ''))
  const pending = schedules.filter((item): item is VaccinationSchedule => !item.completed)
    .sort((first, second) => first.scheduledDate.localeCompare(second.scheduledDate))
  const nextSchedule = pending.find(item => item.scheduledDate >= today)

  function open(schedule: VaccinationRecord) {
    setSelectedId(schedule.vaccinationScheduleId)
  }

  return (
    <main className="calendar-tab-page page-content-start flex h-full min-h-0 flex-col overflow-hidden">
      <div className="mobile-calendar-inset"><CalendarTabs /></div>
      <div data-input-scroll-container className="mobile-calendar-inset min-h-0 flex-1 overflow-y-auto pb-6">
        <div className="mobile-calendar-subtabs" role="group" aria-label="접종 상태">
          <button type="button" aria-pressed={view === 'pending'} onClick={() => setView('pending')}>예정</button>
          <button type="button" aria-pressed={view === 'completed'} onClick={() => setView('completed')}>완료</button>
        </div>
        {view === 'pending' ? <>
          <section className="mobile-vaccine-next">
            <h2>가장 가까운 접종</h2>
            {nextSchedule
              ? <VaccinationCard schedule={nextSchedule} today={today} onClick={() => open(nextSchedule)} />
              : <p className="app-empty">다가오는 접종 일정이 없어요.</p>}
          </section>
          <section className="mobile-calendar-separated">
            <div className="mobile-calendar-title">
              <h2>예정 내역</h2>
              <button type="button" className="mobile-calendar-add" aria-label="예방 접종 일정 추가" onClick={() => navigate('/vaccination/new')}>+</button>
            </div>
            {pending.filter(item => item !== nextSchedule).map(item => <VaccinationCard key={item.vaccinationScheduleId}
              schedule={item} today={today} onClick={() => open(item)} />)}
            {!pending.length && <p className="app-empty">등록된 접종 일정이 없어요.</p>}
          </section>
        </> : <section>
          <div className="mobile-calendar-title"><h2>완료 내역</h2></div>
          {completed.map(item => <VaccinationCard key={item.vaccinationScheduleId} schedule={item} today={today} onClick={() => open(item)} />)}
          {!completed.length && <p className="app-empty">완료된 접종이 없어요.</p>}
        </section>}
      </div>
      {completedCount > 0 && <CareToast key={completedCount} tone="success" message="접종 완료로 기록했어요" />}
      {selectedSchedule && <VaccinationDetail key={selectedSchedule.vaccinationScheduleId} schedule={selectedSchedule} onClose={() => setSelectedId(null)}
        onEdit={() => navigate(`/vaccination/${selectedSchedule.vaccinationScheduleId}/edit`)}
        onDelete={async () => {
          await onDelete(selectedSchedule.vaccinationScheduleId)
          setSelectedId(null)
        }}
        onChangeStatus={async date => {
          await onChangeStatus(selectedSchedule.vaccinationScheduleId, date)
          setSelectedId(null)
          setView(date ? 'completed' : 'pending')
          if (date) setCompletedCount(count => count + 1)
        }} />}
    </main>
  )
}

export function VaccinationPageSkeleton() {
  const { state } = useLocation()
  const completed = Boolean(state?.completed)
  const row = (index: number) => <div key={index} className="mobile-calendar-row mobile-vaccine-row" aria-hidden="true">
    <span className="min-w-0 flex-1"><span className="loading-skeleton-bar h-5 w-28" /><span className="loading-skeleton-bar mt-2 h-3 w-20" /></span>
    <span className="loading-skeleton-bar h-4 w-12 shrink-0" />
  </div>
  return <main className="calendar-tab-page page-content-start flex h-full min-h-0 flex-col overflow-hidden">
    <div className="mobile-calendar-inset"><CalendarTabs /></div>
    <div className="mobile-calendar-inset min-h-0 flex-1 overflow-y-auto pb-6">
      <div className="mobile-calendar-subtabs" aria-hidden="true"><button type="button" disabled aria-pressed={!completed}>예정</button><button type="button" disabled aria-pressed={completed}>완료</button></div>
      <div role="status" aria-label="예방접종 로딩 중">
        {!completed && <section className="mobile-vaccine-next"><h2>가장 가까운 접종</h2>{row(0)}</section>}
        <section className={completed ? '' : 'mobile-calendar-separated'}>
          <div className="mobile-calendar-title"><h2>{completed ? '완료 내역' : '예정 내역'}</h2>{!completed && <span className="loading-skeleton-avatar" aria-hidden="true" />}</div>
          {row(1)}{row(2)}
        </section>
      </div>
    </div>
  </main>
}

function VaccinationCard({ schedule, today, onClick }: { schedule: VaccinationRecord; today: string; onClick: () => void }) {
  const date = getVaccinationDate(schedule)
  return (
    <button type="button" onClick={onClick} className="mobile-calendar-row mobile-vaccine-row"
      aria-label={`${getVaccinationTitle(schedule)} ${schedule.completed ? '완료' : '예정'} 상세`}>
      <span><strong>{getVaccinationTitle(schedule)}</strong>{date && <small>{formatVaccinationDate(date)}</small>}</span>
      <span className="mobile-vaccine-day">{date && getDayLabel(date, today)}{!schedule.completed && <span aria-hidden="true"> ›</span>}</span>
    </button>
  )
}

function VaccinationDetail({ schedule, onClose, onEdit, onChangeStatus, onDelete }: { schedule: VaccinationRecord; onClose: () => void; onEdit: () => void; onChangeStatus: (date: string | null) => Promise<void>; onDelete: () => Promise<void> }) {
  const [completedDate, setCompletedDate] = useState(() => schedule.completedDate ?? getToday())
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const appointment = 'scheduledDate' in schedule ? schedule : null

  function completeVaccination() {
    if (!isValidDate(completedDate) || completedDate > getToday()) {
      setError('오늘 또는 이전 날짜로 실제 접종일을 선택해주세요.')
      return
    }
    void saveStatus(completedDate)
  }

  async function saveStatus(date: string | null) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError('')
    try {
      await onChangeStatus(date)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '접종 상태를 저장하지 못했어요.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  async function deleteRecord() {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError('')
    try {
      await onDelete()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '접종 기록을 삭제하지 못했어요.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return (
    <Modal title={schedule.completed ? "접종 상세" : "접종 완료"} onClose={() => { if (!busy.current) onClose() }} variant="sheet">
      <h3 className="mb-1 text-xl font-bold">{getVaccinationTitle(schedule)}</h3>
      {appointment && <p className="mb-2 text-xs text-[#566988]">{getRecommendedPeriod(appointment)}</p>}
      <dl className="space-y-2 rounded-xl bg-[#f4f7fc] p-3 text-sm">
        {appointment && <div><dt className="text-xs text-[#7c7589]">접종 예정일</dt><dd className="mt-1 font-medium">{formatVaccinationDate(appointment.scheduledDate)}</dd></div>}
        {schedule.completedDate && <div><dt className="text-xs text-[#7c7589]">접종 완료일</dt><dd className="mt-1 font-medium">{formatVaccinationDate(schedule.completedDate)}</dd></div>}
        {appointment && <>
          <div><dt className="text-xs text-[#7c7589]">접종 기관</dt><dd className="mt-1 wrap-anywhere">{appointment.institution || '미입력'}</dd></div>
          <div><dt className="text-xs text-[#7c7589]">메모</dt><dd className="mt-1 whitespace-pre-wrap wrap-anywhere">{appointment.memo || '메모 없음'}</dd></div>
        </>}
      </dl>
      {!schedule.completed && <button type="button" disabled={pending} onClick={onEdit}
        className="mt-4 min-h-11 w-full cursor-pointer rounded-xl bg-[#121212] text-sm font-medium text-white hover:bg-[#292929] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#aa83ff]">수정하기</button>}
      <fieldset disabled={pending} className="mt-4">
        <p className="mb-2 text-sm font-semibold">실제 접종일</p>
        <DateField label="실제 접종일 선택" value={completedDate} max={getToday()} onChange={date => {
          setCompletedDate(date)
          setError('')
        }} />
        <button type="button" onClick={completeVaccination} className="babi-primary mt-3 w-full">
          {pending ? '저장 중…' : schedule.completed ? '접종일 저장' : '접종 완료'}
        </button>
        {schedule.completed && appointment && <button type="button" onClick={() => void saveStatus(null)}
          className="mt-4 min-h-11 w-full cursor-pointer rounded-xl border border-[#aa83ff] text-sm font-semibold text-[#7952bf]">접종 예정으로 되돌리기</button>}
      </fieldset>
      {confirmDelete ? <div className="mt-4 rounded-xl bg-[#f4f7fc] p-3">
        <p className="text-sm">이 접종 기록을 삭제할까요?</p>
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={pending} onClick={() => { setConfirmDelete(false); setError('') }} className="min-h-11 flex-1 rounded-xl border border-[#aa83ff] text-sm font-semibold text-[#7952bf]">취소</button>
          <button type="button" disabled={pending} onClick={() => void deleteRecord()} className="min-h-11 flex-1 rounded-xl bg-[#dc2626] text-sm font-semibold text-white disabled:opacity-50">{pending ? '삭제 중…' : '삭제'}</button>
        </div>
      </div> : <button type="button" disabled={pending} onClick={() => { setConfirmDelete(true); setError('') }} className="mt-4 min-h-11 w-full text-sm font-semibold text-red-700 disabled:opacity-50">접종 기록 삭제</button>}
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </Modal>
  )
}
