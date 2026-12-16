import LoadingSkeleton from "../../shared/components/LoadingSkeleton";
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import DateTimeSheet from '../../shared/components/DateTimeSheet'
import { displayDate } from '../../shared/components/date-time-labels'
import { parseRecordDate } from '../care-record/record-date'
import { ApiError } from '../../global/api/sessionClient'
import { createDailyReport, deleteDailyReport, generateDailyReport, getDailyReport, updateDailyReport } from './aiReportApi'
import type { DailyReport } from './aiReportApi'
import { listCareRecords, recordDateKey } from '../care-record/care-record-api'
import type { CareRecord } from '../care-record/care-record-data'
import Modal from '../../shared/components/Modal'
import { aiReportCategories, aiReportDate } from './aiReportData'
import type { AiReportItem, AiReportType } from './aiReportData'

function sleepMinutes(record: CareRecord): number | null {
  const candidates = [record.value, ...(record.note?.split(' · ').slice(1, 2) ?? [])]
  for (const candidate of candidates) {
    const match = candidate.trim().match(/^(?:(\d+)\s*시간)?\s*(?:(\d+)\s*분)?$/)
    if (match && (match[1] !== undefined || match[2] !== undefined)) return Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0)
    const range = candidate.trim().match(/^(오전|오후)?\s*(\d{1,2}):(\d{2})\s*[~～]\s*(오전|오후)?\s*(\d{1,2}):(\d{2})$/)
    if (range) {
      const toMinutes = (period: string | undefined, hour: string, minute: string) => {
        const h = Number(hour), m = Number(minute)
        if (m > 59 || h > 23 || (period && (h < 1 || h > 12))) return null
        return (period ? h % 12 + (period === '오후' ? 12 : 0) : h) * 60 + m
      }
      const start = toMinutes(range[1], range[2], range[3])
      const end = toMinutes(range[4] || range[1], range[5], range[6])
      if (start !== null && end !== null && end > start) return end - start
    }
  }
  return null
}

function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const remaining = minutes % 60
  return [hours ? `${hours}시간` : '', remaining || !hours ? `${remaining}분` : ''].filter(Boolean).join(' ')
}

function numericValue(record: CareRecord) {
  if (record.category === '수유' && !/^\d+(?:\.\d+)?\s*mL$/i.test(record.value)) return Number.NaN
  return Number.parseFloat(record.value)
}

function reportItems(records: CareRecord[], status: string): AiReportItem[] {
  return aiReportCategories.map((item) => {
    const entries = records.filter((record) => record.category === item.name)
    const values = entries.map(numericValue).filter(Number.isFinite)
    let value = '—'
    let description = entries.length ? `오늘 기록 ${entries.length}회` : status
    if (item.type === 'feeding' && values.length) {
      value = `${values.reduce((total, n) => total + n, 0)}ml`
      description = `총 ${value}`
    } else if (item.type === 'temperature' && values.length) {
      value = `${(values.reduce((total, n) => total + n, 0) / values.length).toFixed(1)}도`
    } else if (item.type === 'sleep' && entries.length) {
      const durations = entries.map(sleepMinutes)
      const known = durations.filter((duration): duration is number => duration !== null)
      if (known.length) {
        value = formatMinutes(known.reduce((total, duration) => total + duration, 0))
        description = known.length === durations.length ? `최장 ${formatMinutes(Math.max(...known))}` : '확인 가능한 시간만 합산'
      } else {
        description = '일부 수면 시간을 확인할 수 없어요.'
      }
    }
    return { ...item, value, description, detail: description, feedback: entries.length ? `오늘 ${item.name} 기록 ${entries.length}회가 있어요.` : status,
      records: entries.map((record) => ({ time: record.time, value: item.type === 'sleep' && sleepMinutes(record) !== null ? formatMinutes(sleepMinutes(record)!) : record.value || '기록됨', memo: record.note })) }
  })
}

const cardColors = {
  sleep: 'border-[#a783ff] bg-[#f0edf8] text-[#a783ff]',
  feeding: 'border-[#4aa3ff] bg-[#e9f1f8] text-[#4aa3ff]',
  temperature: 'border-[#58cb7d] bg-[#eaf3ee] text-[#58cb7d]',
  crying: 'border-[#ffa58b] bg-[#faf2ee] text-[#ffa58b]',
}

