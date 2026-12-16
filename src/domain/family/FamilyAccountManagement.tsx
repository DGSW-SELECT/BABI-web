import LoadingSkeleton from "../../shared/components/LoadingSkeleton";
import CareToast from "../../shared/components/CareToast";
import { ACCESS_DENIED_MESSAGE, ACTION_DENIED_MESSAGE, getCurrentUserId } from "../../global/api/sessionClient";
import PermissionDenied from "../../shared/components/PermissionDenied";
import { Link } from "react-router";
import { useEffect, useState, type FormEvent } from "react";
import FamilyJoinForm from "./FamilyJoinForm";
import FamilyInviteModal from "./FamilyInviteModal";
import FamilyPermissionsModal from "./FamilyPermissionsModal";
import { createBaby, listBabies, listMembers, type Baby, type Member } from "./family-api";
import "./FamilyAccount.css";

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "다시 시도해주세요.";
}

const formLabel = "flex flex-col gap-[10px] text-[13px] leading-4";
const formInput = "h-[54px] w-full min-w-0 rounded-[10px] border border-[#bbbaba] bg-white px-5 text-[15px] outline-none placeholder:text-[#868282] focus:border-[#7895bb] focus:ring-1 focus:ring-[#7895bb]";
const formButton = "mt-5 h-14 w-full rounded-[10px] bg-[#111] text-[18px] text-white transition-colors hover:bg-[#292929] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7895bb] disabled:opacity-60";

function FamilyFormHeading({ title, description }: { title: string; description: string }) {
  return (
    <header className="text-center">
      <div className="relative h-[60px]">
        <span className="auth-wordmark text-[50.4px] leading-[60px]">babi</span>
        <img src="/auth/mascot.png" width="79" height="87" alt="" className="absolute top-[-23px] left-[65.42%] h-[87px] w-[79px] object-cover" />
      </div>
      <h2 className="mt-4 text-[clamp(24px,7.46vw,30px)] leading-9 tracking-[-1.2px]">{title}</h2>
      <p className="mt-[11px] text-[15px] leading-[18px] text-[#706d6d]">{description}</p>
    </header>
  );
}

const roleLabels: Record<string, string> = {
  OWNER: "관리자", GUARDIAN: "보호자", PARENT: "부모", CAREGIVER: "돌봄 보호자", VIEWER: "조회 전용",
};

export default function FamilyAccountManagement({ token, selectedBabyId, onBabyChange }: { token: string; selectedBabyId?: number; onBabyChange?: (id: number) => void }) {
  return (
    <section className="mobile-my-page family-management-page relative flex h-full min-h-0 flex-col">
      <header className="mobile-page-heading shrink-0">
        <Link to="/family" aria-label="마이페이지로 돌아가기" className="absolute bottom-2 left-4 grid size-11 place-items-center">
          <img src="/redesign/auth-back.svg" alt="" className="size-5" />
        </Link>
        <h1>가족 계정 관리</h1>
      </header>
      <div className="min-h-0 flex-1">
        {token ? (
          <ConnectedFamily token={token} selectedBabyId={selectedBabyId} onBabyChange={onBabyChange} />
        ) : (
          <main className="family-view h-full overflow-y-auto pb-6" data-input-scroll-container>
            <BabyMembers token="" />
          </main>
        )}
      </div>
    </section>
  );
}

function ConnectedFamily({ token, selectedBabyId, onBabyChange }: { token: string; selectedBabyId?: number; onBabyChange?: (id: number) => void }) {
  const [babies, setBabies] = useState<Baby[] | null>(null);
  const [preferredBabyId, setBabyId] = useState<number | null>(null);
  const selectedBaby = babies?.find((baby) => baby.babyId === (selectedBabyId ?? preferredBabyId)) ?? babies?.[0];
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listBabies(token, controller.signal).then((items) => {
      if (controller.signal.aborted) return;
      setBabies(items);
      setBabyId((previous) => previous ?? (items.some((item) => item.babyId === selectedBabyId) ? selectedBabyId! : items[0]?.babyId ?? null));
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setError(errorMessage(error));
    });
    return () => controller.abort();
  }, [token, attempt, selectedBabyId]);

  function selectJoinedBaby(baby: Baby) {
    setBabies((items) => [...(items ?? []).filter((item) => item.babyId !== baby.babyId), baby]);
    setBabyId(baby.babyId);
    onBabyChange?.(baby.babyId);
  }

  if (babies?.length === 0 && !error) {
    return (
      <main className="relative h-full overflow-y-auto bg-[#f8f9fa] pt-8 pb-8 text-black" data-input-scroll-container>
        <FamilyFormHeading title="우리아이와 함께 시작해요" description="아기 정보를 입력하고 가족 계정을 시작해보세요" />
        <BabyRegistration token={token} onRegistered={selectJoinedBaby} />
        <div className="mx-auto w-[81.1%]">
          <FamilyJoinForm token={token} onJoined={selectJoinedBaby} />
        </div>
      </main>
    );
  }

  return (
    <main className="family-view h-full overflow-y-auto pb-6" data-input-scroll-container>
      {error || !selectedBaby ? (
        <div className="px-[30px]">
          {error === ACCESS_DENIED_MESSAGE ? <PermissionDenied /> : error ? (
            <p role="alert" className="mt-5">{error} <button className="underline" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>다시 시도</button></p>
          ) : <FamilyMembersSkeleton label="아기 목록 로딩 중" />}
        </div>
      ) : (
        <BabyMembers
          key={selectedBaby.babyId}
          baby={selectedBaby}
          token={token}
        />
      )}
    </main>
  );
}

