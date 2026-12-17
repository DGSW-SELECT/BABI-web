import { ACTION_DENIED_MESSAGE } from '../../global/api/sessionClient'
import MicIcon from "../../shared/components/MicIcon";
import "./voice-home.css";
import { useState, useCallback, useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { recordDateKey } from "../care-record/record-date";
import useRecorder from "../../shared/utils/useRecorder";
import { parseVoiceRecord, saveVoiceRecord } from "./api";
import { classifyEditedTranscript } from "./classifyEditedTranscript";
import CareToast from "../../shared/components/CareToast";
import type { ParsedVoiceRecord } from "./types";
import useLiveVoiceTranscript from "./useLiveVoiceTranscript";
import useNativeLiveTranscript, { usesNativeCaption } from "./useNativeLiveTranscript";

type VoiceToast = { message: string; retry?: boolean };

type Step = "idle" | "recording" | "analyzing" | "confirm";

const itemLabels: Record<string, readonly [string, string?]> = {
  sleep: ["수면", "sleep"],
  feeding: ["수유", "feed"],
  temperature: ["체온", "temperature"],
  cry: ["울음", "cry"],
  diaper: ["기저귀"],
};

export default function VoiceRecordView({ babyId }: { babyId: number | null }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [toast, setToast] = useState<VoiceToast | null>(() =>
    typeof location.state?.careToast === "string" ? { message: location.state.careToast } : null
  );
  const [draft, setDraft] = useState<string | null>(null);
  const editing = draft !== null;
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState<Step>("idle");
  const [parsed, setParsed] = useState<ParsedVoiceRecord | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [showPreparing, setShowPreparing] = useState(false);

  useEffect(() => {
    if (babyId !== null) return;
    const timer = window.setTimeout(() => setShowPreparing(true), 500);
    return () => window.clearTimeout(timer);
  }, [babyId]);

  const browserCaption = useLiveVoiceTranscript();
  const nativeCaption = useNativeLiveTranscript();
  const useNative = usesNativeCaption();
  const { transcript: liveTranscript, prepare, startListening, stopListening } = useNative ? nativeCaption : browserCaption;
  const captionMessage = useNative ? nativeCaption.captionMessage : "";

  const handleStop = useCallback(async (blob: Blob) => {
    stopListening();
    setStep("analyzing");

    try {
      if (babyId === null) throw new Error("아기 정보를 불러오는 중이에요.");
      const record = await parseVoiceRecord(blob, babyId);
      if (!record.transcript?.trim() || !record.items?.length) {
        setParsed(null);
        setToast({ message: "육아 기록을 찾지 못했어요. 다시 말해주세요.", retry: true });
        setStep("idle");
        return;
      }
      setParsed(record);
      setStep("confirm");
    } catch (e) {
      setApiError(
        e instanceof Error
          ? e.message
          : "문제가 생겼어요. 다시 시도해주세요."
      );
      setStep("idle");
    }
  }, [babyId, stopListening]);

  const { start, stop, error } = useRecorder({
    onBeforeStart: prepare,
    onAudioTrack: startListening,
    onStop: handleStop,
    onError: () => {
      stopListening();
      setStep("idle");
    },
    maxMs: 30000,
  });

  const onMic = async () => {
    if (babyId === null) return;
    setApiError(null);
    setToast(null);

    if (step === "recording") {
      stopListening();
      stop();
      return;
    }
    if (await start()) setStep("recording");
  };

  const onSave = async () => {
    if (!parsed?.items.length || editing || saving || babyId === null) return;
    setSaving(true);
    setApiError(null);

    try {
      const saved = await saveVoiceRecord(parsed, babyId);
      const occurredAt = saved.careRecords[0]?.occurredAt;
      const date = occurredAt ? new Date(occurredAt) : new Date();
      const key = recordDateKey(Number.isNaN(date.getTime()) ? new Date() : date);
      const label = parsed.items.length === 1 ? itemLabels[parsed.items[0].type.toLowerCase()]?.[0] : undefined;
      navigate(`/care-record?date=${key}`, { state: { careToast: `${label ?? "육아"} 기록이 저장되었어요!` } });
    } catch (e) {
      setApiError(
        e instanceof Error
          ? e.message
          : "문제가 생겼어요. 다시 시도해주세요."
      );
    } finally {
      setSaving(false);
    }
  };

  function editTranscript() {
    if (!parsed) return;
    if (draft === null) {
      setApiError(null);
      setDraft(parsed.transcript);
      return;
    }

    const transcript = draft.trim();
    const items = transcript === parsed.transcript.trim() ? parsed.items : classifyEditedTranscript(transcript);
    if (!items.length) {
      setToast({ message: "육아 기록을 찾지 못했어요. 내용을 다시 입력해주세요.", retry: true });
      return;
    }

    setToast(null);
    setParsed({ ...parsed, transcript, items });
    setApiError(null);
    setDraft(null);
  }

  const notification = (apiError === ACTION_DENIED_MESSAGE ? null : apiError) || (step === "idle" ? error : null) || toast?.message;
  const tone = apiError || error || toast?.retry ? "error" : "success";
  const showMic = step === "idle" || step === "recording";
  const firstItem = parsed?.items[0];
  const icon = firstItem && itemLabels[firstItem.type.toLowerCase()]?.[1];

  if (!showMic) {
    return <section className="care-view care-view--voice-result relative" aria-label="음성 육아 기록" aria-busy={step === "analyzing" || saving}>
      {step === "confirm" && !saving && notification && <CareToast key={notification} message={notification} tone={tone} />}
      {step === "analyzing" ? <div className="voice-analysis-loading" role="status">
        <span className="voice-analysis-spinner" aria-hidden="true" />
        <p>음성을 분석하고 있어요</p>
      </div> : parsed && <>
        <h1>이 내용이 맞나요?</h1>
        <div className="care-card care-card--voice">
          <div className="care-item-preview">
            {icon && <img src={`/record-assets/${icon}-3d.png`} alt="" />}
            <span>{parsed.items.length ? parsed.items.map(item => itemLabels[item.type.toLowerCase()]?.[0] ?? item.type).join(" · ") : "음성 기록"}</span>
          </div>
          {editing
            ? <label>음성 기록<textarea value={draft} onChange={event => setDraft(event.target.value)} /></label>
            : <p>{parsed.transcript}</p>}
        </div>
        <div className="care-actions">
          <button className="care-primary" disabled={saving || editing || !parsed.transcript.trim() || parsed.items.some(item => !item.label.trim())} onClick={onSave}>{saving ? "저장 중…" : "저장하기"}</button>
          <div className="care-action-pair">
            <button disabled={saving} onClick={editTranscript}>{editing ? "수정 완료" : "직접 수정하기"}</button>
            <button disabled={saving} onClick={() => { setDraft(null); setApiError(null); setToast(null); setStep("idle"); }}>다시 녹음하기</button>
          </div>
        </div>
      </>}
    </section>;
  }

  const capacitor = (window as Window & { Capacitor?: { getPlatform?: () => string } }).Capacitor;
  const isIosIdle = step === "idle" && capacitor?.getPlatform?.() === "ios";

  return (
    <section
      aria-label="음성 육아 기록"
      aria-busy={babyId === null}
      data-ios-voice-idle={isIosIdle || undefined}
      className={`babi-screen babi-screen--voice babi-screen--voice-home babi-screen--voice-${step}`}
    >
      {step === "recording"
        ? <CareToast key="recording" message="듣는 중…" persistent />
        : notification && <CareToast key={notification} message={notification} tone={tone} />}
      {step === "idle" && (
        <div className="voice-home-intro">
          <h1>음성 기록을 시작해요</h1>
          <p>바쁜 육아 중에도 빠르고 편하게 기록해요!</p>
          <div className="voice-home-example">
            <img src="/redesign/babi-wave.png" alt="" />
            <ul aria-label="음성 기록 예시">
              <li>🍼 방금 분유 160ml 먹었어</li>
              <li>💤 2시부터 낮잠 자는 중이야</li>
            </ul>
          </div>
        </div>
      )}

      {step === "recording" && (liveTranscript || captionMessage) && (
        <p className="babi-voice-caption" aria-live="polite"><span>{liveTranscript ? `“${liveTranscript}”` : captionMessage}</span></p>
      )}

      {showMic && (
        <div className="babi-voice-controls">
          <button
            type="button"
            className={`babi-voice-mic ${
              step === "recording" ? "is-recording" : ""
            }`}
            onClick={onMic}
            disabled={babyId === null}
            aria-label={
              step === "recording" ? "녹음 종료" : "음성 녹음"
            }
            aria-pressed={step === "recording"}
          >
            <MicIcon />
          </button>
          <p className="babi-voice-hint" role="status">{babyId === null ? (showPreparing ? "준비 중…" : " ") : "눌러서 말하기"}</p>
        </div>
      )}
    </section>
  );
}
