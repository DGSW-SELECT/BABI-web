import LoadingSkeleton from "../../shared/components/LoadingSkeleton";
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { handoffRecords } from './handoffData'
import { ApiError } from '../../global/api/sessionClient'
import { askHandoverQuestion, createBriefing, createMemo, getLatestBriefing, getLatestMemo } from './api'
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
  const [input, setInput] = useState('')
  const [note, setNote] = useState('')
  const [briefing, setBriefing] = useState<HandoverBriefing | null>(null)
  const [memo, setMemo] = useState('')
  const [error, setError] = useState('')
  const [pendingQuestion, setPendingQuestion] = useState('')
  const [questionError, setQuestionError] = useState('')
  const questionRequest = useRef<AbortController | null>(null)
  const saving = useRef(false)
  const briefingCreated = useRef(false)
  const [messages, setMessages] = useState<HandoffMessage[]>([])
  const [loadedBabyId, setLoadedBabyId] = useState<number>();
  const loading = babyId !== undefined && loadedBabyId !== babyId;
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
    if (babyId === undefined) return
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
      {isSending && <ChatMessage message={{ sender: 'babi', texts: ['다음 보호자에게 남길 내용을 추가해주세요.'] }} />}
      {messages.map((message, index) => <ChatMessage key={index} message={message} />)}
      {pendingQuestion && <>
        <ChatMessage message={{ sender: 'me', texts: [pendingQuestion] }} />
        <p role="status" className="text-sm text-[#526685]">바비가 답변을 준비하고 있어요…</p>
      </>}
      {questionError && <p role="alert" className="text-sm text-[#526685]">{questionError}</p>}
    </div>
  )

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
        <div className="mobile-handoff-brand"><img src="/ai-report-mascot.svg" alt="" /> BABI</div>
        {loading ? <LoadingSkeleton variant="list" label="인수인계 정보 로딩 중" /> : <>
        {isSending ? conversation : <div className="space-y-5">
          <ChatMessage message={{ sender: 'babi', texts: ['가장 최근에 저장된 돌봄 내용을 전달드릴게요.'] }} />
          {!hasStructuredSummary && summaryLines.length > 0 && <ChatMessage message={{ sender: 'babi', texts: summaryLines.map((line) => line.replace(/^오늘\s*\((\d{4}-\d{2}-\d{2})\)/, briefing?.briefingDate || '$1')) }} />}
        </div>}
        {!isSending && memo && <section aria-label="이번 돌봄에서 챙길 것" className="mt-4 px-4 py-3 text-sm leading-6 whitespace-pre-wrap break-keep">
          <h2 className="mb-1 font-semibold">이번 돌봄에서 챙길 것</h2>
          {memo}
        </section>}
        {(isSending || hasStructuredSummary) && <section aria-label={isSending ? '다음 보호자에게 남길 내용' : '전달받은 돌봄 요약'} className="mt-6 rounded-xl bg-[#eceefa] p-3">
          <h2 className="mb-3 flex items-center gap-2 text-xs font-medium text-[#625bd1]">
            <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#d9d4ff] text-[#292449]">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V2h6v2M9 9h6M9 13h6M9 17h6" /></svg>
            </span>
            {isSending ? '전달할 내용' : briefing?.briefingDate ? briefing.briefingDate + ' 돌봄 내용' : '돌봄 내용'}
          </h2>
          {isSending ? <div className="rounded-xl bg-white px-4 py-3 text-xs leading-5 whitespace-pre-wrap break-keep wrap-anywhere">
            <p>{note || '다음 보호자에게 전할 특이사항을 입력해주세요.'}</p>
          </div> : <>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-white p-2">
              {handoffRecords.map((record) => <article key={record.type} className={`min-w-0 rounded-xl border p-2 ${recordStyles[record.type]}`}>
                <h3 className="flex flex-wrap items-center gap-1 text-[11px] font-medium">
                  <CareIcon type={record.type} /><span>{record.name}</span>
                </h3>
                <p className="mt-2 break-keep wrap-anywhere whitespace-pre-line text-[11px] leading-4 text-[#68727b]">{cardSummaryLines.find((line) => line.startsWith(record.name + ':') || line.startsWith(record.name + '：'))?.slice(record.name.length + 1).trim().replaceAll(', ', '\n') || '요약에 항목 없음'}</p>
              </article>)}
            </div>
          </>}
        </section>}
        {error && <p role="alert" className="mt-3 text-xs">{error}</p>}
        </>}
        {!isSending && conversation}
      </div>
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

const recordStyles = {
  sleep: 'border-[#b8a3ff] bg-[#f7f3ff] text-[#8b6ed2]',
  feeding: 'border-[#8fc8ff] bg-[#f0f7ff] text-[#3c92d6]',
  temperature: 'border-[#8dd5a1] bg-[#f0f9f3] text-[#429c60]',
  crying: 'border-[#ffc2ac] bg-[#fff5f0] text-[#d68c6d]',
}

function CareIcon({ type }: { type: keyof typeof recordStyles }) {
  return (
    <svg width="20" height="20" viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {type === 'sleep' && <path d="M18 3A15 15 0 1 0 33 19 12 12 0 0 1 18 3Z" />}
      {type === 'feeding' && <g transform="rotate(43 18 18)"><path d="M15 8V5a3 3 0 0 1 6 0v3M13 8h10v5H13zM13 13h10l2 3v14a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3V16zM11 21h5M11 27h5" /></g>}
      {type === 'temperature' && <><path d="M13 7a5 5 0 0 1 10 0v12a10 10 0 1 1-10 0ZM18 10v13" /><circle cx="18" cy="27" r="5" /></>}
      {type === 'crying' && <><circle cx="18" cy="18" r="15" /><path d="M9 16v4M14 11v14M19 14v8M24 10v16M29 15v6" /></>}
    </svg>
  )
}
