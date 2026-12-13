import { useState } from 'react'
import { Link } from 'react-router'
import AiReportPage from './AiReportPage'
import { aiReportDate } from './aiReportData'

export default function AiReportHistoryPage({ babyId, babyName }: { babyId?: number; babyName?: string }) {
  const [date, setDate] = useState(aiReportDate)

  return <main className="flex h-full min-h-0 flex-col bg-[#f7f8f9]">
    <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
      <Link to="/ai-report" className="underline">오늘 리포트</Link>
      <label className="flex items-center gap-2">조회 날짜
        <input type="date" max={aiReportDate} value={date} onChange={event => setDate(event.target.value)} />
      </label>
    </header>
    {date && babyId
      ? <AiReportPage key={`${babyId}:${date}`} date={date} period={date} babyId={babyId} babyName={babyName} />
      : <p className="p-5">{babyId ? '조회할 날짜를 선택해주세요.' : '아기를 선택해주세요.'}</p>}
  </main>
}
