import { useCallback, useEffect, useState } from 'react'
import { listSchedules } from './scheduleApi'
import type { Baby } from '../family/familyApi'
import { listGrowthRecords } from '../growth/growthApi'
import { listVaccinations } from '../vaccination/vaccinationApi'
import { getDateKey, isValidScheduleDate } from './scheduleData'

function useCalendarList<T>(scope: string | null, fetchList: (signal: AbortSignal) => Promise<T[]>) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{ scope: string; revision: number; items: T[]; error: string }>()

  useEffect(() => {
    if (!scope) return
    const controller = new AbortController()
    void fetchList(controller.signal).then(items => {
      if (!controller.signal.aborted) setResult({ scope, revision, items, error: '' })
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setResult(previous => ({
        scope, revision, items: previous?.scope === scope ? previous.items : [],
        error: error instanceof Error ? error.message : '기록을 불러오지 못했어요.',
      }))
    })
    return () => controller.abort()
  }, [scope, revision, fetchList])

  const refresh = useCallback(() => setRevision(value => value + 1), [])
  const current = scope && result?.scope === scope ? result : undefined
  return {
    items: current?.items ?? [],
    ready: current !== undefined && !current.error,
    loading: scope !== null && current?.revision !== revision,
    error: current?.revision === revision ? current.error : '',
    refresh,
  }
}

export default function useCalendarRecords(baby: Baby | undefined, date: string, enabled: boolean, readVaccinations: boolean, readGrowth: boolean, readSchedules: boolean) {
  const babyId = baby?.babyId
  const { from, to, monthStart, selectedMonthEnd } = calendarRange(date, baby?.birthDate)
  const fetchGrowth = useCallback((signal: AbortSignal) => listGrowthRecords(babyId!, signal), [babyId])
  const fetchVaccinations = useCallback((signal: AbortSignal) => listVaccinations(babyId!, from, to, signal), [babyId, from, to])

  const growth = useCalendarList(enabled && readGrowth && babyId ? String(babyId) : null, fetchGrowth)
  const vaccinations = useCalendarList(enabled && readVaccinations && babyId ? `${babyId}:${from}:${to}` : null, fetchVaccinations)
  const fetchSchedules = useCallback((signal: AbortSignal) => listSchedules(babyId!, monthStart, selectedMonthEnd, signal), [babyId, monthStart, selectedMonthEnd])
  const schedules = useCalendarList(enabled && readSchedules && babyId ? `${babyId}:${monthStart}:${selectedMonthEnd}` : null, fetchSchedules)
  return { growth, vaccinations, schedules }
}

function calendarRange(date: string, birthDate?: string) {
  const today = new Date()
  const nextYear = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate())
  const [year, month] = date.split('-').map(Number)
  const selectedMonthEnd = getDateKey(new Date(year, month, 0))
  const nextYearDate = getDateKey(nextYear)
  const to = selectedMonthEnd > nextYearDate ? selectedMonthEnd : nextYearDate
  const fallback = getDateKey(new Date(today.getFullYear() - 1, today.getMonth(), today.getDate()))
  const from = birthDate && isValidScheduleDate(birthDate) ? birthDate : fallback
  const monthStart = getDateKey(new Date(year, month - 1, 1))
  return { from, to, monthStart, selectedMonthEnd }
}
