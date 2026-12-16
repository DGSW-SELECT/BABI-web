import { ApiError, request } from "../../global/api/sessionClient";
import type { CareRecord, CareRecordInput, Category } from "./care-record-data";
import { formatRecordDate, recordDateKey } from "./record-date";

export { recordDateKey } from "./record-date";

const types = { 수유: "FEEDING", 수면: "SLEEP", 체온: "TEMPERATURE", 울음: "CRY" } as const;
const display = {
  FEEDING: ["수유", "feed"],
  SLEEP: ["수면", "sleep"],
  TEMPERATURE: ["체온", "temperature"],
  CRY: ["울음", "cry"],
  DIAPER: ["기저귀", "diaper"],
} as const;

type ServerRecord = {
  recordId: number;
  babyId: number;
  authorMemberId: number;
  authorNickname?: string;
  recordType: keyof typeof display;
  occurredAt: string;
  sleepEndAt?: string | null;
  feedingType?: string | null;
  amountMl?: number | null;
  temperatureCelsius?: number;
  cryType?: string | null;
  note?: string;
};

function recordDetails(item: ServerRecord) {
  const note = item.note ?? "";
  if (item.recordType === "CRY" && item.cryType) {
    return { value: ({ hungry: "배고픔", discomfort: "불편함", tired: "피곤함", belly_pain: "배 불편함", burping: "트림" } as Record<string, string>)[item.cryType.toLowerCase()] ?? item.cryType, note };
  }
  const [selection, detail, ...rest] = note.split(" · ");
  const remaining = rest.join(" · ");
  if (item.recordType === "FEEDING") {
    if (item.amountMl != null) return { value: `${item.amountMl}mL`, note };
    if ((selection === "모유" && /^\d+\s*분$/.test(detail)) ||
        (selection === "이유식" && /^\d+\s*g$/.test(detail)) ||
        (selection === "기타" && detail)) {
      return { value: detail, note: [selection, remaining].filter(Boolean).join(" · ") };
    }
  }
  if (item.recordType === "SLEEP") {
    const minutes = item.sleepEndAt
      ? Math.round((Date.parse(item.sleepEndAt) - Date.parse(item.occurredAt)) / 60000)
      : NaN;
    if (minutes > 0) {
      const hours = Math.floor(minutes / 60);
      const remainder = minutes % 60;
      return { value: [hours ? `${hours}시간` : "", remainder ? `${remainder}분` : ""].filter(Boolean).join(" "), note };
    }
    if (selection === "수면" && detail && /^(?:\d+시간(?: \d+분)?|\d+분)$/.test(detail)) {
      return { value: detail, note: remaining };
    }
  }
  return { value: item.temperatureCelsius != null ? `${item.temperatureCelsius}°C` : "", note };
}

export async function hasOlderCareRecords(babyId: number, before: string, signal: AbortSignal) {
  try {
    return await request<boolean>(`/api/v1/babies/${babyId}/records/has-older?${new URLSearchParams({ before })}`, { signal });
  } catch (error) {
    // Older deployments do not yet expose the endpoint; keep records accessible.
    if (error instanceof ApiError && error.status === 404) return true;
    throw error;
  }
}

export async function listCareRecords(babyId: number, date: string, signal: AbortSignal) {
  const records: CareRecord[] = [];
  const path = `/api/v1/babies/${babyId}/records`;
  for (let page = 0; ; page += 1) {
    const result = await request<{ records: ServerRecord[]; hasNext: boolean }>(
      `${path}?${new URLSearchParams({ date, page: String(page) })}`, { signal },
    );
    for (const item of result.records) {
      const style = display[item.recordType];
      if (!style || item.recordType === "DIAPER") continue;
      const [category, icon] = style;
      const occurredAt = new Date(item.occurredAt);
      if (recordDateKey(occurredAt) !== date) continue;
      records.push({
        id: String(item.recordId), babyId: item.babyId,
        authorId: String(item.authorMemberId), authorName: item.authorNickname,
        createdAt: item.occurredAt, date: formatRecordDate(occurredAt),
        category: category as Category, title: category, icon,
        time: occurredAt.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" }),
        ...recordDetails(item),
        editInput: toEditInput(item), hasAmount: item.amountMl != null,
      });
    }
    if (!result.hasNext) return records;
  }
}

