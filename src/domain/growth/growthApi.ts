import { request } from '../../global/api/sessionClient'
import type { GrowthRecord } from './growthData'

export type GrowthDraft = Omit<GrowthRecord, 'id'>

type GrowthItem = {
  growthRecordId: number
  measuredDate: string
  heightCm: number | null
  weightKg: number | null
  memo: string | null
}

export async function listGrowthRecords(babyId: number, signal: AbortSignal): Promise<GrowthRecord[]> {
  const records: GrowthRecord[] = []
  let cursor: number | null = null
  do {
    const query = new URLSearchParams({ limit: '100' })
    if (cursor !== null) query.set('cursor', String(cursor))
    const page = await request<{ item: GrowthItem[]; nextCursor: number | null }>(
      `/babies/${babyId}/growth-records?${query}`, { signal, responseFormat: 'raw' },
    )
    for (const item of page.item) {
      records.push({
        id: item.growthRecordId,
        date: item.measuredDate,
        height: item.heightCm ?? undefined,
        weight: item.weightKg ?? undefined,
        memo: item.memo ?? undefined,
      })
    }
    if (page.nextCursor != null && cursor !== null && page.nextCursor >= cursor) {
      throw new Error('성장 기록의 다음 페이지를 불러오지 못했어요.')
    }
    cursor = page.nextCursor ?? null
  } while (cursor !== null)
  return records
}

export function createGrowthRecord(babyId: number, draft: GrowthDraft) {
  return request<unknown>(`/babies/${babyId}/growth-records`, {
    method: 'POST',
    responseFormat: 'raw',
    body: JSON.stringify({
      measuredDate: draft.date, heightCm: draft.height, weightKg: draft.weight, memo: draft.memo,
    }),
  })
}
