export type AiReportType = 'sleep' | 'feeding' | 'temperature' | 'crying'
export type AiReportRecord = { time: string; value: string; memo?: string }
export type AiReportItem = {
  type: AiReportType
  name: string
  value: string
  description: string
  detail: string
  feedback: string
  records: AiReportRecord[]
}

const today = new Date()
export const aiReportDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
export const aiReportCategories = [
  { type: 'sleep', name: '수면' },
  { type: 'feeding', name: '수유' },
  { type: 'temperature', name: '체온' },
  { type: 'crying', name: '울음' },
] as const