const reportTabs = [
  { key: 'all', label: '전체' }, { key: 'sleep', label: '수면' },
  { key: 'feeding', label: '수유' }, { key: 'temperature', label: '체온' },
] as const
type ReportTab = typeof reportTabs[number]['key']
type Metric = Exclude<ReportTab, 'all'>
const metrics: Record<Metric, { label: string; summary: string; chart: string; unit: string }> = {
  sleep: { label: '수면', summary: '수면 시간', chart: '일별 수면 시간', unit: '시간' },
  feeding: { label: '수유', summary: '수유량', chart: '일별 수유량', unit: 'mL' },
  temperature: { label: '체온', summary: '평균 체온', chart: '일별 평균 체온', unit: '°C' },
}

function dailyMetric(records: CareRecord[], metric: Metric): number | null {
  const label = metrics[metric].label
  const values = records.filter(r => r.category === label).map(r => metric === 'sleep' ? sleepMinutes(r) : numericValue(r))
    .filter((value): value is number => value !== null && Number.isFinite(value))
  if (!values.length) return null
  const total = values.reduce((sum, value) => sum + value, 0)
  return metric === 'temperature' ? total / values.length : total
}

function metricLabel(value: number | null, metric: Metric) {
  if (value === null) return '—'
  if (metric === 'sleep') return formatMinutes(Math.round(value))
  return metric === 'temperature' ? `${value.toFixed(1)} °C` : `${Math.round(value)} mL`
}

function comparisonLines(days: CareRecord[][]) {
  return (['sleep', 'feeding', 'temperature'] as const).flatMap(metric => {
    const completeValue = (records: CareRecord[]) => {
      const entries = records.filter(record => record.category === metrics[metric].label)
      if (!entries.length || entries.some(record => metric === 'sleep' ? sleepMinutes(record) === null : !Number.isFinite(numericValue(record)))) return null
      return dailyMetric(records, metric)
    }
    const current = completeValue(days.at(-1) ?? [])
    const previous = days.slice(0, -1).map(completeValue).filter((value): value is number => value !== null)
    if (current === null || previous.length < 2) return []
    const average = previous.reduce((sum, value) => sum + value, 0) / previous.length
    const difference = current - average
    const rounded = metric === 'temperature' ? Math.round(Math.abs(difference) * 10) / 10 : Math.round(Math.abs(difference))
    const direction = metric === 'temperature' ? (difference > 0 ? '높아요' : '낮아요') : (difference > 0 ? '많아요' : '적어요')
    const comparison = rounded === 0 ? '평균과 비슷해요' : `평균보다 ${metricLabel(rounded, metric)} ${direction}`
    return [`${metrics[metric].summary}은 이전 6일 중 기록이 있는 ${previous.length}일의 ${comparison}.`]
  })
}

function ReportChart({ metric, days }: { metric: Metric; days: { date: Date; records?: CareRecord[] }[] }) {
  const values = days.map(day => dailyMetric(day.records ?? [], metric))
  const numberValues = values.filter((v): v is number => v !== null)
  const scale = metric === 'sleep' ? 60 : 1
  const max = metric === 'temperature' ? Math.max(38, Math.ceil(Math.max(...numberValues))) : Math.max(metric === 'sleep' ? 16 : 800, Math.ceil(Math.max(...numberValues) / scale / 4) * 4)
  const min = metric === 'temperature' ? Math.min(36, Math.floor(Math.min(...numberValues))) : 0
  const y = (value: number) => 197 - (value / scale - min) * 162 / (max - min)
  return <section className="daily-chart">
    <header><h2>{metrics[metric].chart}</h2><small>{displayDate(days[0].date)} ~ {displayDate(days.at(-1)!.date)}</small></header>
    <svg viewBox="0 0 340 229" role="img" aria-label={`${metrics[metric].chart}. ${days.map((d, i) => `${displayDate(d.date)} ${metricLabel(values[i], metric)}`).join(', ')}`}>
      <text x="8" y="18" className="chart-text">{metrics[metric].unit}</text>
      {[0, 1, 2, 3, 4].map(i => {
        const tick = min + (max - min) * i / 4
        const at = y(tick * scale)
        return <g key={i}><path d={`M34 ${at}H326`} stroke="#d7e3f7" /><text x="29" y={at + 4} textAnchor="end" className="chart-text">{Number(tick.toFixed(1))}</text></g>
      })}
      {days.map(({date}, i) => {
        const x = 56 + 41 * i, value = values[i], last = i === days.length - 1
        const color = last ? '#405eae' : '#a4b8e1'
        return <g key={recordDateKey(date)}>
          {value !== null && (metric === 'temperature'
            ? <circle cx={x} cy={y(value)} r="4.7" fill={color} />
            : <rect x={x - 9} y={y(value)} width="18" height={Math.max(2, 197 - y(value))} rx="4" fill={color} />)}
          {last && value !== null && <text x={x} y={Math.max(15, y(value) - 9)} textAnchor="middle" className="chart-latest">{metricLabel(value, metric)}</text>}
          <text x={x} y="221" textAnchor="middle" className={last ? "chart-latest" : "chart-text"}>{date.getDate()}</text>
        </g>
      })}
    </svg>
  </section>
}

