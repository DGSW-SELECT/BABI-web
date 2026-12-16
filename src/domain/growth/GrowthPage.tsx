import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import CalendarTabs from '../../global/navigation/CalendarTabs'
import { growthLabels, growthTypes } from './growthData'
import type { GrowthRecord, GrowthType } from './growthData'
import { getGrowthChart, type GrowthChartData } from './growthApi'
import '../../shared/components/LoadingSkeleton.css'
import { ACCESS_DENIED_MESSAGE } from '../../global/api/sessionClient'
import PermissionDenied from '../../shared/components/PermissionDenied'

type GrowthPageProps = {
  records: GrowthRecord[]
  babyId: number
}

export default function GrowthPage({ records, babyId }: GrowthPageProps) {
  const navigate = useNavigate()
  const [selectedType, setSelectedType] = useState<GrowthType>('height')
  const [chart, setChart] = useState<GrowthChartData | null>(null)
  const [chartError, setChartError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    getGrowthChart(babyId, controller.signal).then(setChart).catch((error: unknown) => {
      if (!controller.signal.aborted) setChartError(error instanceof Error ? error.message : '그래프를 불러오지 못했어요.')
    })
    return () => controller.abort()
  }, [babyId, attempt])

  const chartRecords = chart?.measurements.map(item => ({
    ...records.find(record => record.id === item.growthRecordId), id: item.growthRecordId,
    date: item.measuredDate, height: item.heightCm ?? undefined, weight: item.weightKg ?? undefined,
  })) ?? []

  const measurements = sortGrowthRecords(records).reverse().filter(record => Number.isFinite(record[selectedType]))

  return (
    <main className="calendar-tab-page page-content-start flex h-full min-h-0 flex-col overflow-hidden">
      <div className="mobile-calendar-inset"><CalendarTabs /></div>
      <div data-input-scroll-container className="mobile-calendar-inset min-h-0 flex-1 overflow-y-auto pb-6">
        <div className="mobile-calendar-subtabs" role="group" aria-label="성장 지표 선택">
          {growthTypes.map(type => <button key={type} type="button" aria-pressed={type === selectedType}
            onClick={() => setSelectedType(type)}>{growthLabels[type].name}</button>)}
        </div>
        {chartError === ACCESS_DENIED_MESSAGE ? <PermissionDenied /> : chartError ? <p role="alert" className="py-8 text-sm">{chartError} <button type="button" className="underline" onClick={() => { setChartError(''); setAttempt(value => value + 1) }}>다시 시도</button></p>
          : chart ? <GrowthChart key={selectedType} records={chartRecords} selectedType={selectedType} />
          : <GrowthChartSkeleton />}
        <section className="mobile-calendar-separated">
          <div className="mobile-calendar-title">
            <h2>측정 기록</h2>
            <button className="mobile-calendar-add" type="button" aria-label="성장 기록 추가" onClick={() => navigate('/growth/new')}>+</button>
          </div>
          {measurements.map(record => <button type="button" key={record.id} className="mobile-calendar-row"
            onClick={() => navigate(`/growth/${record.id}`)}>
            <span>{formatMeasurementDate(record.date)}</span>
            <strong>{record[selectedType]} {growthLabels[selectedType].unit}</strong>
          </button>)}
        </section>
      </div>
    </main>
  )
}

function GrowthChartSkeleton() {
  return <div role="status" aria-label="성장 그래프 로딩 중">
    <span aria-hidden="true" className="loading-skeleton-bar mb-1 h-3 w-7" />
    <div aria-hidden="true" className="aspect-[320/210] w-full py-3 pr-4">
      <div className="flex h-full flex-col justify-between">
        {[0, 1, 2, 3].map(index => <div key={index} className="flex items-center gap-2">
          <span className="loading-skeleton-bar h-2.5 w-6 shrink-0" />
          <span className="h-px flex-1 bg-[#dce5f7]" />
        </div>)}
      </div>
    </div>
    <div aria-hidden="true" className="flex justify-between pl-10 pr-4">
      {[0, 1, 2, 3].map(index => <span key={index} className="loading-skeleton-bar h-2.5 w-9" />)}
    </div>
  </div>
}

