export type VaccinationSchedule = {
  vaccinationScheduleId: number
  babyId: number
  vaccineId: number
  vaccineName: string
  doseNumber: number
  recommendedStartMonth: number | null
  recommendedEndMonth: number | null
  scheduledDate: string
  completedDate: string | null
  completed: boolean
  institution: string
  memo: string
}

export type VaccinationHistoryItem = Pick<VaccinationSchedule, 'vaccinationScheduleId' | 'vaccineName' | 'doseNumber'> & {
  completed: true
  completedDate: string
}

export type VaccinationRecord = VaccinationSchedule | VaccinationHistoryItem

// 운영 DB의 vaccines 행과 일치하며, 각 ID에는 고정된 접종 차수가 있다.
export const vaccineOptions = [
  { vaccineId: 1, vaccineName: 'BCG', doseNumber: 1 },
  { vaccineId: 2, vaccineName: 'HepB', doseNumber: 3 },
  { vaccineId: 3, vaccineName: 'DTaP', doseNumber: 4 },
  { vaccineId: 4, vaccineName: 'IPV', doseNumber: 3 },
  { vaccineId: 5, vaccineName: 'Hib', doseNumber: 4 },
  { vaccineId: 6, vaccineName: 'PCV', doseNumber: 4 },
  { vaccineId: 7, vaccineName: 'RV1', doseNumber: 2 },
  { vaccineId: 8, vaccineName: 'RV5', doseNumber: 3 },
  { vaccineId: 9, vaccineName: 'MMR', doseNumber: 1 },
  { vaccineId: 10, vaccineName: 'VAR', doseNumber: 1 },
  { vaccineId: 11, vaccineName: 'HepA', doseNumber: 2 },
  { vaccineId: 12, vaccineName: 'IJEV', doseNumber: 3 },
  { vaccineId: 13, vaccineName: 'LJEV', doseNumber: 2 },
  { vaccineId: 14, vaccineName: 'IIV', doseNumber: 1 },
] as const

export function getVaccinationDate(record: VaccinationRecord) {
  return record.completedDate ?? ('scheduledDate' in record ? record.scheduledDate : null)
}

export function getToday() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

export function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function formatVaccinationDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`)
  return `${value.replaceAll('-', '. ')} (${['일', '월', '화', '수', '목', '금', '토'][date.getUTCDay()]})`
}

export function getDayLabel(scheduledDate: string, today: string) {
  const days = Math.round((Date.parse(`${scheduledDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)
  if (days === 0) return 'D-Day'
  return days > 0 ? `D-${days}` : `D+${Math.abs(days)}`
}

export function getRecommendedPeriod(schedule: VaccinationSchedule) {
  const { recommendedStartMonth: start, recommendedEndMonth: end } = schedule
  if (start === null || end === null) return '권장 시기 확인 필요'
  if (start === end) return `생후 ${start}개월`
  return `생후 ${start}~${end}개월`
}

export function getVaccinationTitle(schedule: Pick<VaccinationSchedule, 'doseNumber' | 'vaccineName'>) {
  return schedule.doseNumber === 1 ? schedule.vaccineName : `${schedule.vaccineName} ${schedule.doseNumber}차`
}