function DailyReportView({ babyId, babyName }: { babyId?: number; babyName: string }) {
  const [date, setDate] = useState(() => new Date())
  const [picker, setPicker] = useState(false)
  const [tab, setTab] = useState<ReportTab>('all')
  const [data, setData] = useState<{ key: string; records: Record<string, CareRecord[]>; status: string }>({ key: '', records: {}, status: '' })
  const selected = recordDateKey(date)
  const key = `${babyId ?? 'none'}:${selected}`
  const days = Array.from({length: 7}, (_, i) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - 6 + i))
  useEffect(() => {
    if (babyId === undefined) return
    const controller = new AbortController()
    const selectedDate = parseRecordDate(selected)!
    const keys = Array.from({length: 7}, (_, i) => recordDateKey(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() - 6 + i)))
    void Promise.allSettled(keys.map(day => listCareRecords(babyId, day, controller.signal))).then(results => {
      if (controller.signal.aborted) return
      const records: Record<string, CareRecord[]> = {}
      results.forEach((result, i) => {
        if (result.status === 'fulfilled') records[keys[i]] = result.value
      })
      setData({key, records, status: results.some(r => r.status === 'rejected') ? '일부 기록을 불러오지 못했어요.' : ''})
    })
    return () => controller.abort()
  }, [babyId, key, selected])
  const records = data.key === key ? (data.records[selected] ?? []) : []
  const current = data.key === key
  const label = displayDate(date)
  return <main className="daily-report" aria-label={`${babyName} 육아 리포트`}>
    <header className="daily-report-header"><h1>육아 리포트</h1><button type="button" onClick={() => setPicker(true)} aria-expanded={picker} aria-haspopup="dialog" aria-label={`${label} 리포트 날짜 선택`}><span>{label}</span><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="m4.5 6.25 3.5 3.5 3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></button></header>
    <div className="mobile-tabs" aria-label="리포트 항목">{reportTabs.map(item =>
      <button type="button" key={item.key} aria-pressed={tab === item.key} onClick={() => setTab(item.key)}>{item.label}</button>)}</div>
    {babyId === undefined ? <p className="app-empty">아기를 선택하면 리포트를 확인할 수 있어요.</p>
      : !current ? <LoadingSkeleton label="육아 리포트 로딩 중" /> : <>
        {data.status && <p className="app-empty" role="status">{data.status}</p>}
        {tab === 'all' ? <>
          <ReportSummary key={key} babyId={babyId} date={selected} comparisons={data.status ? null : comparisonLines(days.map(day => data.records[recordDateKey(day)] ?? []))} />
          <section className="daily-report-records"><h2>이날의 돌봄 기록</h2>
            {records.length ? <ul>{[...records].sort((a,b) => Date.parse(b.createdAt)-Date.parse(a.createdAt)).slice(0,3).map(record => <li key={record.id}><div><small>{record.category}</small><p>{record.value || record.note || record.title}</p></div><span>{record.time}</span></li>)}</ul>
              : <p className="app-empty">이 날짜에 남긴 기록이 없어요.</p>}
            <Link to={`/care-record?date=${selected}`}>{label} 기록 모두 보기</Link>
          </section>
        </> : <>
          <section className="daily-report-card">
            <h2>{metrics[tab].label} 요약</h2>
            <div className="daily-stat-grid">
              <div><small>최근 7일간 {tab === 'temperature' ? '평균 체온' : '하루 평균'}</small>
                <strong>{(() => {
                  const known = days.map(day => dailyMetric(data.records[recordDateKey(day)] ?? [], tab)).filter((v): v is number => v !== null)
                  return metricLabel(known.length ? known.reduce((a,b) => a + b, 0) / known.length : null, tab)
                })()}</strong></div>
              <div><small>{label} {tab === 'temperature' ? '평균 체온' : '총 ' + metrics[tab].summary}</small><strong>{metricLabel(dailyMetric(records, tab), tab)}</strong></div>
            </div>
          </section>
          <ReportChart metric={tab} days={days.map(day => ({ date: day, records: data.records[recordDateKey(day)] }))} />
        </>}
      </>}
    {picker && <DateTimeSheet title="리포트 날짜 선택" value={date} onClose={() => setPicker(false)} onSelect={value => { setDate(value); setPicker(false) }} />}
  </main>
}

