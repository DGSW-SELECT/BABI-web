import { request } from '../../global/api/sessionClient'

/** Current BABI API creates a briefing synchronously and returns these two fields in `data`. */
export type HandoverBriefing = { briefingDate: string; summary: string }

export function getLatestBriefing(babyId: number, signal: AbortSignal) {
  return request<HandoverBriefing>(`/babi/api/babies/${babyId}/handover-briefings/latest`, { signal })
}

export function createBriefing(babyId: number) {
  // No request body: the server summarizes today's saved care records and returns the completed summary.
  return request<HandoverBriefing>(`/babi/api/babies/${babyId}/handover-briefings`, { method: 'POST' })
}

type HandoverAnswer = { recordDate: string; answer: string }

export function askHandoverQuestion(babyId: number, question: string, signal: AbortSignal) {
  return request<HandoverAnswer>(`/babi/api/babies/${babyId}/handover-briefings/questions`, {
    method: 'POST',
    body: JSON.stringify({ question }),
    signal,
  })
}

export type HandoverMemo = { memoId: number; content: string; createdAt: string }

export function getLatestMemo(babyId: number, signal: AbortSignal) {
  return request<HandoverMemo>(`/babi/api/babies/${babyId}/handover-memos/latest`, { signal })
}

export function createMemo(babyId: number, content: string) {
  return request<HandoverMemo>(`/babi/api/babies/${babyId}/handover-memos`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  })
}

export type DailyReport = { reportDate: string; summary: string; status: string }

export function getDailyReport(babyId: number, date: string, signal: AbortSignal) {
  return request<DailyReport>(`/babies/${babyId}/daily-reports/${date}`, { signal })
}
