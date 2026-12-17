import LoadingSkeleton from "./shared/components/LoadingSkeleton";
import { useEffect, useRef, useState } from "react";
import type { PointerEvent, ReactNode } from "react";
import {
  HashRouter,
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router";

import { SessionBoundary, RequireSession } from "./domain/auth/session";
import { useSession, getReturnPath } from "./domain/auth/useSession";
import InvitationPage from "./domain/family/InvitationPage";
import FamilyAccountManagement from "./domain/family/FamilyAccountManagement";
import AiReportHistoryPage from "./domain/ai-report/AiReportHistoryPage";
import { login } from "./global/api/auth";
import AuthView from "./domain/auth/AuthView";
import WelcomeView, { SplashView } from "./domain/auth/WelcomeView";
import GrowthPage, { GrowthPageSkeleton } from "./domain/growth/GrowthPage";
import CareRecordPage from "./domain/care-record/CareRecordPage";
import VoiceRecordView from "./domain/voice-record/VoiceRecordView";
import ActivityRecommendView from "./domain/activity-recommend/ActivityRecommendView";
import CryAnalysisView from "./domain/cry-analysis/CryAnalysisView";
import GrowthForm from "./domain/growth/GrowthForm";
import type { GrowthRecord } from "./domain/growth/growthData";
import { createGrowthRecord } from "./domain/growth/growthApi";
import type { GrowthDraft } from "./domain/growth/growthApi";
import VaccinationPage, { VaccinationPageSkeleton } from "./domain/vaccination/VaccinationPage";
import VaccinationForm from "./domain/vaccination/VaccinationForm";
import type { VaccinationRecord } from "./domain/vaccination/vaccinationData";
import { createVaccination, deleteVaccination, setVaccinationCompleted, updateVaccination } from "./domain/vaccination/vaccinationApi";
import type { VaccinationDraft } from "./domain/vaccination/vaccinationApi";
import SchedulePage from "./domain/schedule/SchedulePage";
import ScheduleForm from "./domain/schedule/ScheduleForm";
import { createSchedule, updateSchedule, deleteSchedule, type ScheduleDraft } from "./domain/schedule/scheduleApi";
import { getDateKey } from "./domain/schedule/scheduleData";
import useCalendarRecords from "./domain/schedule/useCalendarRecords";
import CalendarTabs from "./global/navigation/CalendarTabs";
import HandoffDialog from "./domain/handoff/HandoffDialog";
import MyPage from "./domain/my-page/MyPage";
import { clearStoredBabyPhoto, getStoredBabyPhoto, mapMyPageData, readPhotoUrl } from "./domain/my-page/myPageData";
import type { BabyProfileInput, MyPageData } from "./domain/my-page/myPageData";
import { getLoginEmail, rememberLogin } from "./domain/auth/authApi";
import { createBaby, deleteBabyPhoto, getBabies, getBaby, getBabyMembers, getBabyPhoto, updateBaby, uploadBabyPhoto } from "./domain/family/familyApi";
import type { Baby, BabyInput } from "./domain/family/familyApi";
import AiReportPage from "./domain/ai-report/AiReportPage";
import Header from "./global/navigation/header/Header";
import Footer from "./global/navigation/Footer";
import { useInputViewport } from "./shared/hooks/useInputViewport";
import "./App.css";
import "./shared/styles/babi.css";
import "./domain/voice-record/voice-home.css";
import "./shared/styles/mobile-refresh.css";
import CareToast from "./shared/components/CareToast";
import { ACCESS_DENIED_MESSAGE, ACTION_DENIED_MESSAGE, PERMISSION_DENIED_EVENT } from "./global/api/sessionClient";
import PermissionDenied from "./shared/components/PermissionDenied";

const ENABLE_HEADER_PREVIEW = true;
const headerPreviewPaths = ["/care-record", "/schedule", "/growth", "/vaccination", "/ai-report/records"];

export default function App() {
  return <HashRouter useTransitions={false}><AppRoutes /></HashRouter>;
}

function AppRoutes() {
  const location = useLocation();
  const [initialLocation] = useState(location);
  const { userId } = useSession();
  const returnPath = location.state?.fromFamily === true ? "/family/manage" : getReturnPath(location.search);
  async function handleLogin(email: string, password: string) {
    const token = await login(email, password);
    rememberLogin(token, email);
  }
  // 이메일의 일반 URL과 기존 #/family?code=... 링크를 모두 받는다.
  const code = new URLSearchParams(location.search).get("code") ?? new URLSearchParams(window.location.search).get("code");
  if (code && !["/invite", "/login", "/signup"].includes(location.pathname)) return <Navigate to={`/invite?code=${encodeURIComponent(code)}`} replace />;
  const isInviteFlow = location.pathname === "/invite" ||
    (["/login", "/signup"].includes(location.pathname) && returnPath.split("?")[0] === "/invite");
  // 앱 최초 진입은 홈에서 시작하고 이후 화면 이동은 그대로 처리한다.
  if (location === initialLocation && location.pathname !== "/" && !isInviteFlow) {
    return <Navigate to="/" replace />;
  }
  const homeEntry = userId === null ? <WelcomeView /> : <Navigate to="/voice-record" replace />;
  return <Routes>
    <Route path="/" element={location.state?.skipSplash === true ? homeEntry : <SessionBoundary loadingView={<SplashView />}>{homeEntry}</SessionBoundary>} />
    <Route path="/login" element={userId === null ? <AuthView key="login" onLogin={handleLogin} /> : <Navigate to={returnPath} replace />} />
    <Route path="/signup" element={userId === null ? <AuthView key="signup" onLogin={handleLogin} /> : <Navigate to={returnPath} replace />} />
    <Route path="/invite" element={<SessionBoundary><RequireSession><InvitationPage key={userId} /></RequireSession></SessionBoundary>} />
    <Route path="/*" element={<SessionBoundary loadingView={<SplashView />}><RequireSession><AppLayout key={userId} /></RequireSession></SessionBoundary>} />
  </Routes>;
}

function AppLayout() {
  const containerRef = useRef<HTMLDivElement>(null);
  const homeSwipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { token, userId } = useSession();
  const [selectedDate, setSelectedDate] = useState(getDateKey);
  const [handoffTrigger, setHandoffTrigger] = useState<HTMLButtonElement | null>(null);
  const [scheduleToast, setScheduleToast] = useState(0);
  const [handoffToast, setHandoffToast] = useState(0);
  const [permissionToast, setPermissionToast] = useState(0);
  const [permissionToastTarget, setPermissionToastTarget] = useState<Element | null>(null);
  const [myPageData, setMyPageData] = useState<MyPageData | null>(null);
  const [babies, setBabies] = useState<Baby[]>([]);
  const [selectedBabyId, setSelectedBabyId] = useState<number | null>(() => { const id = Number(new URLSearchParams(search).get("babyId")); return Number.isSafeInteger(id) && id > 0 ? id : null; });
  const [myPageLoading, setMyPageLoading] = useState(true);
  const [myPageError, setMyPageError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const email = getLoginEmail();
  const usesPersonalGroup = pathname !== "/family/manage" && pathname !== "/family/integration";

  useEffect(() => {
    const notify = () => {
      const dialogs = document.querySelectorAll('dialog[open]');
      setPermissionToastTarget(dialogs.item(dialogs.length - 1));
      setPermissionToast(value => value + 1);
    };
    window.addEventListener(PERMISSION_DENIED_EVENT, notify);
    return () => window.removeEventListener(PERMISSION_DENIED_EVENT, notify);
  }, []);

  useEffect(() => {
    if (userId === null || !usesPersonalGroup) return;
    const controller = new AbortController();
    let active = true;
    async function loadGroup() {
      if (userId === null) throw new Error("로그인 정보가 없어요. 다시 로그인해주세요.");
      const list = await getBabies();
      const selected = list.find((baby) => baby.babyId === selectedBabyId) ?? list[0];
      if (!selected) return { list, data: null };
      const photoRequest = getBabyPhoto(selected.babyId, controller.signal)
        .then(photo => photo ? readPhotoUrl(photo) : getStoredBabyPhoto(userId, selected.babyId))
        .catch(() => "");
      const [baby, members, photoUrl] = await Promise.all([getBaby(selected.babyId), getBabyMembers(selected.babyId), photoRequest]);
      return { list, data: mapMyPageData({ ...baby, photoUrl }, members, userId, email) };
    }
    loadGroup().then(({ list, data }) => {
      if (!active) return;
      setBabies(list);
      setMyPageData(data);
      setMyPageError("");
    }).catch((error: unknown) => {
      if (!active) return;
      setBabies([]);
      setMyPageData(null);
      setMyPageError(error instanceof Error ? error.message : "아기와 멤버 정보를 불러오지 못했어요.");
    }).finally(() => { if (active) setMyPageLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [userId, email, selectedBabyId, reloadKey, usesPersonalGroup]);

  function reloadMyPage() {
    setMyPageLoading(true);
    setMyPageError("");
    setMyPageData(null);
    setReloadKey((key) => key + 1);
  }

  function selectBaby(babyId: number) {
    if (babyId === myPageData?.baby.babyId) return;
    setMyPageLoading(true);
    setMyPageError("");
    setMyPageData(null);
    setSelectedBabyId(babyId);
  }

  async function saveBaby(input: BabyProfileInput) {
    if (!myPageData || userId === null || myPageData.ownerId !== userId) throw new Error("관리자만 아기 정보를 수정할 수 있어요.");
    const { baby } = myPageData;
    const { babyId } = baby;
    const { name, birthDate, photoUrl } = input;
    if (name !== baby.name || birthDate !== baby.birthDate) {
      const saved = await updateBaby(babyId, { name, birthDate });
      setBabies(previous => previous.map(item => item.babyId === babyId ? saved : item));
      setMyPageData(previous => previous?.baby.babyId === babyId ? { ...previous, baby: { ...previous.baby, ...saved } } : previous);
    }
    if (photoUrl === undefined || photoUrl === (baby.photoUrl ?? "")) return;

    let savedPhotoUrl = photoUrl;
    if (photoUrl) {
      const photo = await (await fetch(photoUrl)).blob();
      await uploadBabyPhoto(babyId, photo);
      savedPhotoUrl = await getBabyPhoto(babyId)
        .then(photo => photo ? readPhotoUrl(photo) : photoUrl)
        .catch(() => photoUrl);
    } else {
      await deleteBabyPhoto(babyId);
    }
    clearStoredBabyPhoto(userId, babyId);
    setMyPageData(previous => previous?.baby.babyId === babyId ? { ...previous, baby: { ...previous.baby, photoUrl: savedPhotoUrl } } : previous);
  }

  async function registerBaby(input: BabyInput) {
    if (userId === null) throw new Error("아기를 등록하려면 로그인해주세요.");
    const baby = await createBaby(input);
    setMyPageLoading(true);
    setSelectedBabyId(baby.babyId);
  }

  const showHeaderPreview = ENABLE_HEADER_PREVIEW && headerPreviewPaths.includes(pathname);
  const showHomeTabs = pathname === "/voice-record" || pathname === "/cry-analysis";
  const redesignCare = showHomeTabs || pathname === "/care-record";
  const showMobileTitle = pathname === "/family";
  const isCalendarForm = ["/schedule", "/growth", "/vaccination"].some((path) => pathname.startsWith(path + "/"));
  const showHeader = redesignCare || pathname.startsWith("/ai-report") || showHeaderPreview;
  const activeBaby = myPageData?.baby ?? (selectedBabyId === null ? babies[0] : babies.find((baby) => baby.babyId === selectedBabyId));
  const activeBabyId = userId === null ? undefined : activeBaby?.babyId;
  const calendarSection = pathname.split("/")[1];
  const onCalendar = calendarSection === "schedule";
  const { growth, vaccinations, schedules } = useCalendarRecords(
    activeBaby, selectedDate, userId !== null && !myPageLoading,
    onCalendar || calendarSection === "vaccination",
    onCalendar || calendarSection === "growth",
    onCalendar,
  );
  const { height, offsetTop, hideFooter, finishEditing } =
    useInputViewport(containerRef);

  function startHomeSwipe(event: PointerEvent<HTMLDivElement>) {
    homeSwipe.current = null;
    if (!showHomeTabs || event.pointerType !== "touch" || !event.isPrimary) return;
    const target = event.target;
    if (!(target instanceof Element) ||
      !target.closest(".babi-screen--voice-idle") ||
      target.closest("button, a, input, textarea, select, [contenteditable]")) return;
    homeSwipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function endHomeSwipe(event: PointerEvent<HTMLDivElement>) {
    const start = homeSwipe.current;
    homeSwipe.current = null;
    if (!start || start.id !== event.pointerId) return;

    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0 && pathname === "/voice-record") navigate("/cry-analysis", { replace: true });
    if (dx > 0 && pathname === "/cry-analysis") navigate("/voice-record", { replace: true });
  }

  function closeScheduleForm() {
    finishEditing();
    navigate("/schedule", { replace: true });
  }

  async function saveSchedule(draft: ScheduleDraft) {
    if (!activeBabyId || myPageLoading) throw new Error("아기를 먼저 선택해주세요.");
    await createSchedule(activeBabyId, draft);
    setSelectedDate(draft.scheduledDate);
    schedules.refresh();
    setScheduleToast(value => value + 1);
    closeScheduleForm();
  }

  async function editSchedule(id: number, draft: ScheduleDraft) {
    if (!activeBabyId || myPageLoading) throw new Error("아기를 먼저 선택해주세요.");
    await updateSchedule(activeBabyId, id, draft);
    setSelectedDate(draft.scheduledDate);
    schedules.refresh();
  }

  async function removeSchedule(id: number) {
    if (!activeBabyId || myPageLoading) throw new Error("아기를 먼저 선택해주세요.");
    await deleteSchedule(activeBabyId, id);
    schedules.refresh();
  }

  function closeGrowthForm() {
    finishEditing();
    navigate("/growth", { replace: true });
  }

  async function addGrowthRecord(record: GrowthDraft) {
    if (!activeBabyId || myPageLoading) throw new Error("아기를 먼저 선택해주세요.");
    await createGrowthRecord(activeBabyId, record);
    growth.refresh();
    closeGrowthForm();
  }

  function closeVaccinationForm() {
    finishEditing();
    navigate("/vaccination", { replace: true });
  }

  async function saveVaccination(scheduleId: number | undefined, draft: VaccinationDraft) {
    if (!activeBabyId || myPageLoading) throw new Error("아기를 먼저 선택해주세요.");
    if (scheduleId === undefined) await createVaccination(activeBabyId, draft);
    else await updateVaccination(activeBabyId, scheduleId, draft);
    setSelectedDate((date) => draft.scheduledDate > date ? draft.scheduledDate : date);
    vaccinations.refresh();
    closeVaccinationForm();
  }

  async function changeVaccinationStatus(id: number, completedDate: string | null) {
    if (!activeBabyId || myPageLoading) throw new Error("아기를 먼저 선택해주세요.");
    await setVaccinationCompleted(activeBabyId, id, completedDate);
    vaccinations.refresh();
  }

  async function removeVaccination(id: number) {
    if (!activeBabyId || myPageLoading) throw new Error("아기를 먼저 선택해주세요.");
    await deleteVaccination(activeBabyId, id);
    vaccinations.refresh();
  }

  function closeHandoff() {
    finishEditing();
    setHandoffTrigger(null);
  }

  const anchoredToasts = <>
    {scheduleToast > 0 && <CareToast inline key={scheduleToast} message="일정이 등록됐어요" tone="success" onExpire={() => setScheduleToast(value => value === scheduleToast ? 0 : value)} />}
    {handoffToast > 0 && <CareToast inline key={handoffToast} message="인계 내용을 전달했어요" tone="success" onExpire={() => setHandoffToast(value => value === handoffToast ? 0 : value)} />}
    {permissionToast > 0 && <CareToast inline target={permissionToastTarget} key={`permission-${permissionToast}`} message={ACTION_DENIED_MESSAGE} tone="error" onExpire={() => setPermissionToast(value => value === permissionToast ? 0 : value)} />}
  </>;

  return (
    <div
      ref={containerRef}
      data-babi-layout
      data-header-preview={showHeaderPreview || undefined}
      data-redesign-home={redesignCare || undefined}
      className="fixed right-0 left-0 mx-auto flex w-full max-w-[402px] flex-col overflow-hidden bg-[#f7f8f9] shadow-[0_0_24px_rgba(0,0,0,0.08)]"
      style={{ top: offsetTop, height: height || "100dvh" }}
    >
      <div data-app-header className={showHeader ? "shrink-0" : "hidden"}>
        <Header
          baby={activeBaby ?? { babyId: 0, name: "아기를 등록해주세요" }}
          babies={babies}
          onBabyChange={selectBaby}
          babyLoading={myPageLoading}
          notifications={[]}
          onHandoff={setHandoffTrigger}
        />
      </div>
      {showMobileTitle && <header className="mobile-page-heading"><h1>마이페이지</h1></header>}
      <div data-toast-anchor className="relative z-30">{anchoredToasts}</div>
      {showHomeTabs && (
        <nav className="babi-voice-tabs" aria-label="홈 기능">
          <NavLink to="/voice-record" end>음성 기록</NavLink>
          <NavLink to="/cry-analysis" end>울음소리 분석</NavLink>
        </nav>
      )}
      <div
        data-home-mode={showHomeTabs || undefined}
        className="relative min-h-0 flex-1 overflow-hidden"
        onPointerDown={startHomeSwipe}
        onPointerUp={endHomeSwipe}
        onPointerCancel={() => { homeSwipe.current = null; }}
      >
        <Routes>
          <Route path="/" element={<Navigate to="/voice-record" replace />} />
          <Route path="/voice-record" element={activeBabyId || myPageLoading
            ? <VoiceRecordView key={activeBabyId ?? "loading"} babyId={myPageLoading ? null : activeBabyId ?? null} />
            : myPageError === ACCESS_DENIED_MESSAGE ? <main className="care-view"><PermissionDenied /></main> : <main className="care-view justify-center text-center">
                  <h1>{myPageError ? "아기 정보를 확인할 수 없어요" : "아기를 먼저 등록해주세요"}</h1>
                  {myPageError && <p role="alert" className="care-subtitle">{myPageError}</p>}
                  <Link to="/family" className="mt-5 underline">아기와 가족 그룹 확인</Link>
              </main>} />
          <Route path="/activity-recommend" element={<ActivityRecommendView />} />
          <Route path="/cry-analysis" element={<CryAnalysisView key={activeBabyId} babyId={activeBabyId} />} />
          <Route path="/ai-report" element={myPageLoading ? <div className="loading-page-body"><LoadingSkeleton label="육아 리포트 로딩 중" /></div> : <AiReportPage key={myPageData?.baby.babyId ?? selectedBabyId ?? "no-baby"} babyId={userId === null ? undefined : myPageData?.baby.babyId ?? babies.find((baby) => baby.babyId === selectedBabyId)?.babyId} babyName={myPageData?.baby.name} />} />
          <Route path="/ai-report/records" element={myPageLoading ? <div className="loading-page-body"><LoadingSkeleton label="리포트 기록 로딩 중" /></div> : <AiReportHistoryPage babyId={myPageData?.baby.babyId} babyName={myPageData?.baby.name} />} />
          <Route path="/family" element={<SessionBoundary><RequireSession><MyPage key={myPageData?.baby.babyId ?? "no-baby"} onGroupChanged={(left) => { if (left) setSelectedBabyId(null); reloadMyPage(); }} onJoined={(babyId) => { setSelectedBabyId(babyId); reloadMyPage(); }} data={myPageData} userId={userId} email={email} loading={myPageLoading} error={myPageError} onRetry={reloadMyPage} onSaveBaby={saveBaby} onCreateBaby={registerBaby} /></RequireSession></SessionBoundary>} />
          <Route path="/family/integration" element={<Navigate to="/family/manage" replace />} />
          <Route path="/family/manage" element={<FamilyAccountManagement token={token} onBabyChange={selectBaby} selectedBabyId={selectedBabyId ?? myPageData?.baby.babyId} />} />
          <Route
            path="/care-record"
            element={myPageLoading ? <div className="loading-page-body"><LoadingSkeleton variant="list" label="육아 기록 로딩 중" /></div> : <CareRecordPage key={myPageData?.baby.babyId ?? "no-baby"} babyId={myPageData?.baby.babyId ?? null} babyName={myPageData?.baby.name} onFinishEditing={finishEditing} />}
          />
          <Route
            path="/schedule"
            element={
              <SchedulePage
                schedules={schedules.items}
                onUpdate={editSchedule}
                onDelete={removeSchedule}
                canAdd={Boolean(activeBabyId) && !myPageLoading}
                records={growth.items}
                vaccinations={vaccinations.items}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                loading={myPageLoading || growth.loading || vaccinations.loading || schedules.loading}
                showEmpty={Boolean(activeBabyId) && !growth.error && !vaccinations.error && !schedules.error}
                status={<>
                  {!myPageLoading && !activeBabyId && <p className="app-empty">{myPageError || "아기를 먼저 등록해주세요."}</p>}
                  <CalendarLoadError label="일정" error={schedules.error === ACCESS_DENIED_MESSAGE && growth.error === ACCESS_DENIED_MESSAGE ? "" : schedules.error} onRetry={schedules.refresh} />
                  <CalendarLoadError label="성장 기록" error={growth.error} onRetry={growth.refresh} />
                  <CalendarLoadError label="예방접종" error={vaccinations.error === ACCESS_DENIED_MESSAGE && growth.error === ACCESS_DENIED_MESSAGE ? "" : vaccinations.error} onRetry={vaccinations.refresh} />
                </>}
              />
            }
          />
          <Route path="/schedule/new" element={
            <CalendarGate babyId={activeBabyId} babyLoading={myPageLoading} babyError={myPageError} label="일정">
              <ScheduleForm key={activeBabyId} date={selectedDate} onSave={saveSchedule} onClose={closeScheduleForm} />
            </CalendarGate>
          } />
          <Route path="/growth" element={
            <CalendarGate babyId={activeBabyId} babyLoading={myPageLoading} babyError={myPageError} label="성장 기록" data={growth}>
              <GrowthPage key={activeBabyId} babyId={activeBabyId!} records={growth.items} />
            </CalendarGate>
          } />
          <Route
            path="/growth/new"
            element={
              <CalendarGate babyId={activeBabyId} babyLoading={myPageLoading} babyError={myPageError} label="성장 기록">
                <GrowthForm key={activeBabyId} onSave={addGrowthRecord} onClose={closeGrowthForm} />
              </CalendarGate>
            }
          />
          <Route
            path="/growth/:recordId"
            element={
              <CalendarGate babyId={activeBabyId} babyLoading={myPageLoading} babyError={myPageError} label="성장 기록" data={growth}>
                <GrowthDetailPage babyId={activeBabyId!} records={growth.items} onClose={closeGrowthForm} />
              </CalendarGate>
            }
          />
          <Route path="/growth/:recordId/edit" element={<LegacyGrowthDetail />} />
          <Route
            path="/vaccination"
            element={
              <CalendarGate babyId={activeBabyId} babyLoading={myPageLoading} babyError={myPageError} label="예방접종" data={vaccinations} loadingView={<VaccinationPageSkeleton />}>
                <VaccinationPage key={activeBabyId} schedules={vaccinations.items} onChangeStatus={changeVaccinationStatus} onDelete={removeVaccination} />
              </CalendarGate>
            }
          />
          <Route
            path="/vaccination/new"
            element={
              <CalendarGate babyId={activeBabyId} babyLoading={myPageLoading} babyError={myPageError} label="예방접종">
                <VaccinationForm key={activeBabyId} onSave={draft => saveVaccination(undefined, draft)} onClose={closeVaccinationForm} />
              </CalendarGate>
            }
          />
          <Route
            path="/vaccination/:scheduleId/edit"
            element={
              <CalendarGate babyId={activeBabyId} babyLoading={myPageLoading} babyError={myPageError} label="예방접종" data={vaccinations}>
                <VaccinationEditPage schedules={vaccinations.items} onSave={saveVaccination} onClose={closeVaccinationForm} />
              </CalendarGate>
            }
          />
          <Route
            path="*"
            element={
              <main className="flex h-full flex-col items-center justify-center gap-4 px-5 text-center text-[#43545e]">
                <h1 className="text-lg font-bold">페이지를 찾을 수 없어요</h1>
                <Link
                  to="/ai-report"
                  className="rounded-xl bg-white px-4 py-3 text-sm text-[#399fff]"
                >
                  AI 육아 리포트로 이동
                </Link>
              </main>
            }
          />
        </Routes>
      </div>
      {!hideFooter && !isCalendarForm && (
        <div data-app-footer className="relative shrink-0">
          <Footer />
        </div>
      )}
      {handoffTrigger && (
        <HandoffDialog
          trigger={handoffTrigger}
          babyId={userId === null ? undefined : myPageData?.baby.babyId ?? babies.find((baby) => baby.babyId === selectedBabyId)?.babyId}
          onClose={closeHandoff}
          onDenied={() => { closeHandoff(); setPermissionToastTarget(null); setPermissionToast(value => value + 1); }}
          onDelivered={() => { closeHandoff(); setHandoffToast(value => value + 1); }}
          height={height}
          offsetTop={offsetTop}
        />
      )}
    </div>
  );
}

function CalendarLoadError({ label, error, onRetry }: { label: string; error: string; onRetry: () => void }) {
  if (!error) return null;
  if (error === ACCESS_DENIED_MESSAGE) return <PermissionDenied />;
  return <div className="app-empty">
    <p role="alert">{label} · {error}</p>
    <button type="button" className="mt-2 underline" onClick={onRetry}>다시 불러오기</button>
  </div>;
}

function CalendarGate({ babyId, babyLoading, babyError, label, data, loadingView, children }: {
  babyId?: number;
  babyLoading: boolean;
  babyError: string;
  label: string;
  data?: { loading: boolean; error: string; ready: boolean; refresh: () => void };
  loadingView?: ReactNode;
  children: ReactNode;
}) {
  if (babyId && !babyLoading && (!data || data.ready && !data.error)) return children;
  if ((babyLoading || data?.loading) && loadingView) return loadingView;
  if ((babyLoading || data?.loading) && label === "성장 기록" && data) return <GrowthPageSkeleton />;
  return <main className="calendar-tab-page page-content-start min-h-0 p-5">
    <CalendarTabs />
    {babyLoading || data?.loading ? <LoadingSkeleton variant="list" label={`${label} 로딩 중`} />
      : !babyId ? babyError === ACCESS_DENIED_MESSAGE ? <PermissionDenied /> : <p className="app-empty">{babyError || "아기를 먼저 등록해주세요."}</p>
      : data && <CalendarLoadError label={label} error={data.error} onRetry={data.refresh} />}
  </main>;
}

function LegacyGrowthDetail() {
  const { recordId } = useParams();
  return <Navigate to={`/growth/${recordId}`} replace />;
}

function GrowthDetailPage({ babyId, records, onClose }: { babyId: number; records: GrowthRecord[]; onClose: () => void }) {
  const { recordId } = useParams();
  const record = records.find((item) => String(item.id) === recordId);
  if (!record) return <Navigate to="/growth" replace />;
  return (
    <GrowthForm
      key={record.id}
      record={record}
      babyId={babyId}
      onClose={onClose}
    />
  );
}

function VaccinationEditPage({
  schedules,
  onSave,
  onClose,
}: {
  schedules: VaccinationRecord[];
  onSave: (scheduleId: number, draft: VaccinationDraft) => Promise<void>;
  onClose: () => void;
}) {
  const { scheduleId } = useParams();
  const schedule = schedules.find(
    (item) => String(item.vaccinationScheduleId) === scheduleId,
  );
  if (!schedule || !("scheduledDate" in schedule) || schedule.completed) return <Navigate to="/vaccination" replace />;
  return (
    <VaccinationForm
      key={schedule.vaccinationScheduleId}
      schedule={schedule}
      onSave={draft => onSave(schedule.vaccinationScheduleId, draft)}
      onClose={onClose}
    />
  );
}