function ReportSummary({ babyId, date, comparisons }: { babyId: number; date: string; comparisons: string[] | null }) {
  const [report, setReport] = useState<DailyReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [editor, setEditor] = useState(false)
  const [draft, setDraft] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const requestInFlight = useRef<Promise<DailyReport> | null>(null)

  useEffect(() => {
    let active = true
    if (!requestInFlight.current) {
      requestInFlight.current = getDailyReport(babyId, date).catch(async (failure: unknown) => {
        if (!(failure instanceof ApiError && failure.status === 404 && failure.code === 'DAILY_REPORT_NOT_FOUND')) throw failure
        try {
          return await generateDailyReport(babyId, date)
        } catch (generationFailure) {
          if (generationFailure instanceof ApiError && generationFailure.status === 409 && generationFailure.code === 'DAILY_REPORT_ALREADY_EXISTS') return getDailyReport(babyId, date)
          throw generationFailure
        }
      })
    }
    const request = requestInFlight.current
    void request.then(value => {
      if (active) { setReport(value); setError(''); setLoading(false) }
    }).catch((failure: unknown) => {
      if (!active) return
      setError(failure instanceof Error ? failure.message : '리포트를 불러오지 못했어요.')
      setLoading(false)
    }).finally(() => {
      if (requestInFlight.current === request) requestInFlight.current = null
    })
    return () => { active = false }
  }, [babyId, date, revision])

  async function run(action: () => Promise<DailyReport | null>) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError('')
    try {
      setReport(await action())
      setEditor(false)
      setConfirmDelete(false)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '리포트를 저장하지 못했어요.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return <section className="daily-report-card" aria-label="바비의 리포트">
    <h2>바비의 리포트</h2>
    {loading ? <LoadingSkeleton label="리포트 생성 중" /> : <>
    {report ? <>
      {report.status === 'PENDING' ? <p>리포트를 생성하고 있어요. 잠시 후 다시 확인해주세요.</p> : <p className="whitespace-pre-wrap wrap-anywhere">{report.summary}</p>}
      {report.status !== 'PENDING' && <div className="mt-4 border-t border-[#d7e3f7] pt-3 text-sm leading-6">
        <h3 className="font-semibold">최근 기록과 비교</h3>
        {comparisons === null ? <p>일부 기록을 불러오지 못해 비교할 수 없어요.</p>
          : comparisons.length ? comparisons.map(line => <p key={line}>{line}</p>)
            : <p>비교할 수 있는 기록이 충분하지 않아요.</p>}
      </div>}
      {report.status !== 'PENDING' && <div className="mt-3 flex gap-3">
        <button type="button" disabled={pending} onClick={() => { setDraft(report.summary); setEditor(true); setError('') }} className="text-sm font-semibold text-[#405eae]">수정</button>
        <button type="button" disabled={pending} onClick={() => { setConfirmDelete(true); setError('') }} className="text-sm font-semibold text-red-700">삭제</button>
      </div>}
      {report.status === 'PENDING' && <button type="button" onClick={() => { setLoading(true); setRevision(value => value + 1) }} className="mt-3 text-sm font-semibold text-[#405eae]">다시 확인</button>}
    </> : !error && <>
      <p>이 날짜에 작성된 리포트가 없어요.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" disabled={pending} onClick={() => { setDraft(''); setEditor(true); setError('') }} className="text-sm font-semibold text-[#405eae]">직접 작성</button>
      </div>
    </>}
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    {!report && error && !editor && <button type="button" disabled={pending} onClick={() => { setLoading(true); setRevision(value => value + 1) }} className="mt-3 text-sm font-semibold text-[#405eae]">다시 확인</button>}
    {editor && <Modal title={report ? '리포트 수정' : '리포트 직접 작성'} subtitle={date} closeDisabled={pending} onClose={() => { setEditor(false); setError('') }} variant="sheet">
      <label htmlFor="report-summary" className="text-sm font-semibold">리포트 내용</label>
      <textarea id="report-summary" value={draft} onChange={event => setDraft(event.target.value)} disabled={pending} rows={6} className="mt-2 w-full resize-none rounded-xl border border-[#d6d6d6] p-3 text-sm" />
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      <button type="button" disabled={pending || !draft.trim()} onClick={() => void run(() => report ? updateDailyReport(babyId, date, draft.trim()) : createDailyReport(babyId, { reportDate: date, summary: draft.trim() }))} className="babi-primary mt-4 w-full disabled:opacity-50">{pending ? '저장 중…' : '저장'}</button>
    </Modal>}
    {confirmDelete && <Modal title="리포트 삭제" closeDisabled={pending} onClose={() => { setConfirmDelete(false); setError('') }}>
      <p className="text-sm">이 날짜의 리포트를 삭제할까요?</p>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-4 flex gap-2">
        <button type="button" disabled={pending} onClick={() => setConfirmDelete(false)} className="min-h-11 flex-1 rounded-xl border border-[#aa83ff] text-sm font-semibold text-[#7952bf]">취소</button>
        <button type="button" disabled={pending} onClick={() => void run(async () => { await deleteDailyReport(babyId, date); return null })} className="min-h-11 flex-1 rounded-xl bg-[#dc2626] text-sm font-semibold text-white disabled:opacity-50">{pending ? '삭제 중…' : '삭제'}</button>
      </div>
    </Modal>}
    </>}
  </section>
}

type AiReportPageProps = {
  items?: AiReportItem[]
  babyName?: string
  date?: string
  comment?: string
  period?: string
  onBack?: () => void
  babyId?: number
}

export default function AiReportPage(props: AiReportPageProps) {
  return props.onBack ? <ArchivedReportPage {...props} /> : <DailyReportView babyId={props.babyId} babyName={props.babyName ?? '아기'} />
}

function ArchivedReportPage({ items = [], babyName = '아기', date = aiReportDate, comment = '', period, onBack, babyId }: AiReportPageProps = {}) {
  const [careRecords, setCareRecords] = useState<CareRecord[]>([])
  const [recordsStatus, setRecordsStatus] = useState('')
  const [summary, setSummary] = useState('')
  const [missing, setMissing] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (onBack || babyId === undefined) return
    const controller = new AbortController()
    listCareRecords(babyId, date, controller.signal).then((records) => {
      if (!controller.signal.aborted) { setCareRecords(records); setRecordsStatus('기록이 없어요.') }
    }).catch(() => {
      if (!controller.signal.aborted) setRecordsStatus('기록을 불러오지 못했어요.')
    })
    return () => controller.abort()
  }, [babyId, date, onBack])
  useEffect(() => {
    if (onBack || babyId === undefined) return
    let cancelled = false
    getDailyReport(babyId, date).then((report) => {
      if (!cancelled) { setSummary(report.summary); setMissing(!report.summary?.trim()) }
    }).catch((failure: unknown) => {
      if (cancelled) return
      if (failure instanceof ApiError && failure.status === 404) setMissing(true)
      else setError(failure instanceof Error ? failure.message : '리포트를 불러오지 못했어요.')
    })
    return () => { cancelled = true }
  }, [babyId, date, onBack])
  const [selectedType, setSelectedType] = useState<AiReportType | null>(null)
  const displayedItems = onBack ? items : reportItems(careRecords, babyId === undefined ? '로그인 후 확인해주세요.' : recordsStatus)
  const selectedReport = displayedItems.find((report) => report.type === selectedType)

  return (
    <main aria-label={`${babyName} ${period ?? date} AI 육아 리포트`} className="flex h-full min-h-0 flex-col overflow-hidden bg-[#f7f8f9] text-[#101010]">
      <div data-input-scroll-container className="min-h-0 flex-1 overflow-y-auto overscroll-none px-[30px] pt-[var(--page-title-offset)] pb-8 max-[360px]:px-5">
        <div className="relative">
          {onBack && <button type="button" aria-label="리포트 목록으로 돌아가기" onClick={onBack} className="absolute -left-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-xl hover:bg-[#edf2f6] focus-visible:outline-2 focus-visible:outline-[#7895bb]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
          </button>}
          <h1 className="page-title">BABI의 육아 리포트</h1>
        </div>
        {period && <p className="mt-2 text-center text-xs leading-5 text-[#78848f]">{period}</p>}
        <div className="mt-[var(--page-title-gap)] grid grid-cols-2 gap-x-[14px] gap-y-5">
          {!onBack && babyId !== undefined && !recordsStatus && <LoadingSkeleton label="리포트 기록 로딩 중" />}
          {(onBack || babyId === undefined || recordsStatus) && displayedItems.map((report) => <AiReportCard key={report.type} report={report} onClick={() => setSelectedType(report.type)} />)}
        </div>
        {!onBack && babyId !== undefined && !summary && !missing && !error && <LoadingSkeleton variant="inline" label="리포트 요약 로딩 중" />}
        {(onBack ? comment : summary) && <section aria-label="리포트 요약" className="mt-4 rounded-[17px] border border-[#d6d6d6] bg-white p-4 text-sm leading-6 whitespace-pre-line"><h2 className="mb-2 font-medium">리포트 요약</h2>{onBack ? comment : summary}</section>}
        {!onBack && !summary && (missing || error || babyId === undefined) && <p role={error ? 'alert' : 'status'} className="mt-3 text-center text-xs text-[#78848f]">{babyId === undefined ? '로그인한 뒤 아기를 선택해주세요.' : missing ? '이 날짜의 리포트가 없어요.' : error}</p>}
      </div>
      {selectedReport && <AiReportDetailModal report={selectedReport} subtitle={`${babyName} · ${period ?? date.replaceAll('-', '. ')}`} timelineLabel={period ?? date.replaceAll('-', '. ')} onClose={() => setSelectedType(null)} />}
    </main>
  )
}

