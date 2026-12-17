import { ACTION_DENIED_MESSAGE } from '../../global/api/sessionClient'
import { useState } from "react";
import DateTimeSheet from "../../shared/components/DateTimeSheet";
import { dateTimeLabel } from "../../shared/components/date-time-labels";
import { parseRecordDate } from "./record-date";
import type { AddableCategory } from "./record-form-options";
import type { CareRecordInput } from "./care-record-data";

const feedingOptions = ["분유", "모유", "이유식", "기타"] as const;
type FeedingOption = typeof feedingOptions[number];

const quantitySettings = {
  분유: { initial: 160, delta: 10, unit: "mL", options: [30, 50, 100] },
  모유: { initial: 15, delta: 5, unit: "분", options: [10, 15] },
  이유식: { initial: 80, delta: 10, unit: "g", options: [30, 50, 100] },
  체온: { initial: 36.5, delta: 0.1, unit: "°C", options: [36.5, 37.5, 38] },
};

function Quantity({ mode, value, onChange }: {
  mode: keyof typeof quantitySettings;
  value: string;
  onChange: (value: string) => void;
}) {
  const settings = quantitySettings[mode];
  const isTemperature = mode === "체온";
  const number = Number(value || settings.initial);
  function change(amount: number) {
    const next = isTemperature ? Math.min(45, Math.max(30, amount)).toFixed(1) : String(Math.max(0, amount));
    onChange(next);
  }
  return <div className="record-quantity">
    {isTemperature && <small>측정 체온</small>}
    <div className="record-quantity-row">
      <button type="button" onClick={() => change(number - settings.delta)} aria-label={`${settings.delta}${settings.unit} 줄이기`}>−{settings.delta}</button>
      <label className="record-amount">
        <input aria-label={isTemperature ? "측정 체온" : `${mode} 기록값`} type="number" inputMode={isTemperature ? "decimal" : "numeric"}
          required min={isTemperature ? 30 : 1} max={isTemperature ? 45 : undefined} step={isTemperature ? 0.1 : 1}
          style={{ width: `${Math.max(value.length, 2) + 0.2}ch` }} value={value} onChange={event => onChange(event.currentTarget.value)} />
        <span>{settings.unit}</span><svg className="record-amount-edit" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true"><path d="m3 10 7.5-7.5 3 3L6 13l-4 1zM9.5 3.5l3 3" /></svg>
      </label>
      <button type="button" onClick={() => change(number + settings.delta)} aria-label={`${settings.delta}${settings.unit} 늘리기`}>+{settings.delta}</button>
    </div>
    <div className="record-presets">
      {settings.options.map(amount => <button type="button" key={amount} onClick={() => change(isTemperature ? amount : number + amount)}>
        {isTemperature ? amount.toFixed(1) : `+${amount}`}{settings.unit}
      </button>)}
    </div>
  </div>;
}

