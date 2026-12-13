import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import CalendarTabs from '../../global/navigation/CalendarTabs'
import CareToast from '../../shared/components/CareToast'
import DateField from '../../shared/components/DateField'
import Modal from '../../shared/components/Modal'
import { formatVaccinationDate, getDayLabel, getRecommendedPeriod, getToday, getVaccinationTitle, isValidDate } from './vaccinationData'
import type { VaccinationSchedule } from './vaccinationData'

type VaccinationPageProps = {
  schedules: VaccinationSchedule[]
  onChangeStatus: (id: number, completedDate: string | null) => void
}

export default function VaccinationPage({ schedules, onChangeStatus }: VaccinationPageProps) {
  const navigate = useNavigate()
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
  const [view, setView] = useState<'pending' | 'completed'>('pending')
  const [completedCount, setCompletedCount] = useState(0)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const selectedSchedule = schedules.find(item => item.vaccinationScheduleId === selectedId)
  const completed = schedules.filter(item => item.completed)
    .sort((first, second) => (second.completedDate ?? '').localeCompare(first.completedDate ?? ''))
  const pending = schedules.filter(item => !item.completed)
    .sort((first, second) => first.scheduledDate.localeCompare(second.scheduledDate))
  const nextSchedule = pending.find(item => item.scheduledDate >= today)

  function open(schedule: VaccinationSchedule) {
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
        onChangeStatus={date => {
          onChangeStatus(selectedSchedule.vaccinationScheduleId, date)
          setSelectedId(null)
          setView(date ? 'completed' : 'pending')
          if (date) setCompletedCount(count => count + 1)
        }} />}
    </main>
  )
}

function VaccinationCard({ schedule, today, onClick }: { schedule: VaccinationSchedule; today: string; onClick: () => void }) {
  const date = schedule.completedDate ?? schedule.scheduledDate
  return (
    <button type="button" onClick={onClick} className="mobile-calendar-row mobile-vaccine-row"
      aria-label={`${getVaccinationTitle(schedule)} ${schedule.completed ? '완료' : '예정'} 상세`}>
      <span><strong>{getVaccinationTitle(schedule)}</strong><small>{formatVaccinationDate(date)}</small></span>
      <span className="mobile-vaccine-day">{getDayLabel(date, today)}{!schedule.completed && <span aria-hidden="true"> ›</span>}</span>
    </button>
  )
}

function VaccinationDetail({ schedule, onClose, onEdit, onChangeStatus }: { schedule: VaccinationSchedule; onClose: () => void; onEdit: () => void; onChangeStatus: (date: string | null) => void }) {
  const [completedDate, setCompletedDate] = useState(getToday)
  const [error, setError] = useState('')

  function completeVaccination() {
    if (!isValidDate(completedDate) || completedDate > getToday()) {
      setError('오늘 또는 이전 날짜로 실제 접종일을 선택해주세요.')
      return
    }
    onChangeStatus(completedDate)
  }

  return (
    <Modal title={schedule.completed ? "접종 상세" : "접종 완료"} onClose={onClose} variant="sheet">
      <h3 className="mb-1 text-xl font-bold">{getVaccinationTitle(schedule)}</h3>
      <p className="mb-2 text-xs text-[#566988]">{getRecommendedPeriod(schedule)}</p>
      <dl className="space-y-2 rounded-xl bg-[#f4f7fc] p-3 text-sm">
        <div><dt className="text-xs text-[#7c7589]">접종 예정일</dt><dd className="mt-1 font-medium">{formatVaccinationDate(schedule.scheduledDate)}</dd></div>
        {schedule.completedDate && <div><dt className="text-xs text-[#7c7589]">접종 완료일</dt><dd className="mt-1 font-medium">{formatVaccinationDate(schedule.completedDate)}</dd></div>}
        <div><dt className="text-xs text-[#7c7589]">접종 기관</dt><dd className="mt-1 wrap-anywhere">{schedule.institution || '미입력'}</dd></div>
        <div><dt className="text-xs text-[#7c7589]">메모</dt><dd className="mt-1 whitespace-pre-wrap wrap-anywhere">{schedule.memo || '메모 없음'}</dd></div>
      </dl>
      <button type="button" onClick={onEdit}
        className="mt-4 min-h-11 w-full cursor-pointer rounded-xl bg-[#121212] text-sm font-medium text-white hover:bg-[#292929] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#aa83ff]">수정하기</button>
      {schedule.completed ? <button type="button" onClick={() => onChangeStatus(null)}
        className="mt-4 min-h-11 w-full cursor-pointer rounded-xl border border-[#aa83ff] text-sm font-semibold text-[#7952bf]">접종 예정으로 되돌리기</button>
        : <div className="mt-4">
          <p className="mb-2 text-sm font-semibold">실제 접종일</p>
          <DateField label="실제 접종일 선택" value={completedDate} max={getToday()} onChange={date => {
            setCompletedDate(date)
            setError('')
          }} />
          {error && <p id="vaccination-completed-error" role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
          <button type="button" onClick={completeVaccination} className="babi-primary mt-3 w-full">접종 완료</button>
        </div>}
    </Modal>
  )
}