function AiReportCard({ report, onClick }: { report: AiReportItem; onClick: () => void }) {
  let value = report.value
  if ((report.type === 'feeding' || report.type === 'crying') && report.records.length) value = `${report.records.length}회`

  return (
    <article aria-label={`${report.name} 요약`} className="min-w-0">
      <button type="button" aria-label={`${report.name} 상세 정보`} aria-haspopup="dialog" onClick={onClick}
        className={`flex h-full min-h-[148px] w-full cursor-pointer flex-col rounded-[17px] border px-[10px] pt-4 pb-[15px] text-left transition duration-200 ease-out hover:shadow-[0_10px_22px_rgba(63,82,103,0.16)] motion-safe:hover:-translate-y-1 motion-safe:hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7895bb] focus-visible:ring-offset-2 active:translate-y-0 active:scale-[0.99] motion-reduce:transition-none [@media(max-height:760px)]:min-h-[132px] [@media(max-height:760px)]:py-3 ${cardColors[report.type]}`}>
        <AiReportIcon type={report.type} />
        <span className="mt-[7px] text-[13px] leading-[18px] font-medium text-[#8e979b]">{report.name}</span>
        <span className="mt-[7px] text-base leading-[22px] font-bold">{value}</span>
        <span className="mt-[7px] text-xs leading-[17px] text-[#90989d]">{report.description}</span>
      </button>
    </article>
  )
}