export function GrowthPageSkeleton() {
  return <main className="calendar-tab-page page-content-start flex h-full min-h-0 flex-col overflow-hidden">
    <div className="mobile-calendar-inset"><CalendarTabs /></div>
    <div className="mobile-calendar-inset min-h-0 flex-1 overflow-y-auto pb-6">
      <div className="mobile-calendar-subtabs" aria-hidden="true"><button type="button" disabled aria-pressed="true">키</button><button type="button" disabled aria-pressed="false">몸무게</button></div>
      <GrowthChartSkeleton />
      <section className="mobile-calendar-separated" role="status" aria-label="성장 기록 로딩 중">
        <div className="mobile-calendar-title"><h2>측정 기록</h2></div>
        {[0, 1].map(index => <div key={index} className="mobile-calendar-row" aria-hidden="true"><span className="loading-skeleton-bar h-4 w-16" /><span className="loading-skeleton-bar h-4 w-20" /></div>)}
      </section>
    </div>
  </main>
}

function formatMeasurementDate(date: string) {
  const [, month, day] = date.split('-').map(Number)
  return `${month}월 ${day}일`
}

function GrowthChart({ records, selectedType }: { records: GrowthRecord[]; selectedType: GrowthType }) {
  const chartRef = useRef<HTMLDivElement>(null)
  const [showTooltip, setShowTooltip] = useState(true)
  const { name, unit, step } = growthLabels[selectedType]
  const chartRecords = getChartRecords(records, selectedType)

  useEffect(() => {
    function closeTooltip(event: PointerEvent) {
      if (event.target instanceof Node && !chartRef.current?.contains(event.target)) setShowTooltip(false)
    }
    document.addEventListener('pointerdown', closeTooltip)
    return () => document.removeEventListener('pointerdown', closeTooltip)
  }, [])

  if (chartRecords.length === 0) return <p className="py-[70px] text-center text-[#94999e]">아직 성장 기록이 없어요.</p>

  const valueAxis = getValueAxis(chartRecords.map((record) => record.value), step)

  // 상세창으로 포인터나 포커스를 옮겨도 선택한 기록을 유지합니다.
  return (
    <div ref={chartRef} aria-label={`${name} 성장 기록 그래프`} role="group"
      className="[&_.recharts-line-dot]:cursor-pointer [&_g]:outline-none [&_.recharts-surface]:outline-none [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-[#405eae]"
      onMouseEnter={(event) => event.stopPropagation()}
      onBlurCapture={(event) => {
        if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) event.stopPropagation()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setShowTooltip(false)
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') setShowTooltip(true)
      }}>
      <p className="pb-1 text-xs text-[#566988]">{unit}</p>
      <div className="aspect-[320/210] w-full">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart data={chartRecords} margin={{ top: 10, right: 17, left: -3, bottom: 0 }} onClick={() => setShowTooltip(true)} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="#dce5f7" />
            <XAxis dataKey="date" padding={{ left: 15, right: 15 }}
              tickFormatter={formatMeasurementDate} tick={{ fontSize: 11, fill: '#566988' }} axisLine={false} tickLine={false} interval={0} height={26} />
            <YAxis domain={[valueAxis.min, valueAxis.max]} ticks={valueAxis.ticks} width={32}
              tick={{ fontSize: 11, fill: '#566988' }} axisLine={false} tickLine={false} />
            <Line dataKey="value" type="linear" stroke="#405eae" strokeWidth={2.4} dot={{ r: 4, fill: 'white', strokeWidth: 2 }} activeDot={{ r: 5 }} isAnimationActive={false} />
            <Tooltip trigger="click" active={showTooltip ? undefined : false} cursor={false} isAnimationActive={false}
              wrapperStyle={{ pointerEvents: 'auto', zIndex: 20 }}
              content={({ active, payload }) => active && payload?.length ? (
                <GrowthTooltip record={payload[0].payload} onClose={() => setShowTooltip(false)} />
              ) : null} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function GrowthTooltip({ record, onClose }: { record: GrowthRecord; onClose: () => void }) {
  const navigate = useNavigate()
  return (
    <div role="dialog" aria-label={`${record.date} 성장 기록`}
      onMouseMove={(event) => event.stopPropagation()}
      onTouchMove={(event) => event.stopPropagation()}
      onTouchEnd={(event) => event.stopPropagation()}
      className="w-[220px] max-w-[calc(100vw_-_80px)] rounded-[20px] border border-[var(--app-border)] bg-white p-3 text-xs text-[var(--app-ink)] shadow-[var(--app-shadow)]">
      <div className="mb-2 flex items-center justify-between gap-1">
        <h3 className="text-sm font-bold">{record.date.replaceAll('-', '. ')} 기록</h3>
        <button type="button" aria-label="기록 상세 닫기" onClick={(event) => { event.stopPropagation(); onClose() }}
          className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-[var(--app-field)] text-lg text-[var(--app-muted)] hover:text-[var(--app-blue)] focus-visible:outline-2 focus-visible:outline-[var(--app-blue)]">×</button>
      </div>
      <dl className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--app-field)] p-2">
        <div><dt className="text-[11px] text-[var(--app-muted)]">키</dt><dd className="mt-0.5 font-semibold">{formatGrowthValue(record.height, 'cm')}</dd></div>
        <div><dt className="text-[11px] text-[var(--app-muted)]">몸무게</dt><dd className="mt-0.5 font-semibold">{formatGrowthValue(record.weight, 'kg')}</dd></div>
      </dl>
      <p className="mt-2 font-semibold">메모</p>
      <p className="mt-1 max-h-20 overflow-y-auto overscroll-contain whitespace-pre-wrap wrap-anywhere text-[var(--app-muted)]">{record.memo?.trim() || '메모 없음'}</p>
      <button type="button" onClick={(event) => { event.stopPropagation(); navigate(`/growth/${record.id}`) }}
        className="babi-primary mt-3 cursor-pointer hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--app-blue)]">상세 보기</button>
    </div>
  )
}

