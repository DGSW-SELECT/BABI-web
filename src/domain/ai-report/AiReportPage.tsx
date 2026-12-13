import { useEffect, useState } from 'react'
import { ApiError } from '../../global/api/sessionClient'
import { getDailyReport } from './aiReportApi'
import { listCareRecords, recordDateKey } from '../care-record/care-record-api'
import type { CareRecord } from '../care-record/care-record-data'
import Modal from '../../shared/components/Modal'
import { aiReportBaby, aiReportComment, aiReportData, aiReportDate } from './aiReportData'
import type { AiReportItem, AiReportType } from './aiReportData'

const encouragements = [
  '보호자님, 오늘도 힘내세요!\n바비가 응원할게요 💙',
  '오늘도 사랑으로 함께해 주셔서 고마워요 💙',
  '보호자님, 지금도 충분히 잘하고 계세요!',
  '잠시 쉬어 가도 괜찮아요. 바비가 응원해요!',
  '아이와 함께한 오늘도 정말 수고 많으셨어요!'
]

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

function reportItems(records: CareRecord[], status: string): AiReportItem[] {
  return aiReportData.map((item) => {
    const entries = records.filter((record) => record.category === item.name)
    const values = entries.map((record) => Number.parseFloat(record.value)).filter(Number.isFinite)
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

type AiReportPageProps = {
  items?: AiReportItem[]
  babyName?: string
  date?: string
  comment?: string
  period?: string
  onBack?: () => void
  babyId?: number
}

export default function AiReportPage({ items = aiReportData, babyName = aiReportBaby.name, date = aiReportDate, comment = aiReportComment, period, onBack, babyId }: AiReportPageProps = {}) {
  const [encouragement] = useState(() => encouragements[Math.floor(Math.random() * encouragements.length)])
  const [careRecords, setCareRecords] = useState<CareRecord[]>([])
  const [recordsStatus, setRecordsStatus] = useState('기록을 불러오는 중이에요.')
  const [summary, setSummary] = useState('')
  const [missing, setMissing] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (onBack || babyId === undefined) return
    const controller = new AbortController()
    listCareRecords(babyId, date, controller.signal).then((records) => {
      if (!controller.signal.aborted) { setCareRecords(records.filter((record) => recordDateKey(new Date(record.createdAt)) === date)); setRecordsStatus('기록이 없어요.') }
    }).catch(() => {
      if (!controller.signal.aborted) setRecordsStatus('기록을 불러오지 못했어요.')
    })
    return () => controller.abort()
  }, [babyId, date, onBack])
  useEffect(() => {
    if (onBack || babyId === undefined) return
    let cancelled = false
    getDailyReport(babyId, date).then((report) => {
      if (!cancelled) setSummary(report.summary)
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
          {displayedItems.map((report) => <AiReportCard key={report.type} report={report} onClick={() => setSelectedType(report.type)} />)}
        </div>
        <section aria-label="BABI의 한마디" className="mt-7 grid min-h-[145px] grid-cols-[minmax(0,1fr)_96px] items-center gap-4 rounded-[17px] border border-[#d6d6d6] bg-white px-4 py-4 max-[360px]:grid-cols-[minmax(0,1fr)_76px] max-[360px]:gap-3 max-[360px]:px-3">
          <div className="min-w-0">
            <h2 className="text-center text-base leading-6 font-medium text-[#399fff] max-[360px]:text-sm">BABI의 한마디</h2>
            <p className="relative mt-2 rounded-[32px] bg-[#f7f8f9] px-3 py-2 text-center text-xs leading-6 whitespace-pre-line break-keep after:absolute after:top-1/2 after:-right-2 after:-translate-y-1/2 after:border-y-[7px] after:border-l-[12px] after:border-y-transparent after:border-l-[#f7f8f9] max-[360px]:px-2 max-[360px]:text-[11px] max-[360px]:leading-5">{encouragement}</p>
          </div>
          <img src="/ai-report-mascot.svg" alt="BABI 코끼리 캐릭터" width="96" height="115" className="h-[115px] w-full object-contain max-[360px]:h-24" />
        </section>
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
