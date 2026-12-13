import MicIcon from "../../shared/components/MicIcon";
import { useState, useCallback } from "react";
import { useNavigate } from "react-router";
import { useSession } from "../auth/useSession";
import useRecorder from "../../shared/utils/useRecorder";
import { parseVoiceRecord, saveVoiceRecord } from "./api";
import CareSkeleton from "../../shared/components/CareSkeleton";
import type { ParsedVoiceRecord } from "./types";
import useLiveVoiceTranscript from "./useLiveVoiceTranscript";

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
    setToast(null);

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
      await saveVoiceRecord(parsed, babyId);
      setStep("done");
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

  function showSavedRecords() {
    if (onGoRecords) {
      onGoRecords();
      return;
    }
    navigate("/care-record");
  }

  const showMic = step === "idle" || step === "recording";

  if (!showMic) {
    return (
      <main className="babi-voice-shell flex h-full min-h-0 flex-col overflow-hidden bg-[#f7f8f9] text-[#101010]">
        <section
          aria-label="음성 육아 기록"
          aria-busy={step === "analyzing" || isSaving}
          className={`babi-screen babi-screen--voice babi-screen--voice-${step}`}
        >
          {step === "analyzing" && (
            <div className="flex w-full flex-col items-center gap-10 pt-[60px]">
              <img
                src="/ai-report-mascot.svg"
                alt="BABI 코끼리 캐릭터"
                className="h-auto w-[180px] shrink-0"
              />

              <h2 className="babi-voice-title">
                <span>기록을 정리하고 있어요...</span>
              </h2>
            </div>
          )}

          {step === "confirm" && parsed && (
            <>
              <div className="babi-voice-confirm-content">
                <div className="babi-note">
                  <svg className="babi-note__clip" width="28" height="80" viewBox="0 0 32 80" fill="none" stroke="#285b9a" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                    <path d="M26 30V12a10 10 0 0 0-20 0v50a8 8 0 0 0 16 0V25a5 5 0 0 0-10 0v31" />
                  </svg>
                  <p className="babi-note__text" tabIndex={0}>
                    {`“${parsed.transcript.trim()}”`}
                  </p>
                  <Mascot size={56} className="babi-note__mascot" />
                </div>
                <h2>이 내용이 맞나요?</h2>
              </div>
              <div className="babi-voice-actions">
                {apiError && <p className="babi-error" role="alert">{apiError}</p>}
                <button type="button" className="babi-btn babi-btn--dark" onClick={onSave} disabled={isSaving}>{isSaving ? "저장 중…" : "저장하기"}</button>
                <button type="button" className="babi-btn babi-btn--grey" onClick={() => setStep("idle")} disabled={isSaving}>다시 녹음하기</button>
              </div>
            </>
          )}

          {step === "done" && (
            <>
              <div className="babi-voice-result-content">
                <div className="babi-voice-result-mascot"><Mascot /></div>
                <h2>기록이 정상적으로<br />저장되었어요!</h2>
              </div>
              <div className="babi-voice-actions">
                <button type="button" className="babi-btn babi-btn--dark" onClick={showSavedRecords}>기록 확인하러가기</button>
                <button type="button" className="babi-btn babi-btn--grey" onClick={() => setStep("idle")}>이전 페이지로가기</button>
              </div>
            </>
          )}
        </section>
      </main>
    );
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
