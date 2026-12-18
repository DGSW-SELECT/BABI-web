import LoadingSkeleton from "../../shared/components/LoadingSkeleton";
import Modal from "../../shared/components/Modal";
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { handoffRecords } from './handoffData'
import { ACCESS_DENIED_MESSAGE, ACTION_DENIED_MESSAGE, ApiError } from '../../global/api/sessionClient'
import PermissionDenied from '../../shared/components/PermissionDenied'
import { askHandoverQuestion, createBriefing, createMemo, getDailyReport, getLatestBriefing, getLatestMemo } from './api'
import { listCareRecords } from '../care-record/care-record-api'
import type { CareRecord } from '../care-record/care-record-data'
import { reportItems } from '../ai-report/reportSummary'
import type { HandoffMessage } from './handoffData'
import type { HandoverBriefing } from './api'

type HandoffPageProps = {
  mode: 'check' | 'send'
  babyId?: number
  onClose: () => void
  onDelivered: () => void
}

export default function HandoffPage({ mode, babyId, onClose, onDelivered }: HandoffPageProps) {
  const isSending = mode === 'send'
  const titleRef = useRef<HTMLHeadingElement>(null)
  const chatRef = useRef<HTMLDivElement>(null)
  const [selectedRecord, setSelectedRecord] = useState<{ name: string; summary: string; records?: CareRecord[] } | null>(null)
  const [input, setInput] = useState('')
  const [note, setNote] = useState('')
  const [briefing, setBriefing] = useState<HandoverBriefing | null>(null)
  const [memo, setMemo] = useState('')
  const [todayRecords, setTodayRecords] = useState<CareRecord[] | null>(null)
  const [reportSummary, setReportSummary] = useState('')
  const [reportError, setReportError] = useState('')
  const [reportLoadedBabyId, setReportLoadedBabyId] = useState<number>()
  const reportLoading = isSending && babyId !== undefined && reportLoadedBabyId !== babyId
  const visibleMemo = memo.trim() === '[테스트] 인수인계 메모 전달 확인입니다.' ? '' : memo
  const [error, setError] = useState('')
  const [pendingQuestion, setPendingQuestion] = useState('')
  const [questionError, setQuestionError] = useState('')
  const questionRequest = useRef<AbortController | null>(null)
  const saving = useRef(false)
  const briefingCreated = useRef(false)
  const [messages, setMessages] = useState<HandoffMessage[]>([])
  const [loadedBabyId, setLoadedBabyId] = useState<number>();
  const loading = !isSending && babyId !== undefined && loadedBabyId !== babyId;
  const summaryLines = briefing?.summary.split(/\r?\n/).filter(Boolean) ?? []
  const cardSummaryLines = summaryLines.map((line) => line.replace(/^\s*(?:[-+*•]\s+)?/, ''))

  const hasStructuredSummary = handoffRecords.some(({ name }) =>
    cardSummaryLines.some((line) => line.startsWith(name + ':') || line.startsWith(name + '：')),
  )

  useEffect(() => { titleRef.current?.focus() }, [])
  useEffect(() => {
    return () => questionRequest.current?.abort()
  }, [])
  useEffect(() => {
    if (!messages.length && !pendingQuestion && !questionError) return
    const chat = chatRef.current
    if (chat) chat.scrollTo({ top: chat.scrollHeight, behavior: 'smooth' })
  }, [messages.length, pendingQuestion, questionError, loading])

  useEffect(() => {
    if (isSending || babyId === undefined) return
    const controller = new AbortController()
    let inFlight = false
    async function refresh() {
      if (inFlight || controller.signal.aborted) return
      inFlight = true
      const [briefingResult, memoResult] = await Promise.allSettled([
        getLatestBriefing(babyId!, controller.signal),
        getLatestMemo(babyId!, controller.signal),
      ])
      inFlight = false
      if (controller.signal.aborted) return

      if (briefingResult.status === 'fulfilled') setBriefing(briefingResult.value ?? null)
      else if (briefingResult.reason instanceof ApiError && briefingResult.reason.status === 404) setBriefing(null)
      if (memoResult.status === 'fulfilled') setMemo(memoResult.value?.content ?? '')
      else if (memoResult.reason instanceof ApiError && memoResult.reason.status === 404) setMemo('')

      const failure = [briefingResult, memoResult].find(
        (result) => result.status === 'rejected' && !(result.reason instanceof ApiError && result.reason.status === 404),
      )
      if (failure?.status === 'rejected') {
        setError(failure.reason instanceof Error ? failure.reason.message : '인수인계 정보를 불러오지 못했어요.')
      } else if (!isSending) setError('')
      setLoadedBabyId(babyId)
    }
    function refreshIfVisible() {
      if (document.visibilityState === 'visible') void refresh()
    }
    void refresh()
    const timer = isSending ? undefined : window.setInterval(refreshIfVisible, 10_000)
    if (!isSending) document.addEventListener('visibilitychange', refreshIfVisible)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshIfVisible)
    }
  }, [babyId, isSending])

  useEffect(() => {
    if (!isSending || babyId === undefined) return
    const controller = new AbortController()
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
    void Promise.allSettled([
      listCareRecords(babyId, today, controller.signal),
      getDailyReport(babyId, today, controller.signal),
    ]).then(([recordsResult, reportResult]) => {
      if (controller.signal.aborted) return
      if (recordsResult.status === 'fulfilled') setTodayRecords(recordsResult.value)
      else setReportError(recordsResult.reason instanceof Error ? recordsResult.reason.message : '오늘의 돌봄 기록을 불러오지 못했어요.')
      if (reportResult.status === 'fulfilled' && reportResult.value?.status === 'COMPLETED') setReportSummary(reportResult.value.summary || '')
      else if (reportResult.status === 'rejected' && !(reportResult.reason instanceof ApiError && reportResult.reason.status === 404)) {
        setReportError(previous => previous || '일일 리포트 요약을 불러오지 못했어요.')
      }
      setReportLoadedBabyId(babyId)
    })
    return () => controller.abort()
  }, [babyId, isSending])

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = input.trim()
    if (!text || questionRequest.current) return
    if (isSending) {
      setMessages((previous) => [...previous,
        { sender: 'me', texts: [text] },
        { sender: 'babi', texts: ['추가 메모에 반영했어요. 내용을 확인한 뒤 저장해주세요.'] },
      ])
      setNote((previous) => previous ? `${previous}\n${text}` : text)
      setInput('')
      return
    }

    if (babyId === undefined) {
      setQuestionError('로그인한 뒤 아기를 선택해주세요.')
      return
    }

    const controller = new AbortController()
    questionRequest.current = controller
    setQuestionError('')
    setPendingQuestion(text)
    setInput('')
    try {
      const result = await askHandoverQuestion(babyId, text, controller.signal)
      if (controller.signal.aborted) return
      const answer = typeof result?.answer === 'string' ? result.answer.trim() : ''
      if (!answer) throw new Error('바비의 답변을 받지 못했어요. 다시 시도해주세요.')
      setMessages((previous) => [...previous,
        { sender: 'me', texts: [text] },
        { sender: 'babi', texts: [answer] },
      ])
    } catch (failure) {
      if (controller.signal.aborted) return
      setInput((current) => current || text)
      setQuestionError(failure instanceof Error ? failure.message : '질문에 답하지 못했어요. 잠시 후 다시 시도해주세요.')
    } finally {
      questionRequest.current = null
      if (!controller.signal.aborted) setPendingQuestion('')
    }
  }

  async function saveBriefing() {
    if (saving.current) return
    if (babyId === undefined) {
      setError('로그인한 뒤 아기를 선택해주세요.')
      return
    }
    const content = [note.trim(), input.trim()].filter(Boolean).join('\n')
    if (content.length > 1000) {
      setError('전달 메모는 1,000자까지 저장할 수 있어요.')
      return
    }
    saving.current = true
    setError('')
    try {
      if (!briefingCreated.current) {
        const briefing = await createBriefing(babyId)
        if (typeof briefing?.summary !== 'string' || !briefing.summary.trim()) {
          throw new Error('서버에서 브리핑 내용을 받지 못했어요.')
        }
        briefingCreated.current = true
        setBriefing(briefing)
      }
      if (content) await createMemo(babyId, content)
      onDelivered()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '인수인계를 저장하지 못했어요.')
    } finally {
      saving.current = false
    }
  }

  const conversation = (
    <div role="log" aria-label="인수인계 대화" aria-relevant="additions" className={isSending ? 'space-y-5' : 'mt-5 space-y-5 empty:hidden'}>
      {isSending && <ChatMessage message={{ sender: 'babi', texts: ['오늘도 아이를 돌보느라 고생 많으셨어요.', '다음 보호자에게 알려줄 일이나 특이사항을 적어 주세요.'] }} />}
      {messages.map((message, index) => <ChatMessage key={index} message={message} />)}
      {pendingQuestion && <>
        <ChatMessage message={{ sender: 'me', texts: [pendingQuestion] }} />
        <p role="status" className="text-sm text-[#526685]">바비가 답변을 준비하고 있어요…</p>
      </>}
      {questionError && questionError !== ACTION_DENIED_MESSAGE && <p role="alert" className="text-sm text-[#526685]">{questionError}</p>}
    </div>
  )

  if (error === ACCESS_DENIED_MESSAGE) return <main className="mobile-handoff-page h-full"><PermissionDenied onClose={onClose} /></main>

  return (
    <main className="mobile-handoff-page flex h-full min-h-0 flex-col overflow-hidden bg-[#f7f8f9] text-[#121212]" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <header className="relative flex min-h-14 shrink-0 items-center justify-center px-5">
        <button type="button" onClick={onClose} aria-label="뒤로 가기"
          className="absolute left-5 flex size-9 cursor-pointer items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-[#8d8aff]">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="m14 5-7 7 7 7" /></svg>
        </button>
        <h1 ref={titleRef} tabIndex={-1} className="text-[22px] font-medium outline-none">{isSending ? "인계 작성" : "인수 내용 확인"}</h1>
      </header>
      <div ref={chatRef} data-input-scroll-container className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-4 pb-5 max-[360px]:px-4">
        <div className="mobile-handoff-brand"><span className="mobile-handoff-avatar"><img src="/redesign/handoff-babi-a-v2.png" alt="" /></span><span>BABI</span></div>
        {loading ? <LoadingSkeleton variant="list" label="인수인계 정보 로딩 중" /> : <>
        {isSending ? conversation : <div className="space-y-5">
          <ChatMessage message={{ sender: 'babi', texts: [briefing || visibleMemo ? '남겨주신 돌봄 내용을 정리했어요.' : '아직 전달받은 돌봄 내용이 없어요.'] }} />
          {!hasStructuredSummary && summaryLines.length > 0 && <ChatMessage message={{ sender: 'babi', texts: summaryLines.map((line) => line.replace(/^오늘\s*\((\d{4}-\d{2}-\d{2})\)/, briefing?.briefingDate || '$1')) }} />}
        </div>}
        {isSending && <section aria-label="오늘의 육아 리포트" className="handoff-summary mt-5 p-4">
          <h2 className="handoff-summary-title mb-3 border-b pb-3 text-[15px] font-bold">오늘의 육아 리포트</h2>
          {reportLoading ? <p role="status" className="text-sm text-[#526685]">오늘의 기록을 불러오고 있어요…</p> : <>
            {todayRecords && <div className="grid grid-cols-2 gap-2">
              {reportItems(todayRecords, '오늘 기록이 없어요.').map(item => <button type="button" key={item.type} aria-haspopup="dialog" aria-label={`${item.name} 상세 정보`} onClick={() => setSelectedRecord({ name: item.name, summary: [item.value === '—' && item.records.length ? `${item.records.length}회` : item.value, item.description].join(' · '), records: todayRecords.filter(record => record.category === item.name) })} className="min-w-0 cursor-pointer rounded-2xl bg-[#f3f6fc] px-3 py-3 text-left focus-visible:outline-2 focus-visible:outline-[#8d8aff]">
                <h3 className="text-sm font-semibold text-[#1e2d49]">{item.name}</h3>
                <p className="mt-2 text-sm font-semibold text-[#1e2d49]">{item.value === '—' && item.records.length ? `${item.records.length}회` : item.value}</p>
                <p className="mt-1 text-sm leading-6 text-[#526685]">{item.description}</p>
              </button>)}
            </div>}
            {reportSummary && <div className="mt-3 text-sm leading-6 text-[#526685]"><h3 className="font-semibold text-[#1e2d49]">오늘 생성된 리포트 요약</h3><p className="mt-1 whitespace-pre-wrap break-keep">{reportSummary}</p></div>}
            {reportError && <p role="alert" className="mt-3 text-sm text-[#526685]">{reportError}</p>}
            <p className="mt-3 text-xs leading-5 text-[#526685]">전달할 때 최신 돌봄 기록으로 인계 내용이 생성돼요.</p>
          </>}
        </section>}
        {(isSending || hasStructuredSummary) && <section aria-label={isSending ? '다음 보호자에게 남길 내용' : '전달받은 돌봄 요약'} className="handoff-summary mt-5 p-4">
          <h2 className="handoff-summary-title mb-3 border-b pb-3 text-[15px] font-bold">
            {isSending ? '전달할 내용' : briefing?.briefingDate === new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }) ? '오늘 육아 내용' : briefing?.briefingDate ? briefing.briefingDate + ' 육아 내용' : '육아 내용'}
          </h2>
          {isSending ? <div className="text-sm leading-6 whitespace-pre-wrap break-keep wrap-anywhere">
            <p>{note || '다음 보호자에게 전할 특이사항을 입력해주세요.'}</p>
          </div> : <>
            <div className="grid grid-cols-2 gap-2">
              {handoffRecords.map((record) => {
                const summary = cardSummaryLines.find((line) => line.startsWith(record.name + ':') || line.startsWith(record.name + '：'))?.slice(record.name.length + 1).trim().replaceAll(', ', '\n') || '요약에 항목 없음'
                return <button type="button" key={record.type} aria-haspopup="dialog" aria-label={`${record.name} 상세 정보`} onClick={() => setSelectedRecord({ name: record.name, summary })} className="min-w-0 cursor-pointer rounded-2xl bg-[#f3f6fc] px-3 py-3 text-left focus-visible:outline-2 focus-visible:outline-[#8d8aff]">
                  <span className="text-sm font-semibold text-[#1e2d49]">{record.name}</span>
                  <span className="mt-2 block break-keep wrap-anywhere whitespace-pre-line text-sm leading-6 text-[#526685]">{summary}</span>
                </button>
              })}
            </div>
          </>}
        </section>}
        {!isSending && visibleMemo && <section aria-label="이번 돌봄에서 챙길 것" className="mt-3 px-4 py-3 text-sm leading-6 whitespace-pre-wrap break-keep">
          <h2 className="mb-1 font-semibold">이번 돌봄에서 챙길 것</h2>
          {visibleMemo}
        </section>}
        {!isSending && (briefing || visibleMemo) && <div className="mt-3"><ChatMessage message={{ sender: 'babi', texts: ['추가로 궁금한 내용이 있으신가요?'] }} /></div>}
        {error && error !== ACTION_DENIED_MESSAGE && <p role="alert" className="mt-3 text-xs">{error}</p>}
        </>}
        {!isSending && conversation}
      </div>
      {selectedRecord && <Modal variant="sheet" title={`${selectedRecord.name} 상세 정보`} subtitle={isSending ? '오늘의 돌봄 기록' : briefing?.briefingDate ? `${briefing.briefingDate} 인수 내용` : '전달받은 돌봄 요약'} onClose={() => setSelectedRecord(null)}>
        <div className="rounded-2xl bg-[#f3f6fc] px-4 py-4">
          <p className="text-xs font-medium text-[#7183a1]">{isSending ? '오늘의 요약' : '전달받은 요약'}</p>
          <p className="mt-2 whitespace-pre-line break-keep wrap-anywhere text-[15px] leading-6 font-semibold text-[#1e2d49]">{selectedRecord.summary}</p>
        </div>
        {selectedRecord.records && <div className="mt-6" role="group" aria-label={`${selectedRecord.name} 기록 목록`}>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[15px] font-bold text-[#1e2d49]">기록 내역</h3>
            <span className="text-xs text-[#7183a1]">{selectedRecord.records.length}건</span>
          </div>
          {selectedRecord.records.length ? <ul className="mt-3 divide-y divide-[#e6edf7]">{selectedRecord.records.map(record => <li key={record.id} className="flex gap-3 py-4 first:pt-1">
            <img src={`/record-assets/${record.icon}-3d.png`} alt="" className="size-10 shrink-0 object-contain" />
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex items-baseline justify-between gap-3"><span className="font-semibold text-[#1e2d49]">{record.title || record.category}</span><span className="shrink-0 text-xs text-[#7183a1]">{record.time}</span></div>
              {record.value && <p className="mt-1 whitespace-pre-wrap break-words font-medium text-[#1e2d49]">{record.value}</p>}
              {record.note && <p className="mt-1 whitespace-pre-wrap break-words leading-5 text-[#7183a1]">{record.note}</p>}
            </div>
          </li>)}</ul> : <p className="py-7 text-center text-sm text-[#7183a1]">오늘 남긴 기록이 없어요.</p>}
        </div>}
        {!selectedRecord.records && <p className="mt-4 text-xs leading-5 text-[#7183a1]">전달받은 요약 내용을 보여드려요.</p>}
      </Modal>}
      <div className="mobile-handoff-toolbar shrink-0 border-t border-[#e5e7eb] px-6 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] max-[360px]:px-4">
        <form onSubmit={sendMessage} className="flex min-h-14 items-center gap-2 rounded-xl border border-[#b9b7ff] bg-[#eef0fb] py-1 pl-4 pr-1 focus-within:outline-2 focus-within:outline-[#8d8aff]">
          <textarea value={input} rows={1} maxLength={isSending ? undefined : 300} aria-label={isSending ? '추가할 내용' : '인수인계 질문'}
            placeholder={isSending ? '바꾸거나 추가할 내용을 입력해 주세요' : '바비에게 물어보세요!'} enterKeyHint="send"
            onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }
            }} className="min-w-0 flex-1 resize-none bg-transparent py-2 text-base leading-6 outline-none placeholder:text-sm placeholder:text-[#92979d]" />
          <button type="submit" disabled={!input.trim() || Boolean(pendingQuestion)} aria-label="메시지 보내기" onPointerDown={(event) => event.preventDefault()}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#121212] hover:bg-[#e0e3fa] focus-visible:outline-2 focus-visible:outline-[#8d8aff] disabled:cursor-default disabled:text-[#a5aab5]">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true"><path d="m3 10 18-7-7 18-3-8-8-3ZM11 13 21 3" /></svg>
          </button>
        </form>
        <button data-primary type="button" disabled={isSending && loading} onClick={isSending ? saveBriefing : onClose}
          className="mt-2 min-h-[54px] w-full cursor-pointer rounded-xl bg-[#121212] text-sm text-white hover:bg-[#292929] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8d8aff]">{isSending ? '이 내용으로 전달하기' : '확인했어요'}</button>
      </div>
    </main>
  )
}

function ChatMessage({ message }: { message: HandoffMessage }) {
  const isBabi = message.sender === 'babi'
  return (
    <div className={`mobile-chat flex ${isBabi ? 'justify-start' : 'justify-end'}`}>
      <div className="flex max-w-[87%] min-w-0 flex-col gap-2">
        {message.texts.map((text, index) => <p key={index} data-sender={message.sender}
          className="rounded-2xl px-3.5 py-3 text-[15px] leading-5 whitespace-pre-wrap break-keep wrap-anywhere">{text}</p>)}
      </div>
    </div>
  )
}
