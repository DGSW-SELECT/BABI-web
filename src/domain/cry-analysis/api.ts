export type CryPrediction = { label: string; score: number };
import { ACTION_DENIED_MESSAGE } from '../../global/api/sessionClient';
export type CryAnalysisResult = { isCry: false; predictions: [] } | { isCry: true; predictions: CryPrediction[] };

export async function analyzeCry(audio: Blob, signal: AbortSignal): Promise<CryAnalysisResult> {
  if (!audio.size) throw new Error("녹음된 소리가 없어요. 다시 녹음해주세요.");
  const extension = { "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/wav": "wav" }[
    audio.type.split(";")[0] as "audio/mp4" | "audio/ogg" | "audio/wav"
  ] ?? "webm";
  const body = new FormData();
  body.append("file", audio, `cry.${extension}`);
  const response = await fetch("https://ai-babi.prot.kr/api/predict", { method: "POST", body, signal });
  if (response.status === 403) throw new Error(ACTION_DENIED_MESSAGE);
  if (response.status === 503) throw new Error("분석 요청이 많아요. 잠시 후 다시 시도해주세요.");
  if (response.status === 429) throw new Error("요청이 너무 많아요. 잠시 후 다시 시도해주세요.");
  if (!response.ok) throw new Error(`울음소리를 분석하지 못했어요. (${response.status})`);
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== "object" || !("is_cry" in payload) || typeof payload.is_cry !== "boolean") {
    throw new Error("울음 감지 결과를 확인하지 못했어요. 다시 시도해주세요.");
  }
  if (!payload.is_cry) return { isCry: false, predictions: [] };
  const data = "predictions" in payload ? payload.predictions : null;
  if (!Array.isArray(data) || !data.length || !data.every((item) =>
    typeof item?.label === "string" && Number.isFinite(item.score) && item.score >= 0 && item.score <= 1
  )) {
    throw new Error("울음 분석 결과를 읽지 못했어요.");
  }
  return { isCry: true, predictions: [...data].sort((left, right) => right.score - left.score) };
}
