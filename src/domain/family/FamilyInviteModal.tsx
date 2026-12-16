import LoadingSkeleton from "../../shared/components/LoadingSkeleton";
import { useEffect, useRef, useState } from "react";
import Modal from "../../shared/components/Modal";
import { useSession } from "../auth/useSession";
import { getInvitationCode, reissueInvitationCode } from "./family-api";
import { sendBabyInvitation } from "./familyApi";

export default function FamilyInviteModal({ babyId, onClose, onInvited }: {
  babyId: number;
  onClose: () => void;
  onInvited: () => void;
}) {
  const { token } = useSession();
  const [page, setPage] = useState<"menu" | "code" | "email">("menu");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [confirmReissue, setConfirmReissue] = useState(false);
  const sending = useRef(false);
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
    setStatus(""); setError(""); setCode(""); setConfirmReissue(false); setPage(next);
  }

  async function copy() {
    try { await navigator.clipboard.writeText(code); setStatus("초대 코드를 복사했어요."); }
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
    {page === "menu" ? <div className="invite-options">
      <button type="button" onClick={() => change("code")}><strong>초대 코드 공유</strong><small>코드를 복사하거나 가족에게 공유해요</small></button>
      <button type="button" onClick={() => change("email")}><strong>이메일로 초대</strong><small>이메일 주소로 초대장을 보내요</small></button>
    </div> : page === "code" ? <div className="invite-code">
      <p>가족이 초대 코드를 입력하면 함께 돌볼 수 있어요.</p>
      {!code && !error && token ? <LoadingSkeleton variant="inline" label="초대 코드 로딩 중" />
        : <strong className="invite-code-value">{code || "—"}</strong>}
      <div className="invite-code-actions"><button disabled={!code || pending} type="button" onClick={() => void copy()}>복사</button><button disabled={!code || pending} type="button" className="babi-primary" onClick={() => void share()}>공유</button></div>
      {confirmReissue ? <div className="mt-4 rounded-xl bg-[#f7f9fc] p-4 text-sm"><p>재발급하면 기존 코드와 수락되지 않은 초대가 무효화돼요. 계속할까요?</p><div className="mt-3 flex gap-3"><button type="button" disabled={pending} onClick={() => setConfirmReissue(false)}>취소</button><button type="button" disabled={pending} className="font-semibold text-[#405e8c]" onClick={async () => {
        if (!token || pending) return;
        setPending(true); setError(""); setStatus("");
        try { const result = await reissueInvitationCode(token, babyId); setCode(result.code); setConfirmReissue(false); setStatus("새 초대 코드를 발급했어요."); }
        catch (reason) { setError(reason instanceof Error ? reason.message : "초대 코드를 재발급하지 못했어요."); }
        finally { setPending(false); }
      }}>{pending ? "발급 중…" : "재발급"}</button></div></div> : <button type="button" disabled={pending} className="mt-4 text-sm text-[#667b99] underline" onClick={() => { setError(""); setStatus(""); setConfirmReissue(true); }}>초대 코드 재발급</button>}
    </div> : <form className="invite-email" onSubmit={async event => {
      event.preventDefault();
      if (sending.current || !email.trim()) return;
      sending.current = true;
      setPending(true); setError("");
      try { await sendBabyInvitation(babyId, email.trim()); onInvited(); }
      catch (reason) { setError(reason instanceof Error ? reason.message : "초대장을 보내지 못했어요."); }
      finally { sending.current = false; setPending(false); }
    }}>
      <input aria-label="초대할 이메일 주소" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.currentTarget.value)} placeholder="이메일 주소를 입력해 주세요" />
      <button type="submit" className="babi-primary" disabled={pending || !email.trim()}>{pending ? "보내는 중…" : "초대 보내기"}</button>
    </form>}
    {status && <p role="status" className="app-empty">{status}</p>}
    {error && <p role="alert" className="app-empty text-red-700">{error}</p>}
  </Modal>;
}
