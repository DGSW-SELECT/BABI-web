import { request } from '../../global/api/sessionClient'

export type GeneralSchedule = {
  id: number
  babyId: number
  title: string
  scheduledDate: string
  scheduledTime: string
  memo: string | null
}

export type ScheduleDraft = Pick<GeneralSchedule, 'title' | 'scheduledDate' | 'scheduledTime'> & { memo: string }

export function listSchedules(babyId: number, from: string, to: string, signal: AbortSignal) {
  return request<GeneralSchedule[]>(`/api/v1/babies/${babyId}/schedules?${new URLSearchParams({ from, to })}`, { signal })
}

export function createSchedule(babyId: number, draft: ScheduleDraft) {
  return request<GeneralSchedule>(`/api/v1/babies/${babyId}/schedules`, {
    method: 'POST', body: JSON.stringify(draft), retryAuth: false,
  })
}

export function updateSchedule(babyId: number, id: number, draft: ScheduleDraft) {
  return request<GeneralSchedule>(`/api/v1/babies/${babyId}/schedules/${id}`, {
    method: 'PATCH', body: JSON.stringify(draft), retryAuth: false,
  })
}

export function deleteSchedule(babyId: number, id: number) {
  return request<void>(`/api/v1/babies/${babyId}/schedules/${id}`, { method: 'DELETE', retryAuth: false })
}

export function formatScheduleTime(time: string) {
  const [hour, minute] = time.split(':').map(Number)
  return `${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}:${String(minute).padStart(2, '0')}`
}
