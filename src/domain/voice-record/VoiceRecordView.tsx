import MicIcon from "../../shared/components/MicIcon";
import "./voice-home.css";
import { useState, useCallback, useEffect } from "react";
import { useLocation } from "react-router";
import useRecorder from "../../shared/utils/useRecorder";
import { parseVoiceRecord, saveVoiceRecord } from "./api";
import CareSkeleton from "../../shared/components/CareSkeleton";
import type { ParsedVoiceRecord } from "./types";

type Step = "idle" | "recording" | "analyzing" | "confirm";

const itemLabels = {
  sleep: ["수면", "sleep"],
  feeding: ["수유", "feed"],
  temperature: ["체온", "temperature"],
  cry: ["울음", "cry"],
} as const;

export default function VoiceRecordView() {
  const location = useLocation();
  const [toast, setToast] = useState<string | null>(() => location.state?.careToast ?? null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);
  const [step, setStep] = useState<Step>("idle");
  const [parsed, setParsed] = useState<ParsedVoiceRecord | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const handleStop = useCallback(async (blob: Blob) => {
    setStep("analyzing");

    try {
      setParsed(await parseVoiceRecord(blob));
      setStep("confirm");
    } catch (e) {
      setApiError(
        e instanceof Error
          ? e.message
          : "문제가 생겼어요. 다시 시도해주세요."
      );
      setStep("idle");
    }
  }, []);

  const { start, stop, error } = useRecorder({
    onStop: handleStop,
    onError: () => setStep("idle"),
    maxMs: 30000,
  });

  const onMic = async () => {
    setApiError(null);
    setToast(null);

    if (step === "recording") return stop();
    if (await start()) setStep("recording");
  };

  const onSave = async () => {
    if (!parsed || saving) return;
    setSaving(true);
    setApiError(null);

    try {
      const response = await saveVoiceRecord(parsed);
      if (!response.ok) throw new Error("기록을 저장하지 못했어요.");
      setToast(parsed.items.length === 1
        ? `${itemLabels[parsed.items[0].type][0]} 기록이 저장되었어요!`
        : "육아 기록이 저장되었어요!");
      setEditing(false);
      setStep("idle");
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

  const showMic = step === "idle" || step === "recording";

  if (!showMic) {
    return <section className="care-view" aria-label="음성 육아 기록" aria-busy={step === "analyzing" || saving}>
      {step === "analyzing" || saving ? <CareSkeleton /> : parsed && <>
        <h1>이 내용이 맞나요?</h1>
        <div className="care-card care-card--voice">
          <div className="care-item-preview">
            <img src={`/record-assets/${parsed.items[0] ? itemLabels[parsed.items[0].type][1] : "sleep"}.svg`} alt="" />
            <span>{parsed.items.length ? parsed.items.map(item => itemLabels[item.type][0]).join(" · ") : "음성 기록"}</span>
          </div>
          {editing ? <>
            <label>음성 기록<textarea value={parsed.transcript} onChange={event => setParsed({ ...parsed, transcript: event.target.value })} /></label>
            {parsed.items.map((item, index) => <label key={index}>{itemLabels[item.type][0]}
              <input value={item.label} onChange={event => setParsed({ ...parsed, items: parsed.items.map((entry, position) => position === index ? { ...entry, label: event.target.value } : entry) })} />
            </label>)}
          </> : <p>{parsed.transcript}</p>}
        </div>
        <div className="care-actions">
          {apiError && <p className="babi-error" role="alert">{apiError}</p>}
          <button className="care-primary" disabled={!parsed.transcript.trim() || parsed.items.some(item => !item.label.trim())} onClick={onSave}>저장하기</button>
          <div className="care-action-pair">
            <button onClick={() => setEditing(!editing)}>{editing ? "수정 완료" : "직접 수정하기"}</button>
            <button onClick={() => { setEditing(false); setApiError(null); setStep("idle"); }}>다시 녹음하기</button>
          </div>
        </div>
      </>}
    </section>;
  }

  return (
    <section
      aria-label="음성 육아 기록"
      aria-busy={false}
      className={`babi-screen babi-screen--voice babi-screen--voice-home babi-screen--voice-${step}`}
    >
      {toast && step === "idle" && <div className="care-toast" role="status"><span aria-hidden="true">✓</span>{toast}</div>}
      {(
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

      {showMic && (
        <div className="babi-voice-controls">
          <button
            type="button"
            className={`babi-voice-mic ${
              step === "recording" ? "is-recording" : ""
            }`}
            onClick={onMic}
            aria-label={
              step === "recording" ? "녹음 종료" : "음성 녹음"
            }
            aria-pressed={step === "recording"}
            aria-describedby="voice-record-hint"
          >
            <MicIcon />
          </button>

          <p
            id="voice-record-hint"
            className={`babi-voice-hint ${
              apiError || error
                ? "babi-voice-hint--error"
                : ""
            }`}
            role={apiError || error ? "alert" : "status"}
          >
            {apiError ||
              error ||
              (step === "recording"
                ? "듣는 중…"
                : "눌러서 말하기")}
          </p>
        </div>
      )}
    </section>
  );
}
