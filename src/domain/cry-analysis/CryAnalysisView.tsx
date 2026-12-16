import CareSkeleton from "../../shared/components/CareSkeleton";
import CareToast from "../../shared/components/CareToast";
import MicIcon from "../../shared/components/MicIcon";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useSession } from "../auth/useSession";
import { request } from "../../global/api/sessionClient";

import useRecorder from "../../shared/utils/useRecorder";
import { analyzeCry, type CryAnalysisResult } from "./api";

const labels: Record<string, string> = {
  hungry: "배고픔",
  discomfort: "불편함",
  tired: "졸림",
  belly_pain: "배 불편함",
  burping: "트림",
};


const resultDisplay: Record<string, { phrase: string; image: string }> = {
  hungry: { phrase: "배고파서 우는 것 같아요", image: "/cry-hungry-mascot.png" },
  discomfort: { phrase: "불편해서 우는 것 같아요", image: "/cry-discomfort-mascot.png" },
  tired: { phrase: "졸려서 우는 것 같아요", image: "/cry-tired-mascot.png" },
  belly_pain: { phrase: "배가 불편할 수 있어요", image: "/cry-belly-mascot.png" },
  burping: { phrase: "트림이 필요할 수 있어요", image: "/cry-burping-mascot.png" },
};

export default function CryAnalysisView({ babyId }: { babyId?: number }) {
  const navigate = useNavigate();
  const { userId } = useSession();
  const [analysis, setAnalysis] = useState<CryAnalysisResult | null>(null);
  const result = analysis?.predictions ?? [];
  const [analysisNotice, setAnalysisNotice] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const savingRef = useRef(false);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => pending.current?.abort(), []);

  async function saveResult() {
    if (savingRef.current || saved || !analysis?.isCry || !result[0]) return;
    if (userId === null || !babyId) {
      setSaveError("로그인하고 아기를 선택한 후 저장해주세요.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setSaveError("");
    try {
      const now = new Date();
      const pad = (value: number) => String(value).padStart(2, "0");
      const occurredAt = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
      await request(`/api/v1/babies/${babyId}/records`, {
        method: "POST",
        body: JSON.stringify({ recordType: "CRY", occurredAt, cryType: result[0].label }),
      });
      setSaved(true);
    } catch (failure) {
      setSaveError(failure instanceof Error ? failure.message : "울음 기록을 저장하지 못했어요.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const { recording, error, start, stop } = useRecorder({
    maxMs: 5000,
    onStop: async (audio) => {
      const controller = new AbortController();
      pending.current = controller;
      setAnalyzing(true);
      try {
        const outcome = await analyzeCry(audio, controller.signal);
        if (controller.signal.aborted) return;
        if (outcome.isCry) {
          setAnalysis(outcome);
        } else {
          setAnalysisNotice("울음소리가 감지되지 않았어요. 다시 녹음해주세요.");
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setAnalysisNotice(failure instanceof Error ? failure.message : "울음소리를 분석하지 못했어요.");
        }
      } finally {
        if (!controller.signal.aborted) setAnalyzing(false);
      }
    },
  });

  if (analyzing || saving || analysis) {
    const best = result[0];
    const preview = best && resultDisplay[best.label];
    return <section aria-label="울음소리 분석" aria-busy={analyzing || saving} className="care-view relative">
      {analyzing || saving ? <CareSkeleton result /> : best && <>
        <h1>분석을 완료했어요!</h1>
        <div className="care-card">
          <div className="care-item-preview">
            {preview && <span className="care-result-icon" data-cry-type={labels[best.label]}><img src={preview.image} alt="" /></span>}
            <div><small>가장 가능성 높은 유형</small><h2>{preview?.phrase ?? labels[best.label] ?? best.label}</h2></div>
          </div>
          <h3>유형별 분석 결과</h3>
          <ul className="care-scores" aria-label="울음소리 분석 결과">
            {result.map(({ label, score }) => {
              const percentage = Math.min(100, Math.max(0, score * 100));
              return <li key={label} className={label === best.label ? "is-top" : ""}>
                <span>{labels[label] ?? label}</span>
                <div role="meter" aria-label={labels[label] ?? label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percentage)}>
                  <i style={{ width: `${percentage}%` }} />
                </div>
                <b>{Math.round(percentage)}%</b>
              </li>;
            })}
          </ul>
        </div>
        <p className="cry-reference">BABI의 분석은 참고용이에요</p>
        {saveError && <p className="babi-error" role="alert">{saveError}</p>}
        {saved && <CareToast message="울음 기록을 저장했어요" tone="success" />}
        <div className="care-actions">
          <button className="care-primary" type="button" disabled={saving} onClick={saved ? () => navigate("/care-record") : saveResult}>
            {saved ? "기록하러 가기" : saving ? "저장 중…" : "저장하기"}
          </button>
          <button type="button" disabled={saving} onClick={() => { setAnalysis(null); setSaved(false); setSaveError(""); }}>다시 녹음하기</button>
        </div>
      </>}
    </section>;
  }

  const notification = analysisNotice || error;
  return (
      <section
        aria-label="울음소리 분석"
        aria-busy={analyzing}
        className={`babi-screen babi-screen--voice babi-screen--voice-home babi-screen--voice-${recording ? "recording" : "idle"}`}
      >
        {recording
          ? <CareToast key="recording" message="듣는 중…" persistent />
          : notification && <CareToast key={notification} message={notification} tone="error" />}
        <div className="voice-home-intro">
          <h1>울음소리 분석</h1>
          <p>울음소리를 5초간 들려주세요.</p>
          <div className="voice-home-example">
            <img src="/redesign/babi-wave.png" alt="" />
            <ul aria-label="울음소리 분석 안내">
              <li className="cry-home-message">
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                  <circle cx="9" cy="9.5" r="6.7" fill="#FFE0C9" />
                  <path d="M8.8 3c-.8-1.5 1-2.1 1.4-1 .3.7-.2 1.3-.9 1.3" stroke="#966A58" strokeWidth="1.1" strokeLinecap="round" />
                  <circle cx="6.7" cy="9" r=".75" fill="#4E3E43" />
                  <circle cx="11.3" cy="9" r=".75" fill="#4E3E43" />
                  <circle cx="5.2" cy="10.8" r="1" fill="#F6A9AD" opacity=".7" />
                  <circle cx="12.8" cy="10.8" r="1" fill="#F6A9AD" opacity=".7" />
                  <path d="M7.5 11.1c.4 1.1 2.6 1.1 3 0" stroke="#B86B6D" strokeWidth=".9" strokeLinecap="round" />
                </svg>
                <span>아기 울음에 귀 기울일게요</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="babi-voice-controls">
          <button
            type="button"
            className={`babi-voice-mic ${recording ? "is-recording" : ""}`}
            onClick={() => {
              if (recording) {
                stop();
              } else {
                setAnalysis(null);
                setAnalysisNotice("");
                void start();
              }
            }}
            aria-label={recording ? "녹음 종료" : "울음소리 녹음"}
            aria-pressed={recording}
            aria-describedby="cry-record-hint"
          >
            <MicIcon />
          </button>

          <p id="cry-record-hint" className="babi-voice-hint">눌러서 분석하기</p>
        </div>
      </section>
    );
}
