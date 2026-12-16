import { ACTION_DENIED_MESSAGE, ACCESS_DENIED_MESSAGE } from '../../global/api/sessionClient'
import PermissionDenied from '../../shared/components/PermissionDenied'
import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../../global/api/sessionClient'
import DateField from '../../shared/components/DateField'
import { growthLabels, growthTypes } from './growthData'
import type { GrowthErrors, GrowthInput, GrowthRecord } from './growthData'
import { getGrowthComparison, type GrowthComparison, type GrowthDraft } from './growthApi'
import LoadingSkeleton from '../../shared/components/LoadingSkeleton'

const growthDateFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
const growthErrorFields = { measuredDate: 'date', heightCm: 'height', weightKg: 'weight' } as const

type GrowthFormProps = {
  record?: GrowthRecord
  babyId?: number
  onSave?: (record: GrowthDraft) => Promise<void>
  onClose: () => void
}

export default function GrowthForm({ record, babyId, onSave, onClose }: GrowthFormProps) {
  const formId = useId()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [input, setInput] = useState<GrowthInput>(() => ({
    date: record?.date ?? getToday(), height: record?.height?.toString() ?? '', weight: record?.weight?.toString() ?? '',
  }))
  const [memo, setMemo] = useState(record?.memo ?? '')
  const [errors, setErrors] = useState<GrowthErrors>({})
  const [saveError, setSaveError] = useState('')
  const [pending, setPending] = useState(false)
  const saving = useRef(false)

  useEffect(() => { titleRef.current?.focus() }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (record || !onSave || saving.current) return
    setSaveError('')
    const newErrors = checkGrowthInput(input)
    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) return
    const draft: GrowthDraft = {
      date: input.date,
      height: input.height.trim() ? Number(input.height) : undefined,
      weight: input.weight.trim() ? Number(input.weight) : undefined,
      memo: memo.trim(),
    }
    saving.current = true
    setPending(true)
    try {
      await onSave(draft)
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'GROWTH_INVALID_DATE') {
          setErrors({ date: '측정일은 오늘 또는 과거 날짜를 선택해주세요.' })
          return
        }
        const fieldErrors: GrowthErrors = {}
        for (const { field, reason } of error.details) {
          const inputField = growthErrorFields[field as keyof typeof growthErrorFields]
          if (inputField && reason) fieldErrors[inputField] = reason
        }
        if (Object.keys(fieldErrors).length) {
          setErrors(fieldErrors)
          return
        }
      }
      setSaveError(error instanceof Error ? error.message : '성장 기록을 저장하지 못했어요.')
    } finally {
      saving.current = false
      setPending(false)
    }
  }

  return (
    <main className="mobile-form flex h-full min-h-0 flex-col overflow-hidden bg-[#f7f8f9] text-sm text-[#121212]" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <header className="relative z-10 flex min-h-14 shrink-0 items-center justify-center bg-[#f7f8f9] px-5">
        <button type="button" onClick={onClose} disabled={pending} aria-label="성장 기록으로 돌아가기"
          className="absolute left-2.5 flex size-11 cursor-pointer items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--app-blue)]">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="m4 4 16 16M20 4 4 20" /></svg>
        </button>
        <h1 ref={titleRef} tabIndex={-1} className="text-[22px] font-bold outline-none">{record ? '성장 기록 상세' : '성장 기록 추가'}</h1>
      </header>
      <div data-input-scroll-container className="min-h-0 flex-1 overflow-y-auto overscroll-none px-5 pt-3 pb-6 max-[360px]:px-3" style={{ scrollPaddingBlock: 24 }}>
        {record ? <dl className="space-y-4 rounded-[23px] bg-white px-5 py-4 shadow-[var(--app-shadow)]">
          <div><dt className="font-bold">측정일</dt><dd className="mt-1">{record.date}</dd></div>
          {growthTypes.map(type => <div key={type}>
            <dt className="font-bold">{growthLabels[type].name}</dt>
            <dd className="mt-1">{record[type] === undefined ? '—' : `${record[type]} ${growthLabels[type].unit}`}</dd>
          </div>)}
          <div><dt className="font-bold">메모</dt><dd className="mt-1 whitespace-pre-wrap wrap-anywhere">{record.memo || '메모 없음'}</dd></div>
        </dl> : <form id={formId} onSubmit={handleSubmit} noValidate aria-label="성장 기록 입력" className="rounded-[17px] border border-[#d6d6d6] bg-white px-5 py-4">
          <fieldset disabled={pending}>
          <p className="mb-1.5 text-sm font-bold">측정일</p>
          <DateField label="측정일 선택" value={input.date} max={getToday()} onChange={date => {
            setInput(previous => ({ ...previous, date }))
            setErrors(previous => ({ ...previous, date: undefined }))
          }} />
          {errors.date && <p role="alert" className="mt-1 text-xs text-red-700">{errors.date}</p>}
          {growthTypes.map((type) => <div key={type} className="mt-4">
            <label htmlFor={`${formId}-${type}`} className="mb-1.5 block text-sm font-bold">{growthLabels[type].name}</label>
            <div className="mobile-unit-field">
              <input id={`${formId}-${type}`} type="number" inputMode="decimal" min="0.01" max="999.99" step="0.01"
                placeholder={`${growthLabels[type].name}를 입력해 주세요`} value={input[type]}
                aria-invalid={Boolean(errors[type])} aria-describedby={errors[type] ? `${formId}-${type}-error` : undefined}
                onChange={event => { const value = event.currentTarget.value; setInput(previous => ({ ...previous, [type]: value })); setErrors(previous => ({ ...previous, [type]: undefined })); }} />
              <span>{growthLabels[type].unit}</span>
            </div>
            {errors[type] && <p id={`${formId}-${type}-error`} role="alert" className="mt-1 text-xs text-red-700">{errors[type]}</p>}
          </div>)}
          <p className="mt-3 text-xs text-[#526687]">키와 몸무게 중 하나만 입력해도 돼요.</p>
          <label htmlFor={`${formId}-memo`} className="mt-4.5 mb-1.5 block text-sm font-bold">메모 (선택)</label>
          <textarea id={`${formId}-memo`} value={memo} rows={2} maxLength={255} placeholder="특이사항을 입력해 주세요" onChange={(event) => setMemo(event.target.value)}
            className="block h-16 w-full resize-none rounded-2xl border border-[#d6d6d6] px-3 py-2 text-base outline-none placeholder:text-[#92979d] focus:outline-2 focus:outline-[#63c980]" />
          </fieldset>
          {saveError && saveError !== ACTION_DENIED_MESSAGE && <p role="alert" className="mt-3 text-red-700">{saveError}</p>}
        </form>}
        {record && babyId !== undefined && <GrowthComparisonPanel babyId={babyId} recordId={record.id} />}
      </div>
      {!record && <div className="mobile-form-save"><button form={formId} type="submit" className="babi-primary" disabled={pending}>{pending ? '저장 중…' : '저장하기'}</button></div>}
    </main>
  )
}