function toEditInput(item: ServerRecord): CareRecordInput | undefined {
  const date = new Date(item.occurredAt);
  if (item.recordType === "SLEEP") {
    if (!item.sleepEndAt) return undefined;
    return { category: "수면", start: date, end: new Date(item.sleepEndAt), memo: item.note ?? "" };
  }
  if (item.recordType === "TEMPERATURE" && item.temperatureCelsius != null) {
    const note = item.note ?? "";
    return { category: "체온", date, selection: "측정 체온", value: String(item.temperatureCelsius), memo: note.startsWith("측정 체온 · ") ? note.slice(8) : note === "측정 체온" ? "" : note };
  }
  if (item.recordType === "FEEDING") {
    const selection = ({ FORMULA: "분유", BREAST_MILK: "모유", BABY_FOOD: "이유식", OTHER: "기타" } as Record<string, string>)[item.feedingType ?? ""] ?? "기타";
    const parts = (item.note ?? "").split(" · ");
    if (parts[0] === selection) parts.shift();
    const value = item.amountMl != null ? `${item.amountMl}mL` : selection === "모유" || selection === "이유식" ? parts.shift() ?? "" : "";
    return { category: "수유", date, selection, value, memo: parts.join(" · ") };
  }
  return undefined;
}

function recordTimestamp(date: Date) {
  return `${recordDateKey(date)}T${date.toTimeString().slice(0, 8)}`;
}

function recordBody(input: CareRecordInput) {
  const { category, memo } = input;
  const occurredAt = recordTimestamp(input.category === "수면" ? input.start : input.date);
  const body: Record<string, string | number> = { recordType: types[category], occurredAt };
  if (input.category === "수면") {
    if (!(input.end.getTime() > input.start.getTime())) throw new Error("종료 날짜와 시간은 시작보다 늦어야 해요.");
    body.sleepEndAt = recordTimestamp(input.end);
    body.note = memo;
  } else {
    const { selection, value } = input;
    if (input.category === "수유") {
      const amount = value.match(/^(\d+)\s*(?:ml)?$/i);
      if (selection === "분유" && (!amount || Number(amount[1]) <= 0)) throw new Error("분유량을 mL 단위로 입력해주세요.");
      if (amount && Number(amount[1]) > 0) body.amountMl = Number(amount[1]);
      body.feedingType = ({ 분유: "FORMULA", 모유: "BREAST_MILK", 이유식: "BABY_FOOD" } as Record<string, string>)[selection] ?? "OTHER";
    }
    if (input.category === "체온") {
      const match = value.match(/^(\d+(?:\.\d+)?)\s*(?:도|°C)?$/i);
      const temperature = Number(match?.[1]);
      if (!match || temperature < 30 || temperature > 45) throw new Error("체온은 30~45°C 사이로 입력해주세요.");
      body.temperatureCelsius = temperature;
    }
    body.note = [selection, category === "울음" || (category === "수유" && body.amountMl == null) ? value : "", memo].filter(Boolean).join(" · ");
  }
  return body;
}

export async function createCareRecord(babyId: number, input: CareRecordInput) {
  await request<ServerRecord>(`/api/v1/babies/${babyId}/records`, {
    method: "POST", body: JSON.stringify(recordBody(input)), retryAuth: false,
  });
}

const paths = { 수유: "feedings", 수면: "sleeps", 체온: "temperatures" } as const;
export async function updateCareRecord(babyId: number, record: CareRecord, input: CareRecordInput) {
  if (input.category === "울음") throw new Error("수정할 수 없는 기록이에요.");
  const body = recordBody(input);
  delete body.recordType;
  if (input.category === "수유" && record.hasAmount && body.amountMl == null) {
    throw new Error("기존 수유량은 삭제할 수 없어 분유 기록으로만 수정할 수 있어요.");
  }
  await request(`/api/v1/babies/${babyId}/${paths[input.category]}/${record.id}`, { method: "PATCH", body: JSON.stringify(body), retryAuth: false });
}
export async function deleteCareRecord(babyId: number, record: CareRecord) {
  if (record.category === "울음") throw new Error("삭제할 수 없는 기록이에요.");
  await request(`/api/v1/babies/${babyId}/${paths[record.category]}/${record.id}`, { method: "DELETE", retryAuth: false });
}