function sortGrowthRecords(records: GrowthRecord[]) {
  return [...records].sort((first, second) => first.date.localeCompare(second.date) || first.id - second.id)
}

function getValueAxis(values: number[], baseStep: number) {
  if (values.length === 0) return { min: 0, max: baseStep, ticks: [0, baseStep], step: baseStep }
  const smallest = Math.min(...values)
  const largest = Math.max(...values)
  const step = Math.max(baseStep, Math.ceil((largest - smallest) / 5 / baseStep) * baseStep)
  let min = Math.floor(smallest / step) * step
  let max = Math.ceil(largest / step) * step
  while (Math.round((max - min) / step) < 3) {
    if (smallest < 0 || min > 0) min -= step
    if (Math.round((max - min) / step) < 3) max += step
  }
  const ticks: number[] = []
  for (let value = min; value <= max; value += step) ticks.push(Number(value.toPrecision(12)))
  return { min, max, ticks, step }
}

function getChartRecords(records: GrowthRecord[], type: GrowthType) {
  return sortGrowthRecords(records)
    .filter((record) => typeof record[type] === 'number' && Number.isFinite(record[type]))
    .slice(-6)
    .map((record) => ({ ...record, value: Number(record[type]) }))
}

function formatGrowthValue(value: number | undefined, unit: string) {
  if (value === undefined || !Number.isFinite(value)) return '미입력'
  return `${value.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} ${unit}`
}
