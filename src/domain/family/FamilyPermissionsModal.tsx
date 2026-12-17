import { useEffect, useState } from "react";
import Modal from "../../shared/components/Modal";
import "../../shared/components/LoadingSkeleton.css";
import { ACCESS_DENIED_MESSAGE, ACTION_DENIED_MESSAGE } from "../../global/api/sessionClient";
import PermissionDenied from "../../shared/components/PermissionDenied";
import { getMemberPermissions, updateMemberPermissions, type Feature, type Member, type PermissionLevel } from "./family-api";

const features: { key: Feature; label: string }[] = [
  { key: "GROWTH", label: "성장" }, { key: "CARE", label: "육아 기록" },
  { key: "VOICE", label: "음성 기록" }, { key: "HANDOVER", label: "인수인계" },
  { key: "VACCINATION", label: "예방접종" }, { key: "REPORT", label: "리포트" },
];

type Levels = Record<Feature, PermissionLevel>;

export default function FamilyPermissionsModal({ token, babyId, member, onClose, onSaved }: {
  token: string; babyId: number; member: Member; onClose: () => void; onSaved: () => void;
}) {
  const [levels, setLevels] = useState<Levels | null>(null);
  const [role, setRole] = useState(member.role);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getMemberPermissions(token, babyId, member.userId, controller.signal).then(result => {
      const entries = features.map(({ key }) => {
        const access = result.permissions[key];
        if (!access) throw new Error("권한 정보를 불러오지 못했어요.");
        return [key, access.write ? "WRITE" : access.read ? "READ" : "NONE"];
      });
      setRole(result.role);
      setLevels(Object.fromEntries(entries) as Levels);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "권한을 불러오지 못했어요.");
    });
    return () => controller.abort();
  }, [token, babyId, member.userId, attempt]);

  async function save() {
    if (!levels || pending) return;
    setPending(true); setError("");
    try { await updateMemberPermissions(token, babyId, member.userId, levels); onSaved(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "권한을 저장하지 못했어요."); }
    finally { setPending(false); }
  }

  return <Modal title="멤버 권한 설정" variant="page" className="family-permissions-page" closeDisabled={pending} onClose={onClose}>
    {error === ACCESS_DENIED_MESSAGE ? <PermissionDenied onClose={onClose} /> : <>
    <p className="mb-3 text-sm leading-5 text-[#74848e]">{member.nickname}님의 기능별 접근 권한을 설정해요.</p>
    {levels ? <div className="family-permissions-list">
      {role === "VIEWER" && <p className="text-xs leading-5 text-[#74848e]">조회 전용 멤버는 작성 권한을 설정할 수 없어요.</p>}
      {features.map(({ key, label }) => <fieldset key={key}>
        <legend className="sr-only">{label} 권한</legend>
        <p className="mb-1 text-sm font-semibold">{label}</p>
        <div className="grid grid-cols-3 gap-1.5">
          {([ ["NONE", "접근 불가"], ["READ", "조회"], ["WRITE", "조회·작성"] ] as const).map(([value, text]) => <label key={value} className={`flex min-h-10 items-center justify-center rounded-lg border px-1 text-xs ${levels[key] === value ? "border-[#7895bb] bg-[#ebf2fc] font-semibold text-[#405e8c]" : "border-[#e2e7ed] bg-white text-[#66747d]"} ${role === "VIEWER" && value === "WRITE" ? "opacity-40" : ""}`}>
            <input className="sr-only" type="radio" name={key} value={value} checked={levels[key] === value} disabled={pending || (role === "VIEWER" && value === "WRITE")} onChange={() => setLevels({ ...levels, [key]: value })} />{text}
          </label>)}
        </div>
      </fieldset>)}
      <button type="button" disabled={pending} onClick={() => void save()} className="babi-primary min-h-12 w-full rounded-xl disabled:opacity-60">{pending ? "저장 중…" : "권한 저장"}</button>
    </div> : !error ? <div className="family-permissions-list" role="status" aria-label="권한 로딩 중">
      {features.map(({ key }) => <div key={key} aria-hidden="true">
        <span className="loading-skeleton-bar mb-1 h-5 w-20" />
        <div className="grid grid-cols-3 gap-1.5">{[0, 1, 2].map(index => <span key={index} className="loading-skeleton-bar h-10 rounded-lg" />)}</div>
      </div>)}
      <span aria-hidden="true" className="loading-skeleton-bar block h-[49px] w-full rounded-xl" />
    </div> : <button type="button" className="underline" onClick={() => { setError(""); setAttempt(value => value + 1); }}>다시 시도</button>}
    {error && error !== ACTION_DENIED_MESSAGE && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </>}
  </Modal>;
}
