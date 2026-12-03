import MicIcon from "../../shared/components/MicIcon";
import { useState, useCallback } from "react";
import useRecorder from "../../shared/utils/useRecorder";
import { useNavigate } from "react-router";
import CareSkeleton from "../../shared/components/CareSkeleton";
import { analyzeCry, saveCryRecord } from "./api";
import type { CryAnalysisResult } from "./types";

type Step = "idle" | "recording" | "analyzing" | "result";

/** AI 울음소리 분석 */
export default function CryAnalysisView() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("idle");
  const [result, setResult] = useState<CryAnalysisResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const handleStop = useCallback(async (blob: Blob) => {
    setStep("analyzing");
    try {
      setResult(await analyzeCry(blob));
      setStep("result");
    } catch (e) {
      setApiError(e instanceof Error ? e.message : "문제가 생겼어요. 다시 시도해주세요.");
      setStep("idle");
    }
  }, []);

  // 짧은 울음소리 분석이므로 5초 후 자동 종료
  const { start, error } = useRecorder({ onStop: handleStop, onError: () => setStep("idle"), maxMs: 5000 });

  const onMic = async () => {
    if (step !== "idle") return;
    setApiError(null);
    if (await start()) setStep("recording");
  };

  const onSave = async () => {
    if (!result || saving) return;
    setSaving(true);
    setApiError(null);
    try {
      const response = await saveCryRecord(result);
      if (!response.ok) throw new Error("울음 기록을 저장하지 못했어요.");
      try {
      const saved = JSON.parse(localStorage.getItem("babi-cry-records") ?? "[]") as Array<{ label: string; savedAt: string }>;
      localStorage.setItem("babi-cry-records", JSON.stringify([{ label: result.top.title, savedAt: new Date().toISOString() }, ...saved]));
      } catch {
        // Server save has already succeeded.
      }
      navigate("/voice-record", { state: { careToast: "울음 기록이 저장되었어요!" } });
    } catch (e) {
      setApiError(e instanceof Error ? e.message : "문제가 생겼어요. 다시 시도해주세요.");
    } finally {
      setSaving(false);
    }
  };

  if (step === "analyzing" || saving) {
    return <section className="care-view" aria-label="울음 분석 결과" aria-busy="true"><CareSkeleton result /></section>;
  }

  if (step === "result" && result) {
    const selected = result.scores.reduce<(typeof result.scores)[number] | undefined>(
      (highest, score) => !highest || score.value > highest.value ? score : highest, undefined,
    );
    const types = {
      배고픔: ["🍼", "배가 고파서 우는 것 같아요"],
      졸림: ["🌙", "졸려서 우는 것 같아요"],
      불편함: ["🩲", "몸이 불편해서 우는 것 같아요"],
      통증: ["🩹", "통증 신호일 수 있어요"],
    } as const;
    const [icon, title] = types[selected?.label as keyof typeof types] ?? [result.top.emoji, result.top.title];
    const note = selected?.label === "불편함" ? "기저귀가 젖었는지, 옷이나 자세가 불편한지 살펴보세요." : result.top.note;
    return <section className="care-view" aria-label="울음 분석 결과">
      <h1>분석을 완료했어요!</h1>
      <p className="care-subtitle">BABI의 분석은 참고용이에요</p>
      <div className="care-card">
        <div className="care-item-preview">
          <span className="care-result-icon" data-cry-type={selected?.label} aria-hidden="true">{icon}</span>
          <div><small>가장 가능성 높은 유형</small><h2>{title}</h2></div>
        </div>
        <h3>유형별 분석 결과</h3>
        <ul className="care-scores">
          {result.scores.map(score => <li key={score.label} className={score === selected ? "is-top" : ""}>
            <span>{score.label}</span>
            <div aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, score.value))}%` }} /></div>
            <b>{score.value}%</b>
          </li>)}
        </ul>
        <p className="care-result-note">{note}</p>
      </div>
      <div className="care-actions">
        {apiError && <p className="babi-error" role="alert">{apiError}</p>}
        <button className="care-primary" onClick={onSave}>울음 기록 저장</button>
        <button onClick={() => { setStep("idle"); setApiError(null); }}>다시 녹음하기</button>
      </div>
    </section>;
  }

  return <section className="babi-screen babi-screen--voice babi-screen--voice-home babi-screen--voice-idle" aria-label="울음 녹음">
    <div className="voice-home-intro">
      <h1>아기 울음소리를 들려주세요</h1>
      <p>5초 정도 울음소리를 녹음하면 분석해요</p>
      <div className="voice-home-example voice-home-example--solo"><img src="/redesign/babi-wave.png" alt="" /></div>
    </div>
    <div className="babi-voice-controls">
      <button type="button" disabled={step === "recording"}
        className={`babi-voice-mic ${step === "recording" ? "is-recording" : ""}`}
        onClick={onMic} aria-label="울음소리 녹음"><MicIcon /></button>
      <p className="babi-voice-hint" role={apiError || error ? "alert" : "status"}>
        {apiError || error || (step === "recording" ? "듣는 중…" : "눌러서 녹음하기")}
      </p>
    </div>
  </section>;
}