function GrowthComparisonPanel({ babyId, recordId }: { babyId: number; recordId: number }) {
  const [data, setData] = useState<GrowthComparison | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    getGrowthComparison(babyId, recordId, controller.signal).then(setData).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '비교 기록을 불러오지 못했어요.')
    })
    return () => controller.abort()
  }, [babyId, recordId, attempt])
  const difference = (value: number | null | undefined, unit: string) => value == null ? '비교할 측정값 없음' : `${value > 0 ? '+' : ''}${Number(value.toFixed(2))} ${unit}`
  return <section className="mt-4 rounded-[23px] bg-white px-5 py-4 shadow-[var(--app-shadow)]" aria-label="이전 기록 비교">
    <h2 className="font-bold">이전 기록과 비교</h2>
    {error === ACCESS_DENIED_MESSAGE ? <PermissionDenied /> : error ? <p role="alert" className="mt-3">{error} <button type="button" className="underline" onClick={() => { setError(''); setAttempt(value => value + 1) }}>다시 시도</button></p>
      : !data ? <LoadingSkeleton variant="inline" label="비교 기록 로딩 중" />
      : !data.previous ? <p className="mt-3 text-[#74848e]">비교할 이전 기록이 없어요.</p>
      : <><p className="mt-3 text-[#74848e]">이전 측정일 {data.previous.measuredDate} · {data.change?.days}일 전</p>
        <dl className="mt-3 grid grid-cols-2 gap-3"><div><dt>키 변화</dt><dd className="mt-1 font-semibold">{difference(data.change?.heightCm, 'cm')}</dd></div><div><dt>몸무게 변화</dt><dd className="mt-1 font-semibold">{difference(data.change?.weightKg, 'kg')}</dd></div></dl></>}
    {data?.standard?.status === 'AVAILABLE' && <p className="mt-4 text-xs leading-5 text-[#74848e]">{data.standard.source} 기준 백분위 · 키 {data.standard.heightPercentile == null ? '—' : `${data.standard.heightPercentile}%`} · 몸무게 {data.standard.weightPercentile == null ? '—' : `${data.standard.weightPercentile}%`}</p>}
  </section>
}

function getToday() {
  return growthDateFormatter.format(new Date())
}

function checkGrowthInput(input: GrowthInput): GrowthErrors {
  const errors: GrowthErrors = {}
  const date = new Date(`${input.date}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(date.getTime())
    || date.toISOString().slice(0, 10) !== input.date || input.date > getToday()) {
    errors.date = '올바른 측정 날짜를 선택해주세요.'
  }
  for (const type of growthTypes) {
    if (!input[type].trim()) continue
    const value = Number(input[type])
    if (!Number.isFinite(value)) errors[type] = `${growthLabels[type].name}를 숫자로 입력해주세요.`
    else if (value <= 0) errors[type] = `${growthLabels[type].name}는 0보다 큰 값을 입력해주세요.`
    else if (value < 0.01 || value > 999.99) errors[type] = '0.01부터 999.99까지 입력해주세요.'
    else if (Number(value.toFixed(2)) !== value) errors[type] = '소수점 둘째 자리까지 입력해주세요.'
  }
  if (!input.height.trim() && !input.weight.trim()) {
    errors.height = '키 또는 몸무게 중 하나 이상 입력해주세요.'
    errors.weight = errors.height
  }
  return errors
}
