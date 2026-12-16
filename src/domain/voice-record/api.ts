import { request } from "../../global/api/sessionClient";
type CareRecordResponse = { occurredAt?: string };
import type { ParsedVoiceItem, ParsedVoiceRecord } from "./types";

export type VoiceInput = {
  voiceInputId: number; babyId: number; familyMemberId: number; transcript: string;
  sttStatus: string; createdAt: string; updatedAt: string;
};

export function transcribeVoice(audio: Blob, babyId: number) {
  assertBabyId(babyId);
  if (!audio.size) throw new Error("녹음된 음성이 없어요. 다시 녹음해주세요.");
  const mime = audio.type.split(";")[0];
  const extension = mime === "audio/mp4" ? "m4a" : mime === "audio/ogg" ? "ogg" : mime === "audio/wav" ? "wav" : "webm";
  const body = new FormData();
  body.append("audio", audio, `voice.${extension}`);
  return request<{ transcript: string }>(`/api/v1/babies/${babyId}/voice-records/stt`, { method: "POST", body });
}

export function createVoiceInput(babyId: number, transcript: string) {
  assertBabyId(babyId);
  return request<VoiceInput>(`/api/v1/babies/${babyId}/voice-records`, { method: "POST", body: JSON.stringify({ transcript }), retryAuth: false });
}

export function getVoiceInput(babyId: number, voiceInputId: number, signal?: AbortSignal) {
  assertBabyId(babyId);
  return request<VoiceInput>(`/api/v1/babies/${babyId}/voice-records/${voiceInputId}`, { signal });
}

export function updateVoiceInput(babyId: number, voiceInputId: number, transcript: string) {
  assertBabyId(babyId);
  return request<VoiceInput>(`/api/v1/babies/${babyId}/voice-records/${voiceInputId}`, { method: "PATCH", body: JSON.stringify({ transcript }), retryAuth: false });
}

function assertBabyId(babyId: number) {
  if (!Number.isSafeInteger(babyId) || babyId <= 0) {
    throw new Error("아기 정보를 불러온 뒤 다시 시도해주세요.");
  }
}

function unwrapResponse(body: unknown) {
  if (body && typeof body === "object" && "success" in body && body.success === true && "data" in body) {
    return body.data;
  }
  return body;
}

function isParsedItem(item: unknown): item is ParsedVoiceItem {
  return !!item && typeof item === "object"
    && "type" in item && typeof item.type === "string"
    && "label" in item && typeof item.label === "string";
}

/** POST /api/voice-records/parse: 녹음 파일을 분석해 육아 기록 초안을 받는다. */
export async function parseVoiceRecord(audio: Blob, babyId: number): Promise<ParsedVoiceRecord> {
  assertBabyId(babyId);
  if (audio.size === 0) throw new Error("녹음된 음성이 없어요. 다시 녹음해주세요.");
  const mimeType = audio.type.split(";")[0];
  const extension = mimeType === "audio/mp4" ? "m4a"
    : mimeType === "audio/ogg" ? "ogg"
    : mimeType === "audio/wav" ? "wav" : "webm";
  const form = new FormData();
  form.append("audio", audio, `voice.${extension}`);
  const parsed = unwrapResponse(await request<unknown>(`/api/voice-records/parse?babyId=${babyId}`, {
    method: "POST",
    body: form,
    responseFormat: "raw",
  })) as Partial<ParsedVoiceRecord> | null;
  if (typeof parsed?.transcript !== "string" || !Array.isArray(parsed.items) || !parsed.items.every(isParsedItem)) {
    throw new Error("서버의 음성 분석 결과를 읽지 못했어요. 다시 녹음해주세요.");
  }
  return {
    transcript: parsed.transcript,
    items: parsed.items,
    parsedAt: typeof parsed.parsedAt === "string" ? parsed.parsedAt : undefined,
  };
}

/** POST /api/voice-records: 사용자가 확인한 초안을 서버 육아 기록으로 저장한다. */
export async function saveVoiceRecord(
  parsed: ParsedVoiceRecord,
  babyId: number,
) {
  assertBabyId(babyId);
  const saved = unwrapResponse(await request<unknown>(
    `/api/voice-records?babyId=${babyId}`,
    {
      method: "POST",
      body: JSON.stringify(parsed),
      responseFormat: "raw",
    },
  )) as { ok?: boolean; voiceInputId?: number; careRecords?: CareRecordResponse[] } | null;
  if (saved?.ok !== true || typeof saved.voiceInputId !== "number" || !Number.isSafeInteger(saved.voiceInputId) || saved.voiceInputId <= 0) {
    throw new Error("서버에서 음성 기록이 저장됐는지 확인하지 못했어요.");
  }
  return { voiceInputId: saved.voiceInputId, careRecords: Array.isArray(saved.careRecords) ? saved.careRecords : [] };
}
