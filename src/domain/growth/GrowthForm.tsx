import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import DateField from '../../shared/components/DateField'
import { growthLabels, growthTypes } from './growthData'
import type { GrowthErrors, GrowthInput, GrowthRecord } from './growthData'

type GrowthFormProps = {
  record?: GrowthRecord
  onSave: (record: GrowthRecord) => void
  onClose: () => void
}

export default function GrowthForm({ record, onSave, onClose }: GrowthFormProps) {
  const formId = useId()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [input, setInput] = useState<GrowthInput>(() => ({
    date: record?.date ?? getToday(), height: record?.height?.toString() ?? '', weight: record?.weight?.toString() ?? '',
  }))
  const [memo, setMemo] = useState(record?.memo ?? '')
  const [errors, setErrors] = useState<GrowthErrors>({})

  useEffect(() => { titleRef.current?.focus() }, [])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const newErrors = checkGrowthInput(input)
    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) return
    const savedRecord: GrowthRecord = { id: record?.id ?? Date.now(), date: input.date, memo: memo.trim() }
    if (input.height.trim()) savedRecord.height = Number(input.height)
    if (input.weight.trim()) savedRecord.weight = Number(input.weight)
    onSave(savedRecord)
  }

  return (
    <main className="mobile-form flex h-full min-h-0 flex-col overflow-hidden bg-[#f7f8f9] text-sm text-[#121212]" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <header className="relative z-10 flex min-h-14 shrink-0 items-center justify-center bg-[#f7f8f9] px-5">
        <button type="button" onClick={onClose} aria-label="성장 기록으로 돌아가기"
          className="absolute left-2.5 flex size-11 cursor-pointer items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-[#63c980]">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="m4 4 16 16M20 4 4 20" /></svg>
        </button>
        <h1 ref={titleRef} tabIndex={-1} className="text-[22px] font-bold outline-none">{record ? '성장 기록 수정' : '성장 기록 추가'}</h1>
      </header>
      <div data-input-scroll-container className="min-h-0 flex-1 overflow-y-auto overscroll-none px-5 pt-3 pb-6 max-[360px]:px-3" style={{ scrollPaddingBlock: 24 }}>
        <form id={formId} onSubmit={handleSubmit} noValidate aria-label="성장 기록 입력" className="rounded-[17px] border border-[#d6d6d6] bg-white px-5 py-4">
          <p className="mb-1.5 text-sm font-bold">측정일</p>
          <DateField label="측정일 선택" value={input.date} onChange={date => setInput(previous => ({ ...previous, date }))} />
          {errors.date && <p role="alert" className="mt-1 text-xs text-red-700">{errors.date}</p>}
          {growthTypes.map((type) => <div key={type} className="mt-4">
            <label htmlFor={`${formId}-${type}`} className="mb-1.5 block text-sm font-bold">{growthLabels[type].name}</label>
            <div className="mobile-unit-field">
              <input id={`${formId}-${type}`} type="number" inputMode="decimal" min="0.1" step="0.1"
                placeholder={`${growthLabels[type].name}를 입력해 주세요`} value={input[type]}
                aria-invalid={Boolean(errors[type])} aria-describedby={errors[type] ? `${formId}-${type}-error` : undefined}
                onChange={event => { const value = event.currentTarget.value; setInput(previous => ({ ...previous, [type]: value })); setErrors(previous => ({ ...previous, [type]: undefined })); }} />
              <span>{growthLabels[type].unit}</span>
            </div>
            {errors[type] && <p id={`${formId}-${type}-error`} role="alert" className="mt-1 text-xs text-red-700">{errors[type]}</p>}
          </div>)}
          <p className="mt-3 text-xs text-[#526687]">키와 몸무게 중 하나만 입력해도 돼요.</p>
          <label htmlFor={`${formId}-memo`} className="mt-4.5 mb-1.5 block text-sm font-bold">메모 (선택)</label>
          <textarea id={`${formId}-memo`} value={memo} rows={2} placeholder="특이사항을 입력해 주세요" onChange={(event) => setMemo(event.target.value)}
            className="block h-16 w-full resize-none rounded-2xl border border-[#d6d6d6] px-3 py-2 text-base outline-none placeholder:text-[#92979d] focus:outline-2 focus:outline-[#63c980]" />
        </form>
      </div>
      <div className="mobile-form-save"><button form={formId} type="submit" className="babi-primary">저장하기</button></div>
    </main>
  )
}

function getToday() {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function checkGrowthInput(input: GrowthInput): GrowthErrors {
  const errors: GrowthErrors = {}
  const date = new Date(`${input.date}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(date.getTime())
    || date.toISOString().slice(0, 10) !== input.date) {
    errors.date = '올바른 측정 날짜를 선택해주세요.'
  }
  for (const type of growthTypes) {
    if (!input[type].trim()) continue
    const value = Number(input[type])
    if (!Number.isFinite(value)) errors[type] = `${growthLabels[type].name}를 숫자로 입력해주세요.`
    else if (value <= 0) errors[type] = `${growthLabels[type].name}는 0보다 큰 값을 입력해주세요.`
    else if (Number(value.toFixed(1)) !== value) errors[type] = '소수점 첫째 자리까지 입력해주세요.'
  }
  if (!input.height.trim() && !input.weight.trim()) {
    errors.height = '키 또는 몸무게 중 하나 이상 입력해주세요.'
    errors.weight = errors.height
  }
  return errors
}
