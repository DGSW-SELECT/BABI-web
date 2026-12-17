import { aiReportCategories } from './aiReportData'
import type { AiReportItem } from './aiReportData'
import type { CareRecord } from '../care-record/care-record-data'

export function sleepMinutes(record: CareRecord): number | null {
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

export function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const remaining = minutes % 60
  return [hours ? `${hours}시간` : '', remaining || !hours ? `${remaining}분` : ''].filter(Boolean).join(' ')
}

export function numericValue(record: CareRecord) {
  if (record.category === '수유' && !/^\d+(?:\.\d+)?\s*mL$/i.test(record.value)) return Number.NaN
  return Number.parseFloat(record.value)
}

export function reportItems(records: CareRecord[], status: string): AiReportItem[] {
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