export default function RecordForm({ category, dateKey, pending, onSave, initial }: {
  initial?: CareRecordInput;
  category: AddableCategory;
  dateKey: string;
  pending: boolean;
  onSave: (input: CareRecordInput) => void;
}) {
  const [feeding, setFeeding] = useState<FeedingOption>(() => initial?.category === "수유" && feedingOptions.includes(initial.selection as FeedingOption) ? initial.selection as FeedingOption : "분유");
  const [values, setValues] = useState(() => {
    const defaults = { 분유: "160", 모유: "15", 이유식: "80", 체온: "36.5" };
    if (initial && initial.category !== "수면") {
      const key = initial.category === "체온" ? "체온" : initial.selection;
      if (key in defaults && initial.value) defaults[key as keyof typeof defaults] = initial.value.replace(/[^\d.]/g, "");
    }
    return defaults;
  });
  const [at, setAt] = useState(() => {
    if (initial) return initial.category === "수면" ? new Date(initial.end) : new Date(initial.date);
    const time = new Date();
    const date = parseRecordDate(dateKey) ?? time;
    date.setHours(time.getHours(), time.getMinutes(), 0, 0);
    return date;
  });
  const [start, setStart] = useState(() => initial?.category === "수면" ? new Date(initial.start) : new Date(at.getTime() - 60 * 60 * 1000));
  const [picker, setPicker] = useState<"at" | "start" | null>(null);
  const [error, setError] = useState("");
  const duration = Math.round((at.getTime() - start.getTime()) / 60000);
  const durationLabel = duration > 0 ? [Math.floor(duration / 60) ? `${Math.floor(duration / 60)}시간` : "", duration % 60 ? `${duration % 60}분` : ""].filter(Boolean).join(" ") : "—";
  const mode = category === "체온" ? "체온" : feeding;

  function dateField(label: string, field: "at" | "start") {
    return <div className="record-date-row"><strong>{label}</strong><button type="button" onClick={() => setPicker(field)}>
      {dateTimeLabel(field === "start" ? start : at)} <img src="/record-assets/chevron.svg" alt="" />
    </button></div>;
  }

  return <form className="record-editor" onSubmit={event => {
    event.preventDefault();
    if (pending) return;
    if (category === "수면" && duration <= 0) { setError("종료 날짜와 시간은 시작보다 늦어야 해요."); return; }
    setError("");
    const fields = new FormData(event.currentTarget);
    const memo = String(fields.get("memo") ?? "").trim();
    if (category === "수면") {
      onSave({ category, start, end: at, memo });
    } else if (category === "수유" && mode === "기타") {
      const food = String(fields.get("food") ?? "").trim();
      if (!food) { setError("먹인 내용을 입력해주세요."); return; }
      const amount = String(fields.get("amount") ?? "").trim();
      onSave({ category, date: at, selection: feeding, value: "", memo: [food, amount, memo].filter(Boolean).join(" · ") });
    } else if (mode !== "기타") {
      onSave({
        category, date: at, selection: category === "수유" ? feeding : "측정 체온",
        value: `${values[mode]}${quantitySettings[mode].unit}`, memo,
      });
    }
  }}>
    <section className="record-editor-card record-editor-value">
      {category === "수유" && <div className="record-feeding-options" aria-label="수유 종류">
        {feedingOptions.map(item => <button type="button" key={item} aria-pressed={feeding === item} onClick={() => setFeeding(item)}>{item}</button>)}
      </div>}
      {category === "수면" ? <>
        <div className="record-sleep-duration"><small>총 수면 시간</small><strong>{durationLabel}</strong></div>
        {dateField("시작 날짜 · 시간", "start")}{dateField("종료 날짜 · 시간", "at")}
      </> : mode === "기타" ? <div className="record-other-food">
        <label>먹인 내용<input name="food" defaultValue={initial?.category === "수유" && initial.selection === "기타" ? initial.memo.split(" · ")[0] : ""} required placeholder="예: 물, 보리차" /></label>
        <label>양 (선택)<input name="amount" placeholder="양을 아는 경우에만 입력" /></label>
      </div> : <Quantity mode={mode} value={values[mode]} onChange={value => setValues(previous => ({ ...previous, [mode]: value }))} />}
    </section>
    <section className="record-editor-card record-editor-memo">
      {category !== "수면" && dateField("날짜 · 시간", "at")}
      <label>메모 (선택)<textarea name="memo" defaultValue={initial?.category === "수유" && initial.selection === "기타" ? initial.memo.split(" · ").slice(1).join(" · ") : initial?.memo} placeholder="특이사항을 입력해 주세요" rows={category === "수면" ? 4 : 2} /></label>
    </section>
    {error && error !== ACTION_DENIED_MESSAGE && <p role="alert" className="record-save-error">{error}</p>}
    <button type="submit" className="babi-primary record-editor-save" disabled={pending}>{pending ? "저장 중…" : "저장하기"}</button>
    {picker && <DateTimeSheet value={picker === "start" ? start : at} withTime title="날짜 · 시간 선택" onClose={() => setPicker(null)}
      onSelect={value => { if (picker === "start") setStart(value); else setAt(value); setPicker(null); }} />}
  </form>;
}
