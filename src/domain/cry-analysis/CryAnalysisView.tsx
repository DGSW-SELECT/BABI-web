import MicIcon from "../../shared/components/MicIcon";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useSession } from "../auth/useSession";
import { request } from "../../global/api/sessionClient";

import useRecorder from "../../shared/utils/useRecorder";
import { analyzeCry, type CryPrediction } from "./api";

const labels: Record<string, string> = {
  hungry: "배고픔",
  discomfort: "불편함",
  tired: "피곤함",
  belly_pain: "배 불편함",
  burping: "트림",
};


const resultDisplay: Record<string, { phrase: string; image: string }> = {
  hungry: { phrase: "배고픈", image: "/cry-hungry-mascot.png" },
  discomfort: { phrase: "불편한", image: "/cry-discomfort-mascot.png" },
  tired: { phrase: "피곤한", image: "/cry-tired-mascot.png" },
  belly_pain: { phrase: "배 불편한", image: "/cry-belly-mascot.png" },
  burping: { phrase: "트림", image: "/cry-burping-mascot.png" },
};

export default function CryAnalysisView({ babyId }: { babyId?: number }) {
  const navigate = useNavigate();
  const { userId } = useSession();
  const [result, setResult] = useState<CryPrediction[]>([]);
  const [analysisError, setAnalysisError] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const savingRef = useRef(false);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => pending.current?.abort(), []);

  async function saveResult() {
    if (savingRef.current || saved || !result[0]) return;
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
        setResult(await analyzeCry(audio, controller.signal));
      } catch (failure) {
        if (!controller.signal.aborted) {
          setAnalysisError(failure instanceof Error ? failure.message : "울음소리를 분석하지 못했어요.");
        }
      } finally {
        if (!controller.signal.aborted) setAnalyzing(false);
      }
    },
  });

  if (analyzing || result.length > 0) {
    return (
      <main className="babi-voice-shell flex h-full min-h-0 flex-col overflow-hidden bg-[#f7f8f9] text-[#101010]">
        <section aria-label="울음소리 분석" aria-busy={analyzing} className={`babi-screen babi-screen--voice ${analyzing ? "babi-screen--voice-analyzing" : "babi-screen--voice-confirm"}`}>
          {analyzing ? (
            <div className="flex w-full flex-col items-center gap-10 pt-[60px]">
              <img src="/ai-report-mascot.svg" alt="BABI 코끼리 캐릭터" className="h-auto w-[180px] shrink-0" />
              <h2 className="babi-voice-title"><span>울음소리를 분석하고 있어요...</span></h2>
            </div>
          ) : (
            <>
              <div className="flex w-full flex-col gap-5 pt-5 text-left">
                <div className="relative flex min-h-[150px] items-center justify-center rounded-2xl border border-[#bdbdbd] bg-[#deedfb] px-4 py-8 text-center">
                  <p className="text-base font-bold">{resultDisplay[result[0]?.label]?.phrase ?? labels[result[0]?.label] ?? result[0]?.label} 울음일 가능성이 높아요!</p>
                  {resultDisplay[result[0]?.label] && <img src={resultDisplay[result[0].label].image} alt={`${labels[result[0].label]} 바비`} className="absolute -bottom-4 -right-2 h-16 w-16 object-contain" />}
                </div>
                <div className="mt-5 rounded-2xl border border-[#bdbdbd] bg-white p-4">
                  <h3 className="mb-3 text-base font-bold">울음 유형 분석</h3>
                  <ul aria-label="울음소리 분석 결과" className="flex list-none flex-col gap-2 p-0">
                    {result.map(({ label, score }) => {
                      const percentage = score * 100;
                      return (
                        <li key={label} className="grid grid-cols-[4.5rem_minmax(0,1fr)_3.75rem] items-center gap-2 text-xs">
                          <span>{labels[label] ?? label}</span>
                          <span className="h-2 overflow-hidden rounded-full bg-[#d2d2d2]" role="meter" aria-label={`${labels[label] ?? label} 분석 점수`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(percentage.toFixed(2))}>
                            <span className="block h-full rounded-full bg-[#72b2ec]" style={{ width: `${percentage}%` }} />
                          </span>
                          <span className="text-right tabular-nums">{percentage.toFixed(2)}%</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <p className="mt-2 text-center text-xs text-[#999]">참고용 분석이며 의료 진단이 아니에요.</p>
              </div>
              <div className="babi-voice-actions">
                {saveError && <p className="babi-error" role="alert">{saveError}</p>}
                {saved && <p role="status">울음 기록을 저장했어요.</p>}
                {!saved && <button type="button" className="babi-btn babi-btn--dark" onClick={saveResult} disabled={saving}>{saving ? "저장 중…" : "저장하기"}</button>}
                {saved && <button type="button" className="babi-btn babi-btn--dark" onClick={() => navigate("/care-record")}>기록 확인하기</button>}
                <button type="button" className="babi-btn babi-btn--grey" disabled={saving} onClick={() => { setResult([]); setSaved(false); setSaveError(""); }}>다시 녹음하기</button>
              </div>
            </>
          )}
        </section>
      </main>
    );
  }

  return (
      <section
        aria-label="울음소리 분석"
        aria-busy={analyzing}
        className={`babi-screen babi-screen--voice babi-screen--voice-home babi-screen--voice-${recording ? "recording" : "idle"}`}
      >
        <div
          role="tablist"
          aria-label="음성 기능 선택"
          className="babi-voice-tabs"
          inert={recording}
        >
          <button
            type="button"
            role="tab"
            aria-selected={false}
            onClick={() => navigate("/voice-record")}
            className=""
          >
            음성기록
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={true}
            className="is-active"
          >
            울음소리 분석
          </button>
        </div>

        <div className="babi-voice-mascot" style={{ top: "14%" }}>
          <img src="/voice-record-mascot.png" alt="BABI 코끼리 캐릭터" className="babi-mascot" />
        </div>

        {!recording && <h2 className="babi-voice-title">
          <span>울음소리를</span>
          <span>분석해드릴게요!</span>
        </h2>}

        <div className="babi-voice-controls">
          <button
            type="button"
            className={`babi-voice-mic ${recording ? "is-recording" : ""}`}
            onClick={() => {
              if (recording) {
                stop();
              } else {
                setResult([]);
                setAnalysisError("");
                void start();
              }
            }}
            aria-label={recording ? "녹음 종료" : "울음소리 녹음"}
            aria-pressed={recording}
            aria-describedby="cry-record-hint"
          >
            <MicIcon />
          </button>

          <p
            id="cry-record-hint"
            className={`babi-voice-hint ${analysisError || error ? "babi-voice-hint--error" : ""}`}
            role={analysisError || error ? "alert" : "status"}
          >
            {analysisError || error || (recording ? "5초 동안 녹음하고 있어요."
              : analyzing ? "울음소리를 분석하고 있어요." : "버튼을 눌러 울음 분석을 시작하세요")}
          </p>

        </div>
      </section>
    );
}
