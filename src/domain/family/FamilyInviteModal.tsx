import CareToast from "../../shared/components/CareToast";
import LoadingSkeleton from "../../shared/components/LoadingSkeleton";
import { useEffect, useRef, useState } from "react";
import Modal from "../../shared/components/Modal";
import { useSession } from "../auth/useSession";
import { getInvitationCode, reissueInvitationCode } from "./family-api";
import { sendBabyInvitation } from "./familyApi";
import { ACCESS_DENIED_MESSAGE, ACTION_DENIED_MESSAGE } from "../../global/api/sessionClient";
import PermissionDenied from "../../shared/components/PermissionDenied";

export default function FamilyInviteModal({ babyId, onClose, onInvited }: {
  babyId: number;
  onClose: () => void;
  onInvited: () => void;
}) {
  const { token } = useSession();
  const [page, setPage] = useState<"menu" | "code" | "email">("menu");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [emailToast, setEmailToast] = useState(0);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const canReissue = Boolean(code) || error === "초대 코드가 만료되었습니다. 소유자가 재발급해야 합니다."
    || error === "초대 코드의 사용 횟수를 모두 사용했습니다. 소유자가 재발급해야 합니다.";
  const title = page === "code" ? "초대 코드 공유" : page === "email" ? "이메일로 초대" : "멤버 초대";

  useEffect(() => {
    if (page !== "code" || !token) return;
    let active = true;
    void getInvitationCode(token, babyId).then(result => {
      if (active) {
        setCode(result.code || "");
        if (!result.code) setError("사용할 수 있는 초대 코드가 없어요.");
      }
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "초대 코드를 불러오지 못했어요.");
    });
    return () => { active = false; };
  }, [page, token, babyId]);

  function change(next: typeof page) {
    setError(""); setCode(""); setPage(next);
  }

  async function copy() {
    try { await navigator.clipboard.writeText(code); setError(""); }
    catch { setError("복사하지 못했어요. 코드를 길게 눌러 복사해주세요."); }
  }

  async function share() {
    if (!navigator.share) return copy();
    try { await navigator.share({ title: "BABI 멤버 초대", text: `BABI 초대 코드: ${code}` }); }
    catch (error) { if (!(error instanceof DOMException && error.name === "AbortError")) setError("공유하지 못했어요. 복사를 이용해주세요."); }
  }

  return <Modal title={title} variant="sheet" className="member-invite-sheet" closeDisabled={pending} onClose={onClose}
    leadingAction={page !== "menu" && (
      <button type="button" className="invite-back" disabled={pending} aria-label="멤버 초대로 돌아가기" onClick={() => change("menu")}>
        <img src="/redesign/auth-back.svg" width="20" height="20" alt="" />
      </button>
    )}>
    {error === ACCESS_DENIED_MESSAGE ? <PermissionDenied onClose={onClose} /> : <>{page === "menu" ? <div className="invite-options">
      <button type="button" onClick={() => change("code")}><strong>초대 코드 공유</strong><small>코드를 복사하거나 가족에게 공유해요</small></button>
      <button type="button" onClick={() => change("email")}><strong>이메일로 초대</strong><small>이메일 주소로 초대장을 보내요</small></button>
    </div> : page === "code" ? <div className="invite-code">
      <p>가족이 초대 코드를 입력하면 함께 돌볼 수 있어요.</p>
      {!code && !error && token ? <LoadingSkeleton variant="inline" label="초대 코드 로딩 중" />
        : <strong className="invite-code-value">{code || "—"}</strong>}
      <div className="invite-code-actions"><button disabled={!code || pending} type="button" onClick={() => void copy()}>복사</button><button disabled={!code || pending} type="button" className="babi-primary" onClick={() => void share()}>공유</button></div>
      <button type="button" disabled={pending || !token || !canReissue} className="mt-4 text-sm text-[#667b99] underline disabled:opacity-60" onClick={async () => {
        if (!token || pending) return;
        setPending(true); setError("");
        try { const result = await reissueInvitationCode(token, babyId); setCode(result.code); }
        catch (reason) { setError(reason instanceof Error ? reason.message : "초대 코드를 재발급하지 못했어요."); }
        finally { setPending(false); }
      }}>{pending ? "발급 중…" : "초대 코드 재발급"}</button>
    </div> : <form className="invite-email" onSubmit={async event => {
      event.preventDefault();
      if (sending.current || !email.trim()) return;
      sending.current = true;
      setPending(true); setError("");
      try { await sendBabyInvitation(babyId, email.trim()); onInvited(); }
      catch (reason) { setError(reason instanceof Error ? reason.message : "초대장을 보내지 못했어요."); setEmailToast(count => count + 1); }
      finally { sending.current = false; setPending(false); }
    }}>
      <input aria-label="초대할 이메일 주소" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.currentTarget.value)} placeholder="이메일 주소를 입력해 주세요" />
      <button type="submit" className="babi-primary" disabled={pending || !email.trim()}>{pending ? "보내는 중…" : "초대 보내기"}</button>
    </form>}
    {page === "email" && error && error !== ACTION_DENIED_MESSAGE && <CareToast key={emailToast} message={error} tone="error" />}
    {page !== "email" && error && error !== ACTION_DENIED_MESSAGE && <p role="alert" className="app-empty text-red-700">{error}</p>}</>}
  </Modal>;
}
