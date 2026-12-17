import { useState } from 'react'
import ScheduleDetail from './ScheduleDetail'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import CalendarTabs from '../../global/navigation/CalendarTabs'
import DateField from '../../shared/components/DateField'
import '../../shared/components/LoadingSkeleton.css'
import type { GrowthRecord } from '../growth/growthData'
import { getDayLabel, getVaccinationDate, getVaccinationTitle } from '../vaccination/vaccinationData'
import type { VaccinationRecord } from '../vaccination/vaccinationData'
import { formatScheduleTime, type GeneralSchedule } from './scheduleApi'
import { getDateKey, getMonthDays } from './scheduleData'

type SchedulePageProps = {
  schedules: GeneralSchedule[]
  canAdd: boolean
  records: GrowthRecord[]
  vaccinations: VaccinationRecord[]
  selectedDate: string
  onSelectDate: (date: string) => void
  loading: boolean
  status: ReactNode
  onUpdate: (id: number, draft: import('./scheduleApi').ScheduleDraft) => Promise<void>
  onDelete: (id: number) => Promise<void>
  showEmpty: boolean
}

export default function SchedulePage({ schedules, canAdd, records, vaccinations, selectedDate, onSelectDate, loading, status, showEmpty, onUpdate, onDelete }: SchedulePageProps) {
  const navigate = useNavigate()
  const [month, setMonth] = useState(() => new Date(`${selectedDate.slice(0, 7)}-01T12:00:00`))
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const selectedSchedule = schedules.find(item => item.id === selectedId)
  const today = getDateKey()
  const days = getMonthDays(month)
  const daySchedules = schedules.filter(item => item.scheduledDate === selectedDate).sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime))
  const dayRecords = records.filter((item) => item.date === selectedDate)
  const dayVaccinations = vaccinations.filter(item => getVaccinationDate(item) === selectedDate)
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

  return (
    <main aria-label="캘린더" className="calendar-tab-page page-content-start flex h-full min-h-0 flex-col overflow-hidden bg-[#f7f8f9] text-sm text-[#121212]">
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
              const hasSchedule = schedules.some(item => item.scheduledDate === key)
              const hasGrowth = records.some((item) => item.date === key)
              const hasVaccination = vaccinations.some(item => getVaccinationDate(item) === key)
              const marks = [hasSchedule && '일정', hasGrowth && '성장 기록', hasVaccination && '예방 접종'].filter(Boolean).join(', ')
              return (
                <button key={key} type="button" aria-label={`${key}${key === today ? ' 오늘' : ''}${marks ? ` · ${marks}` : ''}`}
                  aria-pressed={selectedDate === key} aria-current={key === today ? 'date' : undefined} onClick={() => selectDate(date)}
                  className={`flex min-h-9 cursor-pointer flex-col items-center justify-center rounded-xl text-base focus-visible:outline-2 focus-visible:outline-[#4d9fff] ${date.getDay() === 0 ? 'text-[#b9515c]' : date.getDay() === 6 ? 'text-[#5877a8]' : 'text-[#1d2947]'}`}>
                  <span className={`flex size-7 items-center justify-center rounded-full ${selectedDate === key ? 'bg-[#dceaff] font-semibold text-[#315e9a]' : key === today ? 'font-semibold underline decoration-[#4d9fff] underline-offset-4' : ''}`}>{date.getDate()}</span>
                  <span aria-hidden="true" className="mt-0.5 flex h-1.5 gap-0.5">
                    {hasSchedule && <span className="size-1 rounded-full bg-[#4263b5]" />}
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
            <DateField label="달력 날짜 선택" value={selectedDate} onChange={date => selectDate(new Date(`${date}T12:00:00`))} displayValue={new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long" }).format(new Date(`${selectedDate}T12:00:00`))} hideChevron className="mobile-calendar-day-title" />
            {canAdd && (
              <button type="button" aria-label="일정 추가" onClick={() => navigate('/schedule/new')}
                className="grid size-9 place-items-center rounded-full bg-[#4263b5] text-white shadow-md focus-visible:outline-2 focus-visible:outline-offset-2">
                <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M8 2v12M2 8h12" />
                </svg>
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {status}
            {loading && <DayRecordsSkeleton />}
            {!loading && daySchedules.map(item => <button type="button" key={item.id} onClick={() => setSelectedId(item.id)} className="mobile-calendar-row mobile-calendar-event w-full text-left" data-event="schedule">
              <span className="mobile-calendar-event-dot" /><span className="min-w-0 flex-1"><small>일정</small><strong className="break-words">{item.title}</strong>{item.memo && <small className="whitespace-pre-wrap break-words">{item.memo}</small>}</span><small>{formatScheduleTime(item.scheduledTime)}</small>
            </button>)}
            {!loading && dayRecords.map((item) => <DayCard key={`growth-${item.id}`} type="growth" title="성장 기록"
              description={[item.height !== undefined && `키 ${item.height}cm`, item.weight !== undefined && `몸무게 ${item.weight}kg`].filter(Boolean).join(' · ')}
              value="기록 보기" onClick={() => navigate(`/growth/${item.id}/edit`)} />)}
            {!loading && dayVaccinations.map((item) => <DayCard key={`vaccination-${item.vaccinationScheduleId}`} type="vaccination" title={item.completed ? '예방접종 완료' : '예방접종 예정'}
              description={getVaccinationTitle(item)} value={item.completed ? '완료' : getDayLabel(selectedDate, today)} onClick={() => navigate('/vaccination', { state: { completed: item.completed, vaccinationId: item.vaccinationScheduleId } })} />)}
            {showEmpty && !loading && !hasItems && <p className="mobile-calendar-empty">이 날짜에 표시할 기록이 없어요.</p>}
          </div>
        </section>

      </div>
      {selectedSchedule && <ScheduleDetail key={selectedSchedule.id} schedule={selectedSchedule} canEdit={canAdd}
        onClose={() => setSelectedId(null)} onSave={draft => onUpdate(selectedSchedule.id, draft)}
        onDelete={() => onDelete(selectedSchedule.id)} />}
    </main>
  )
}

function DayRecordsSkeleton() {
  return <div role="status" aria-label="날짜별 기록 로딩 중">
    {[0, 1].map(index => <div key={index} className="mobile-calendar-row mobile-calendar-event" aria-hidden="true">
      <span className="loading-skeleton-bar size-2 shrink-0 rounded-full" />
      <span className="min-w-0 flex-1"><span className="loading-skeleton-bar h-3 w-16" /><span className="loading-skeleton-bar mt-2 h-4 w-28 max-w-full" /></span>
      <span className="loading-skeleton-bar h-3 w-12 shrink-0" />
    </div>)}
  </div>
}

function MonthArrow({ next = false }: { next?: boolean }) {
  return <svg className={next ? 'rotate-180' : ''} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
}

function DayCard({ type, title, description, value, onClick }: { type: 'growth' | 'vaccination'; title: string; description: string; value: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mobile-calendar-row mobile-calendar-event" data-event={type}>
      <span className="mobile-calendar-event-dot" aria-hidden="true" />
      <span className="min-w-0 flex-1"><small>{title}</small><strong className="block break-words">{description}</strong></span>
      <small className="shrink-0">{value}</small>
    </button>
  )
}