function FamilyMembersSkeleton({ label }: { label: string }) {
  return <div className="family-members-skeleton"><LoadingSkeleton variant="list" label={label} /></div>;
}

function BabyRegistration({ token, onRegistered }: { token: string; onRegistered: (baby: Baby) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const birthDate = String(data.get("birthDate") ?? "");
    if (!name || !birthDate) {
      setError("아기 이름과 생년월일을 입력해주세요.");
      return;
    }
    setError("");
    setPending(true);
    try {
      onRegistered(await createBaby(token, name, birthDate));
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="mx-auto mt-[39px] flex w-[81.1%] flex-col gap-[10px]" onSubmit={submit}>
      <label className={formLabel}>아기 이름
        <input className={formInput} name="name" placeholder="아기 이름을 입력해주세요" required maxLength={50} />
      </label>
      <label className={formLabel}>생년월일
        <input className={formInput} name="birthDate" type="date" required />
      </label>
      {error && error !== ACTION_DENIED_MESSAGE && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button className={formButton} disabled={pending} type="submit">
        {pending ? "등록 중…" : "아기 등록"}
      </button>
    </form>
  );
}

function BabyMembers({ baby, token }: {
  baby?: Baby;
  token: string;
}) {
  const babyId = baby?.babyId;
  const [members, setMembers] = useState<Member[] | null>(null);
  const [addingMember, setAddingMember] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [inviteMessage, setInviteMessage] = useState("");
  const [permissionsSavedCount, setPermissionsSavedCount] = useState(0);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const isOwner = members?.some((member) => member.userId === getCurrentUserId() && member.role === "OWNER");

  useEffect(() => {
    const controller = new AbortController();
    if (!token || babyId === undefined) return;
    listMembers(token, babyId, controller.signal).then((items) => {
      if (!controller.signal.aborted) setMembers(items);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setError(errorMessage(error));
    });
    return () => controller.abort();
  }, [token, babyId, attempt]);

  return (
    <>
      {permissionsSavedCount > 0 && <CareToast key={permissionsSavedCount} message="멤버 권한을 저장했어요" tone="success" />}
      <div className="px-[30px]">
          {!token && <Link to="/login" state={{ fromFamily: true }} className="mt-4 flex h-[49px] items-center justify-center gap-[9px] rounded-[13.4px] border border-[#d7d7d7] bg-black text-[13.5px] text-white">
            <img src="/family/add.svg" alt="" />
            로그인하고 육아 멤버 추가하기
          </Link>}
          {inviteMessage && <p role="status" className="mt-5 rounded-xl bg-[#edf4fb] px-3 py-2 text-xs leading-5 text-[#587797]">{inviteMessage}</p>}
          {!token ? <p className="mt-5 rounded-[13px] border border-[#d7d7d7] bg-white p-4 text-sm text-[#706d6d]">로그인하면 보호자 목록을 볼 수 있어요.</p>
            : error === ACCESS_DENIED_MESSAGE ? <PermissionDenied /> : error ? <p role="alert" className="mt-5">{error} <button className="underline" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>다시 시도</button></p>
            : members === null ? <FamilyMembersSkeleton label="보호자 목록 로딩 중" />
            : members.length === 0 && <p className="mt-5">표시할 보호자가 없어요.</p>}
          <ul className="mt-5 divide-y divide-[#d6e1f5]" aria-label="보호자 목록">
            {members?.map((member) => (
              <li key={member.userId} className="flex min-h-[72px] items-center gap-3 py-3">
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-[#e5ecfa] text-[#405eae]">
                  {member.nickname.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold">{member.nickname}</h2>
                  <p className="mt-0.5 text-sm text-[#526687]">{roleLabels[member.role] ?? member.role}</p>
                </div>
                {isOwner && member.role !== "OWNER" && <button type="button" onClick={() => setEditingMember(member)} className="ml-auto shrink-0 rounded-lg border border-[#d6e1f5] px-3 py-2 text-xs font-semibold text-[#526687]" aria-label={`${member.nickname} 권한 설정`}>권한 설정</button>}
              </li>
            ))}
          </ul>
          {token && members?.some((member) => member.userId === getCurrentUserId() && member.role === "OWNER") && <button data-primary type="button" onClick={() => { setInviteMessage(""); setAddingMember(true); }}
            className="mt-3 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#7895bb] bg-white text-sm font-semibold text-[#6687ad] hover:bg-[#edf4fc] focus-visible:outline-2 focus-visible:outline-[#7895bb]">
            멤버 추가 <span aria-hidden="true">+</span>
          </button>}
      </div>
      {editingMember && babyId !== undefined && <FamilyPermissionsModal token={token} babyId={babyId} member={editingMember} onClose={() => setEditingMember(null)} onSaved={() => { setEditingMember(null); setPermissionsSavedCount(count => count + 1); }} />}
      {addingMember && babyId !== undefined && members?.some((member) => member.userId === getCurrentUserId() && member.role === "OWNER") && (
        <FamilyInviteModal
          babyId={babyId}
          onInvited={() => { setAddingMember(false); setInviteMessage("초대장을 보냈어요."); setAttempt(previous => previous + 1); }}
          onClose={() => setAddingMember(false)}
        />
      )}
    </>
  );
}
