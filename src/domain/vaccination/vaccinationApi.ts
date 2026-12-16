import { request } from '../../global/api/sessionClient'
import type { VaccinationHistoryItem, VaccinationRecord, VaccinationSchedule } from './vaccinationData'

export type VaccinationDraft = Pick<VaccinationSchedule, 'vaccineId' | 'doseNumber' | 'scheduledDate' | 'institution' | 'memo'>

type VaccinationItem = Omit<VaccinationSchedule, 'vaccinationScheduleId' | 'babyId' | 'institution' | 'memo'> & {
  babyVaccinationId: number
  institution: string | null
  memo: string | null
}

const path = (babyId: number) => `/babies/${babyId}/vaccination-schedules`

async function listVaccinationSchedules(babyId: number, from: string, to: string, signal: AbortSignal) {
  const records: VaccinationSchedule[] = []
  const start = new Date(`${from}T00:00:00Z`)
  while (start.toISOString().slice(0, 10) <= to) {
    // A request can span at most 365 days. Both endpoints of the interval are inclusive.
    const end = new Date(start)
    end.setUTCDate(start.getUTCDate() + 365)
    const query = new URLSearchParams({
      from: start.toISOString().slice(0, 10),
      to: [end.toISOString().slice(0, 10), to].sort()[0],
    })
    const result = await request<{ babyId: number; vaccinationSchedules: VaccinationItem[] }>(
      `${path(babyId)}?${query}`, { signal, responseFormat: 'raw' },
    )
    for (const { babyVaccinationId, institution, memo, ...item } of result.vaccinationSchedules) {
      records.push({ ...item, vaccinationScheduleId: babyVaccinationId, babyId, institution: institution ?? '', memo: memo ?? '' })
    }
    start.setUTCDate(start.getUTCDate() + 366)
  }
  return records
}

export async function listVaccinations(babyId: number, from: string, to: string, signal: AbortSignal): Promise<VaccinationRecord[]> {
  const [schedules, history] = await Promise.all([
    listVaccinationSchedules(babyId, from, to, signal),
    request<{ items: Omit<VaccinationHistoryItem, 'completed'>[] }>(`/babies/${babyId}/vaccination-history`, {
      signal, responseFormat: 'raw',
    }),
  ])
  const scheduledIds = new Set(schedules.map(item => item.vaccinationScheduleId))
  // The schedule endpoint searches by scheduled date and can omit completed records.
  const completedOnly = history.items.filter(item => !scheduledIds.has(item.vaccinationScheduleId))
  return [...schedules, ...completedOnly.map(item => ({ ...item, completed: true as const }))]
}

export function createVaccination(babyId: number, draft: VaccinationDraft) {
  return request<unknown>(path(babyId), {
    method: 'POST', responseFormat: 'raw', body: JSON.stringify(draft),
  })
}

export function updateVaccination(babyId: number, scheduleId: number, draft: VaccinationDraft) {
  return request<unknown>(`${path(babyId)}/${scheduleId}`, {
    method: 'PATCH', responseFormat: 'raw', body: JSON.stringify(draft),
  })
}

export function deleteVaccination(babyId: number, scheduleId: number) {
  return request<void>(`${path(babyId)}/${scheduleId}`, { method: 'DELETE', responseFormat: 'raw' })
}

export function setVaccinationCompleted(babyId: number, scheduleId: number, completedDate: string | null) {
  return request<unknown>(`${path(babyId)}/${scheduleId}/completed`, {
    method: 'PATCH', responseFormat: 'raw',
    body: JSON.stringify({ completed: completedDate !== null, completedDate }),
  })
}