// 상세 모달과 최근 기록
const reportStyles = {
  sleep: { label: '총 수면 시간', background: 'bg-[#f2edff]', text: 'text-[#8060cc]', marker: 'border-[#b796e5] bg-[#f5f0fd] text-[#8060aa]' },
  feeding: { label: '총 수유량', background: 'bg-[#eaf5ff]', text: 'text-[#318ddc]', marker: 'border-[#7caaba] bg-[#eef8fb] text-[#38667a]' },
  temperature: { label: '평균 체온', background: 'bg-[#eaf7ef]', text: 'text-[#3e9e63]', marker: 'border-[#89b895] bg-[#eff8f1] text-[#467954]' },
  crying: { label: '총 울음 시간', background: 'bg-[#fff0e9]', text: 'text-[#ce7a53]', marker: 'border-[#e2b49e] bg-[#fff3ed] text-[#aa6749]' },
}

function AiReportDetailModal({ report, subtitle, timelineLabel, onClose }: { report: AiReportItem; subtitle: string; timelineLabel: string; onClose: () => void }) {
  const style = reportStyles[report.type]
  const recentRecords = report.records.slice(-3)

  return (
    <Modal title={`${report.name} 상세 정보`} subtitle={subtitle} onClose={onClose}
      icon={<span className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${style.background} ${style.text}`}><AiReportIcon type={report.type} size={27} /></span>}>
      <section aria-label="핵심 수치" className={`rounded-[17px] border-0 p-4 ${cardColors[report.type]}`}>
        <dl className="grid grid-cols-[minmax(0,1fr)_84px] gap-3">
          <div>
            <dt className="text-xs font-medium text-[#777777]">{style.label}</dt>
            <dd className="mt-1.5 text-2xl leading-8 font-semibold text-[#101010]">{report.value}</dd>
            <dd className="mt-2 text-xs leading-5 text-[#777777]">{report.detail}</dd>
          </div>
          <div className="flex flex-col justify-center border-l border-[#d6d6d6] text-center">
            <dt className="text-xs font-medium text-[#777777]">기록 횟수</dt>
            <dd className="mt-1.5 text-xl leading-7 font-medium text-[#101010]">{report.records.length}회</dd>
          </div>
        </dl>
      </section>
      <section aria-label="BABI 피드백" className="mt-4 rounded-[22px] border border-[#d7e8f6] bg-[#f4f9ff] p-4">
        <div className="flex items-center gap-2">
          <h3 className="shrink-0 text-sm font-bold text-[#277fbf]">BABI 피드백</h3>
          <img src="/ai-report-mascot.svg" alt="" width="32" height="38" className="ml-auto h-[38px] w-8 shrink-0 object-contain" />
        </div>
        <p className="mt-2 text-sm leading-[23px] whitespace-pre-line wrap-anywhere text-[#334e60]">{report.feedback}</p>
      </section>
      <section aria-label={`${report.name} 기록 타임라인`} className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-bold text-[#172027]">기록 타임라인</h3>
          <span className="rounded-full bg-[#edf2f5] px-2.5 py-1 text-[11px] font-medium text-[#536975]">최근 {recentRecords.length}회</span>
        </div>
        <p className="mt-3 mb-3 pl-[38px] text-[11px] font-medium text-[#64727a]">{timelineLabel}</p>
        <div className="relative">
          {recentRecords.length > 1 && <span aria-hidden="true" className="pointer-events-none absolute top-[14px] bottom-[14px] left-[13px] w-0.5 bg-[#dbe2e6]" />}
          <ol className="space-y-3.5">
            {recentRecords.map((record, index) => (
              <li key={`${record.time}-${index}`} className="relative flex items-start gap-2.5">
                <span aria-hidden="true" className={`relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border ${style.marker}`}><AiReportIcon type={report.type} size={18} /></span>
                <div className="min-w-0 flex-1 rounded-xl border border-[#9aa9b2] bg-white px-2.5 py-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <span className="text-[11px] leading-4 font-medium text-[#172027]">{report.name}</span>
                    <span className="text-[11px] leading-4 font-medium text-[#43545e]">{record.time}</span>
                  </div>
                  <p className="text-sm leading-5 font-semibold wrap-anywhere text-[#172027]">{record.value}</p>
                  {record.memo && <p className="mt-1 text-xs leading-5 whitespace-pre-line wrap-anywhere text-[#65727a]">{record.memo}</p>}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </Modal>
  )
}

// 카드와 모달에서 함께 쓰는 아이콘
function AiReportIcon({ type, size = 34 }: { type: AiReportType; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {type === 'sleep' && <path d="M18 3A15 15 0 1 0 33 19 12 12 0 0 1 18 3Z" />}
      {type === 'feeding' && <g transform="rotate(43 18 18)">
        <path d="M15 8V5a3 3 0 0 1 6 0v3M13 8h10v5H13zM13 13h10l2 3v14a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3V16z" /><path d="M11 21h5M11 27h5" />
      </g>}
      {type === 'temperature' && <>
        <path d="M13 7a5 5 0 0 1 10 0v12a10 10 0 1 1-10 0Z" /><path d="M18 10v13" /><circle cx="18" cy="27" r="5" fill="currentColor" fillOpacity=".12" />
      </>}
      {type === 'crying' && <><circle cx="18" cy="18" r="15" /><path d="M9 16v4M14 11v14M19 14v8M24 10v16M29 15v6" /></>}
    </svg>
  )
}
