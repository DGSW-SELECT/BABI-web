import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import DialogCloseButton from "./DialogCloseButton";
import SheetHandle from "./SheetHandle";
import { recordDateKey } from "../../domain/care-record/record-date";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const range = (size: number) => Array.from({ length: size }, (_, index) => index);
type Props = {
  value: Date;
  title: string;
  withTime?: boolean;
  max?: string;
  onSelect: (date: Date) => void;
  onClose: () => void;
};

export default function DateTimeSheet({ value, title, withTime = false, max, onSelect, onClose }: Props) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(() => new Date(value));
  const [month, setMonth] = useState(() => new Date(value.getFullYear(), value.getMonth(), 1));
  const [showTime, setShowTime] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeAction = useRef<(() => void) | null>(null);
  function finishClose() {
    const action = closeAction.current;
    closeAction.current = null;
    action?.();
  }
  function dismiss(action: () => void) {
    if (closeAction.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      action();
      return;
    }
    closeAction.current = action;
    setClosing(true);
  }
  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(finishClose, 240);
    return () => window.clearTimeout(timer);
  }, [closing]);
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const hour = draft.getHours();
  const days = new Date(year, monthIndex + 1, 0).getDate();

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  function changeTime(field: "period" | "hour" | "minute", value: number) {
    setDraft(previous => {
      const next = new Date(previous);
      const hours = previous.getHours();
      const period = Math.floor(hours / 12);
      next.setHours(
        field === "period" ? value * 12 + hours % 12 : field === "hour" ? period * 12 + value : hours,
        field === "minute" ? value : previous.getMinutes(),
        0,
        0,
      );
      return next;
    });
  }

  return <dialog ref={dialog} className="babi-sheet date-time-sheet" aria-labelledby={id} data-closing={closing}
    onAnimationEnd={event => { if (closing && event.target === event.currentTarget) finishClose(); }}
    onCancel={(event) => { event.preventDefault(); dismiss(onClose); }}
    onClick={(event) => { if (event.target === event.currentTarget) dismiss(onClose); }}>
    <section className="babi-sheet-content">
      <SheetHandle disabled={closing} onDismiss={() => dismiss(onClose)} />
      <header className="babi-sheet-heading">
        <h2 id={id}>{title}</h2>
        <DialogCloseButton title={title} disabled={closing} onClose={() => dismiss(onClose)} />
      </header>
      <div className="date-sheet-month">
        <button type="button" aria-label="이전 달" onClick={() => setMonth(new Date(year, monthIndex - 1, 1))}><Chevron direction="left" /></button>
        <span aria-live="polite">{year}년 {monthIndex + 1}월</span>
        <button type="button" aria-label="다음 달" onClick={() => setMonth(new Date(year, monthIndex + 1, 1))}><Chevron direction="right" /></button>
      </div>
      <div className="date-sheet-grid">
        {weekdays.map(day => <span className="date-sheet-weekday" key={day}>{day}</span>)}
        {range(month.getDay()).map(index => <span key={`space-${index}`} />)}
        {range(days).map(index => {
          const date = new Date(year, monthIndex, index + 1, draft.getHours(), draft.getMinutes());
          const key = recordDateKey(date);
          return <button key={key} type="button" disabled={Boolean(max && key > max)} aria-label={key}
            aria-pressed={key === recordDateKey(draft)} onClick={() => setDraft(date)}>{index + 1}</button>;
        })}
      </div>
      {withTime && <>
        <button className="date-sheet-time" type="button" aria-expanded={showTime} onClick={() => setShowTime(!showTime)}>
          <span>시간</span><strong>{hour < 12 ? "오전" : "오후"} {hour % 12 || 12}시 {draft.getMinutes()}분 <Chevron direction={showTime ? "up" : "down"} /></strong>
        </button>
        {showTime && <div className="date-sheet-controls">
          <TimeColumn label="오전 또는 오후" options={["오전", "오후"]} value={hour >= 12 ? 1 : 0}
            onChange={index => changeTime("period", index)} />
          <TimeColumn label="시" options={range(12).map(h => `${h + 1}시`)} value={(hour + 11) % 12}
            onChange={index => changeTime("hour", (index + 1) % 12)} />
          <TimeColumn label="분" options={range(60).map(m => `${m}분`)} value={draft.getMinutes()}
            onChange={index => changeTime("minute", index)} />
        </div>}
      </>}
      <button type="button" className="babi-primary" disabled={closing} onClick={() => dismiss(() => onSelect(draft))}>선택</button>
    </section>
  </dialog>;
}

function Chevron({ direction }: { direction: "left" | "right" | "up" | "down" }) {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-direction={direction}>
    <path d="m5 7 3 3 3-3" />
  </svg>;
}

function TimeColumn({ label, options, value, onChange }: {
  label: string;
  options: string[];
  value: number;
  onChange: (index: number) => void;
}) {
  const wheel = useRef<HTMLDivElement>(null);
  const initialValue = useRef(value);
  const optionId = useId();

  function scrollToIndex(index: number) {
    const element = wheel.current;
    const rowHeight = element?.firstElementChild?.getBoundingClientRect().height;
    if (element && rowHeight) element.scrollTop = index * rowHeight;
  }

  useLayoutEffect(() => { scrollToIndex(initialValue.current); }, []);

  return <div className="date-sheet-wheel">
    <div ref={wheel} className="date-sheet-time-column" role="listbox" aria-label={label}
      aria-activedescendant={`${optionId}-${value}`} tabIndex={0}
      onScroll={event => {
        const element = event.currentTarget;
        const rowHeight = element.firstElementChild?.getBoundingClientRect().height;
        if (!rowHeight) return;
        const index = Math.min(options.length - 1, Math.max(0, Math.round(element.scrollTop / rowHeight)));
        if (index !== value) onChange(index);
      }}
      onKeyDown={event => {
        const index = { ArrowUp: value - 1, ArrowDown: value + 1, Home: 0, End: options.length - 1 }[event.key];
        if (index === undefined) return;
        event.preventDefault();
        scrollToIndex(Math.min(options.length - 1, Math.max(0, index)));
      }}>
      {options.map((option, index) => <div key={option} id={`${optionId}-${index}`}
        role="option" aria-selected={index === value} onClick={() => scrollToIndex(index)}>{option}</div>)}
    </div>
  </div>;
}
