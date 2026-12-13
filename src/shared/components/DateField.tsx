import { useState } from "react";
import DateTimeSheet from "./DateTimeSheet";
import { dateTimeLabel, displayDate } from "./date-time-labels";
import { parseRecordDate, recordDateKey } from "../../domain/care-record/record-date";

type Props = {
  label: string;
  value: string;
  time?: string;
  max?: string;
  className?: string;
  displayValue?: string;
  hideChevron?: boolean;
  onChange: (date: string, time: string) => void;
};

export default function DateField({ label, value, time, max, className, displayValue, hideChevron = false, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const parsed = parseRecordDate(value);
  const date = parsed ?? new Date();
  if (time) {
    const [hour, minute] = time.split(":").map(Number);
    date.setHours(hour, minute, 0, 0);
  }
  return <>
    <button className={className ?? "mobile-date-field"} type="button" aria-label={label} onClick={() => setOpen(true)}>
      {displayValue ?? (parsed ? time === undefined ? displayDate(date) : dateTimeLabel(date) : "날짜를 선택해 주세요")}
      {!hideChevron && <span aria-hidden="true">⌄</span>}
    </button>
    {open && <DateTimeSheet value={date} title={label} withTime={time !== undefined} max={max} onClose={() => setOpen(false)} onSelect={next => {
      onChange(recordDateKey(next), next.toTimeString().slice(0, 5));
      setOpen(false);
    }} />}
  </>;
}
