import { useState } from 'react'
import { useNavigate } from 'react-router'
import CalendarTabs from '../../global/navigation/CalendarTabs'
import DateField from '../../shared/components/DateField'
import Modal from '../../shared/components/Modal'
import type { GrowthRecord } from '../growth/growthData'
import { getDayLabel, getVaccinationTitle } from '../vaccination/vaccinationData'
import type { VaccinationSchedule } from '../vaccination/vaccinationData'
import { formatScheduleDate, formatScheduleTime, getDateKey, getMonthDays } from './scheduleData'
import type { Schedule } from './scheduleData'

type SchedulePageProps = {
  schedules: Schedule[]
  records: GrowthRecord[]
  vaccinations: VaccinationSchedule[]
  selectedDate: string
  onSelectDate: (date: string) => void
  onDelete: (id: number) => void
}

export default function SchedulePage({ schedules, records, vaccinations, selectedDate, onSelectDate, onDelete }: SchedulePageProps) {
  const navigate = useNavigate()
  const [month, setMonth] = useState(() => new Date(`${selectedDate.slice(0, 7)}-01T12:00:00`))
  const [selectedSchedule, setSelectedSchedule] = useState<Schedule | null>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const today = getDateKey()
  const days = getMonthDays(month)
  const daySchedules = schedules.filter((item) => item.date === selectedDate).sort((a, b) => a.time.localeCompare(b.time))
  const dayRecords = records.filter((item) => item.date === selectedDate)
  const dayVaccinations = vaccinations.filter((item) => (item.completedDate || item.scheduledDate) === selectedDate)
  const hasItems = daySchedules.length + dayRecords.length + dayVaccinations.length > 0

  function selectDate(date: Date) {
    onSelectDate(getDateKey(date))
    if (date.getMonth() !== month.getMonth() || date.getFullYear() !== month.getFullYear()) {
      setMonth(new Date(date.getFullYear(), date.getMonth(), 1, 12))
    }
  }

  function moveMonth(direction: number) {
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + direction, 1, 12)
    setMonth(nextMonth)
    onSelectDate(getDateKey(nextMonth))
  }

  function closeScheduleDetail() {
    setSelectedSchedule(null)
    setShowDeleteConfirm(false)
  }

  function deleteSelectedSchedule() {
    if (!selectedSchedule) return
    onDelete(selectedSchedule.id)
    closeScheduleDetail()
  }

  return (
    <main aria-label="일정 캘린더" className="calendar-tab-page page-content-start flex h-full min-h-0 flex-col overflow-hidden bg-[#f7f8f9] text-sm text-[#121212]">
      <div className="shrink-0 mobile-calendar-inset">
        <CalendarTabs />
      </div>
      <div data-input-scroll-container className="min-h-0 flex-1 overflow-y-auto overscroll-none mobile-calendar-inset pb-6">
        <section aria-label="월별 달력" className="mobile-calendar-grid">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" aria-label="이전 달" onClick={() => moveMonth(-1)}
              className="flex size-10 cursor-pointer items-center justify-center rounded-xl hover:bg-[#f7f8f9] focus-visible:outline-2 focus-visible:outline-[#4d9fff]">
              <MonthArrow />
            </button>
            <h2 aria-live="polite" className="text-lg font-semibold">{month.getFullYear()}년 {month.getMonth() + 1}월</h2>
            <button type="button" aria-label="다음 달" onClick={() => moveMonth(1)}
              className="flex size-10 cursor-pointer items-center justify-center rounded-xl hover:bg-[#f7f8f9] focus-visible:outline-2 focus-visible:outline-[#4d9fff]">
              <MonthArrow next />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-[11px] text-[#92979d]" aria-hidden="true">
            {['일', '월', '화', '수', '목', '금', '토'].map((day, index) => <span key={day} className={`py-2 ${index === 0 ? 'text-[#ff7575]' : index === 6 ? 'text-[#4d9fff]' : ''}`}>{day}</span>)}
          </div>
          <div className="grid grid-cols-7" aria-label="날짜 선택">
            {days.map((date) => {
              const key = getDateKey(date)
              const inMonth = date.getMonth() === month.getMonth()
              if (!inMonth) return <span aria-hidden="true" key={key} />
              const hasSchedule = schedules.some((item) => item.date === key)
              const hasGrowth = records.some((item) => item.date === key)
              const hasVaccination = vaccinations.some((item) => (item.completedDate || item.scheduledDate) === key)
              const marks = [hasSchedule && '일정', hasGrowth && '성장 기록', hasVaccination && '예방 접종'].filter(Boolean).join(', ')
              return (
                <button key={key} type="button" aria-label={`${key}${key === today ? ' 오늘' : ''}${marks ? ` · ${marks}` : ''}`}
                  aria-pressed={selectedDate === key} aria-current={key === today ? 'date' : undefined} onClick={() => selectDate(date)}
                  className={`flex min-h-9 cursor-pointer flex-col items-center justify-center rounded-xl text-base focus-visible:outline-2 focus-visible:outline-[#4d9fff] ${date.getDay() === 0 ? 'text-[#b9515c]' : date.getDay() === 6 ? 'text-[#5877a8]' : 'text-[#1d2947]'}`}>
                  <span className={`flex size-7 items-center justify-center rounded-full ${selectedDate === key ? 'bg-[#dceaff] font-semibold text-[#315e9a]' : key === today ? 'font-semibold underline decoration-[#4d9fff] underline-offset-4' : ''}`}>{date.getDate()}</span>
                  <span aria-hidden="true" className="mt-0.5 flex h-1.5 gap-0.5">
                    {hasSchedule && <span className="size-1 rounded-full bg-[#4d9fff]" />}
                    {hasGrowth && <span className="size-1 rounded-full bg-[#63c980]" />}
                    {hasVaccination && <span className="size-1 rounded-full bg-[#aa83ff]" />}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
        <section aria-label="선택한 날짜 기록" className="mobile-calendar-separated">
          <div className="mobile-calendar-title">
            <DateField label="일정 날짜 선택" value={selectedDate} onChange={date => selectDate(new Date(`${date}T12:00:00`))} displayValue={formatScheduleDate(selectedDate)} className="mobile-calendar-day-title" />
            <button type="button" className="mobile-calendar-add" aria-label="일정 추가" onClick={() => navigate('/schedule/new')}>+</button>
          </div>
          <div className="space-y-2.5">
            {daySchedules.map((item) => <DayCard key={`schedule-${item.id}`} type="schedule" title="일정" description={item.title} value={formatScheduleTime(item.time)} onClick={() => setSelectedSchedule(item)} />)}
            {dayRecords.map((item) => <DayCard key={`growth-${item.id}`} type="growth" title="성장 기록"
              description={[item.height !== undefined && `키 ${item.height}cm`, item.weight !== undefined && `몸무게 ${item.weight}kg`].filter(Boolean).join(' · ')}
              value="기록 보기" onClick={() => navigate('/growth')} />)}
            {dayVaccinations.map((item) => <DayCard key={`vaccination-${item.vaccinationScheduleId}`} type="vaccination" title={item.completed ? '예방접종 완료' : '예방접종 예정'}
              description={getVaccinationTitle(item)} value={item.completed ? '완료' : getDayLabel(item.scheduledDate, today)} onClick={() => navigate('/vaccination')} />)}
            {!hasItems && <p className="rounded-[17px] border border-[#d6d6d6] bg-white px-5 py-6 text-center text-sm text-[#92979d]">이 날짜에 등록된 일정이 없어요.</p>}
          </div>
        </section>

      </div>
      {selectedSchedule && <Modal title={showDeleteConfirm ? '일정 삭제' : selectedSchedule.title} onClose={closeScheduleDetail}>
        {showDeleteConfirm ? <>
          <p className="text-sm leading-6 wrap-anywhere">‘{selectedSchedule.title}’ 일정을 삭제할까요?</p>
          <p className="mt-2 text-xs leading-5 text-[#92979d]">선택한 일정만 삭제되며, 다른 기록은 유지돼요.</p>
          <div className="mt-5 flex gap-3">
            <button type="button" autoFocus onClick={() => setShowDeleteConfirm(false)}
              className="min-h-11 flex-1 cursor-pointer rounded-xl border border-[#d6d6d6] text-sm focus-visible:outline-2 focus-visible:outline-[#4d9fff]">취소</button>
            <button type="button" onClick={deleteSelectedSchedule}
              className="min-h-11 flex-1 cursor-pointer rounded-xl bg-[#c94444] text-sm font-medium text-white hover:bg-[#b73838] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c94444]">삭제</button>
          </div>
        </> : <>
          <dl className="space-y-4 text-sm">
            <div><dt className="text-xs text-[#92979d]">날짜</dt><dd className="mt-1">{selectedSchedule.date.replaceAll('-', '. ')} · {formatScheduleDate(selectedSchedule.date)}</dd></div>
            <div><dt className="text-xs text-[#92979d]">시간</dt><dd className="mt-1">{formatScheduleTime(selectedSchedule.time)}</dd></div>
            <div><dt className="text-xs text-[#92979d]">메모</dt><dd className="mt-1 whitespace-pre-wrap wrap-anywhere">{selectedSchedule.memo || '메모 없음'}</dd></div>
          </dl>
          <button type="button" onClick={() => setShowDeleteConfirm(true)}
            className="mt-5 min-h-11 w-full cursor-pointer rounded-xl border border-[#e5baba] text-sm font-medium text-[#b73838] hover:bg-[#fff6f6] focus-visible:outline-2 focus-visible:outline-[#c94444]">일정 삭제</button>
        </>}
      </Modal>}
    </main>
  )
}

function MonthArrow({ next = false }: { next?: boolean }) {
  return <svg className={next ? 'rotate-180' : ''} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
}

function DayCard({ type, title, description, value, onClick }: { type: 'schedule' | 'growth' | 'vaccination'; title: string; description: string; value: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mobile-calendar-row mobile-calendar-event" data-event={type}>
      <span className="mobile-calendar-event-dot" aria-hidden="true" />
      <span className="min-w-0 flex-1"><small>{title}</small><strong className="block break-words">{description}</strong></span>
      <small className="shrink-0">{value}</small>
    </button>
  )
}
