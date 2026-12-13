export const displayDate = (date: Date) => new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric" }).format(date);
export const displayTime = (date: Date) => new Intl.DateTimeFormat("ko-KR", { hour: "numeric", minute: "2-digit" }).format(date);
export const dateTimeLabel = (date: Date) => `${displayDate(date)} · ${displayTime(date)}`;
