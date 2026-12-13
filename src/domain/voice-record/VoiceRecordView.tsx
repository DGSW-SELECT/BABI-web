import MicIcon from "../../shared/components/MicIcon";
import { useState, useCallback } from "react";
import { useNavigate } from "react-router";
import { useSession } from "../auth/useSession";
import useRecorder from "../../shared/utils/useRecorder";
import { parseVoiceRecord, saveVoiceRecord } from "./api";
import CareSkeleton from "../../shared/components/CareSkeleton";
import { recordDateKey } from "../care-record/record-date";
import type { ParsedVoiceRecord } from "./types";
import useLiveVoiceTranscript from "./useLiveVoiceTranscript";

const voiceTypeIcons: Record<string, string> = { feeding: "feed", sleep: "sleep", temperature: "temperature", cry: "cry" };
const voiceTypeLabels: Record<string, string> = { feeding: "수유", sleep: "수면", temperature: "체온", cry: "울음", diaper: "기저귀" };

type Step = "idle" | "recording" | "analyzing" | "confirm";

interface Props {
  onGoRecords?: () => void;
  babyId?: number;
}

export default function VoiceRecordView({ onGoRecords, babyId }: Props) {
  const navigate = useNavigate();
  const { userId } = useSession();
  const [step, setStep] = useState<Step>("idle");
  const [parsed, setParsed] = useState<ParsedVoiceRecord | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [draft, setDraft] = useState<ParsedVoiceRecord | null>(null);
  const { transcript, prepare, startListening, stopListening } = useLiveVoiceTranscript();

  const handleStop = useCallback(async (blob: Blob) => {
    stopListening();
    setStep("analyzing");

    try {
      if (babyId === undefined) throw new Error("아기 정보를 불러온 뒤 다시 시도해주세요.");
      const result = await parseVoiceRecord(blob, babyId);
      if (!result.items.length || !result.transcript.trim()) {
        setParsed(null);
        setStep("idle");
        return;
      }
      setParsed(result);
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
    setApiError(null);

    if (step === "recording") {
      stopListening();
      stop();
      return;
    }
    if (userId === null) {
      navigate("/login?next=%2Fvoice-record");
      return;
    }
    if (babyId === undefined) {
      setApiError("아기 정보를 불러온 뒤 다시 시도해주세요.");
      return;
    }
    if (await start()) setStep("recording");
  };

  const onSave = async () => {
    if (!parsed?.items.length || isSaving) return;

    setApiError(null);
    setIsSaving(true);
    try {
      if (babyId === undefined) throw new Error("아기 정보를 불러온 뒤 다시 시도해주세요.");
      const saved = await saveVoiceRecord(parsed, babyId);
      if (onGoRecords) {
        onGoRecords();
        return;
      }
      const savedDate = saved.careRecords[0]?.occurredAt;
      const date = savedDate ? new Date(savedDate) : new Date();
      const key = recordDateKey(Number.isNaN(date.getTime()) ? new Date() : date);
      navigate(`/care-record?date=${key}`, { state: { careToast: "육아 기록이 저장되었어요" } });
    } catch (e) {
      setApiError(
        e instanceof Error
          ? e.message
          : "문제가 생겼어요. 다시 시도해주세요."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const mainType = parsed?.items[0]?.type.toLowerCase();
  const icon = mainType && voiceTypeIcons[mainType];
  const showMic = step === "idle" || step === "recording";

  if (!showMic) {
    return <section className="care-view relative" aria-label="음성 육아 기록" aria-busy={step === "analyzing" || isSaving}>
      {step === "analyzing" ? <CareSkeleton /> : parsed && <>
        <h1>이 내용이 맞나요?</h1>
        <div className="care-card care-card--voice">
          <div className="care-item-preview">
            {icon && <img src={`/record-assets/${icon}-3d.png`} alt="" />}
            {parsed.items.map((item, index) => <span key={index}>{voiceTypeLabels[item.type.toLowerCase()] ?? item.type}</span>)}
          </div>
          {draft ? <>
            <label>음성 기록<textarea value={draft.transcript} onChange={event => setDraft({ ...draft, transcript: event.currentTarget.value })} /></label>
            {draft.items.map((item, index) => <label key={index}>
              {voiceTypeLabels[item.type.toLowerCase()] ?? item.type}
              <input value={item.label} onChange={event => {
                const label = event.currentTarget.value;
                setDraft({ ...draft, items: draft.items.map((entry, itemIndex) => itemIndex === index ? { ...entry, label } : entry) });
              }} />
            </label>)}
          </> : <p>{parsed.transcript}</p>}
        </div>
        {apiError && <p className="babi-error" role="alert">{apiError}</p>}
        <div className="care-actions">
          <button type="button" className="care-primary" disabled={Boolean(draft) || isSaving} onClick={onSave}>{isSaving ? "저장 중…" : "저장하기"}</button>
          <div className="care-action-pair">
            <button type="button" disabled={isSaving || Boolean(draft && (!draft.transcript.trim() || draft.items.some(item => !item.label.trim())))}
              onClick={() => { if (draft) { setParsed(draft); setDraft(null); } else setDraft(parsed); }}>
              {draft ? "수정 완료" : "직접 수정하기"}
            </button>
            <button type="button" disabled={isSaving} onClick={() => { setDraft(null); setApiError(null); setStep("idle"); }}>다시 녹음하기</button>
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
      <div
        role="tablist"
        aria-label="음성 기능 선택"
        className="babi-voice-tabs"
        inert={step === "recording"}
      >
        <button type="button" role="tab" aria-selected={true} className="is-active">
          음성기록
        </button>
        <button type="button" role="tab" aria-selected={false} onClick={() => navigate("/cry-analysis")}>
          울음소리 분석
        </button>
      </div>

      <div className="babi-voice-mascot" style={{ top: "14%" }}>
        <img src="/voice-record-mascot.png" alt="BABI 코끼리 캐릭터" className="babi-mascot" />
      </div>

      {step === "idle" && (
        <h2 className="babi-voice-title">
          <span>반가워요!</span>
          <span>어떤 일이 있나요?</span>
        </h2>
      )}

      {step === "recording" && transcript && (
        <p className="babi-voice-caption">
          <span>{`“${transcript}”`}</span>
        </p>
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
