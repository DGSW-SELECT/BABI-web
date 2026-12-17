import "../../shared/components/LoadingSkeleton.css";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useLocation } from "react-router";
import CareToast from "../../shared/components/CareToast";
import PermissionDenied from "../../shared/components/PermissionDenied";
import { ACCESS_DENIED_MESSAGE, ACTION_DENIED_MESSAGE } from "../../global/api/sessionClient";
import Modal from "../../shared/components/Modal";
import VoiceInputModal from "../voice-record/VoiceInputModal";
import RecordForm from "./RecordForm";
import { isAddableCategory, type AddableCategory } from "./record-form-options";
import type { CareRecord, Category } from "./care-record-data";
import { createCareRecord, deleteCareRecord, listCareRecords, recordDateKey, updateCareRecord } from "./care-record-api";
import {
  parseRecordDate,
} from "./record-date";
import "./care-record.css";

const asset = (name: string) => `/record-assets/${name}.svg`;
const categories: { name: Category; icon: string; color: string }[] = [
  { name: "수유", icon: "feed", color: "#5fa8e8" },
  { name: "울음", icon: "cry", color: "#ffb091" },
  { name: "수면", icon: "sleep", color: "#a88be8" },
  { name: "체온", icon: "temperature", color: "#72c58a" },
];
const addCategories = categories.filter((item): item is typeof item & { name: AddableCategory } => isAddableCategory(item.name));

export default function CareRecordPage({
  onFinishEditing,
  babyId,
  babyName,
}: {
  onFinishEditing: () => void;
  babyId: number | null;
  babyName?: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [records, setRecords] = useState<CareRecord[]>([]);
  const [filter, setFilter] = useState<Category | "전체">("전체");
  const { search, state } = useLocation();
  const [dateKey, setDateKey] = useState(() => {
    const date = parseRecordDate(new URLSearchParams(search).get("date") ?? "") ?? new Date();
    return recordDateKey(date);
  });
  const [loadedWeeks, setLoadedWeeks] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const moreController = useRef<AbortController | null>(null);
  const [savedCount, setSavedCount] = useState(0);
  const [revision, setRevision] = useState(0);
  const [listError, setListError] = useState("");
  const [loading, setLoading] = useState(Boolean(babyId));
  const [pending, setPending] = useState(false);
  const saving = useRef(false);

  useEffect(() => {
    if (!babyId || !dateKey) return;
    const controller = new AbortController();
    const anchor = parseRecordDate(dateKey);
    if (!anchor) return;
    moreController.current?.abort();
    const dates = Array.from({ length: loadedWeeks * 7 }, (_, offset) => {
      const day = new Date(anchor);
      day.setDate(day.getDate() - offset);
      return recordDateKey(day);
    });
    Promise.all(dates.map(date => listCareRecords(babyId, date, controller.signal, filter)))
      .then((days) => { if (!controller.signal.aborted) setRecords(days.flat()); })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setListError(error instanceof Error ? error.message : "기록을 불러오지 못했어요.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); moreController.current?.abort(); };
    // Loaded weeks are refreshed after edits or deletions, but appending does not refetch them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [babyId, dateKey, revision, filter]);

  async function loadMore() {
    if (!babyId || loadingMore || moreController.current) return;
    const anchor = parseRecordDate(dateKey);
    if (!anchor) return;
    const controller = new AbortController();
    moreController.current = controller;
    setLoadingMore(true);
    setListError("");
    const dates = Array.from({ length: 7 }, (_, offset) => {
      const day = new Date(anchor);
      day.setDate(day.getDate() - loadedWeeks * 7 - offset);
      return recordDateKey(day);
    });
    try {
      const days = await Promise.all(dates.map(date => listCareRecords(babyId, date, controller.signal, filter)));
      if (!controller.signal.aborted) {
        setRecords(previous => [...previous, ...days.flat()]);
        setLoadedWeeks(previous => previous + 1);
      }
    } catch (error) {
      if (!controller.signal.aborted) setListError(error instanceof Error ? error.message : "이전 기록을 불러오지 못했어요.");
    } finally {
      if (moreController.current === controller) { moreController.current = null; setLoadingMore(false); }
    }
  }
  const [saveError, setSaveError] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<CareRecord | null>(null);
  const [deleting, setDeleting] = useState<CareRecord | null>(null);
  const [voiceInputId, setVoiceInputId] = useState<number | null>(null);
  const [voiceSaved, setVoiceSaved] = useState(0);
  const [category, setCategory] = useState<AddableCategory>("수유");
  const visibleRecords = records
    .filter(
      (record) =>
        record.babyId === babyId &&
        (filter === "전체" || record.category === filter),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const recordDates = Array.from(
    new Set(visibleRecords.map((record) => record.date)),
  ).sort(
    (a, b) =>
      (parseRecordDate(b)?.getTime() ?? 0) -
      (parseRecordDate(a)?.getTime() ?? 0),
  );

  function dateHeading(date: string) {
    const day = parseRecordDate(date);
    const label = day ? day.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" }) : date;
    return <h2>{label}</h2>;
  }

  if (!adding && listError === ACCESS_DENIED_MESSAGE) return <main className="record-app pt-12"><PermissionDenied /></main>;

  return (
    <div className="record-app relative w-full" data-adding={adding || undefined}>
      {voiceSaved > 0 && !voiceInputId && <CareToast key={`voice-${voiceSaved}`} message="음성 내용을 저장했어요" tone="success" />}
      <main aria-label={adding ? "기록 추가" : "기록관리"} className={adding ? "record-main record-add" : "record-main"}>
        {!adding && (savedCount > 0 || state?.careToast) && <CareToast key={savedCount} message={savedCount > 0 ? "육아 기록이 저장되었어요" : state.careToast} tone="success" />}
        {adding && <header className="record-header">
          {adding && (
            <button
              className="record-close"
              type="button"
              aria-label="기록 추가 닫기"
              onClick={() => {
                onFinishEditing();
                setAdding(false);
                setEditing(null);
                setSaveError("");
              }}
            >
              <img src={asset("close")} alt="" />
            </button>
          )}
          <h1>{editing ? "기록 수정" : "기록 추가"}</h1>
        </header>}
        <p className="sr-only">
          {babyName ?? "아기 선택"}의 공동 기록 · 모든 보호자의 기록을 함께 조회합니다.
        </p>
        {saveError && saveError !== ACTION_DENIED_MESSAGE && !deleting && (
          <p role="alert" className="record-save-error">
            {saveError}
          </p>
        )}
        {adding ? (
          <>
            {!editing && <div
              className="record-category-tabs"
              role="tablist"
              aria-label="추가할 기록 종류"
            >
              {addCategories.map((item) => (
                <button
                  key={item.name}
                  id={`record-tab-${item.icon}`}
                  type="button"
                  role="tab"
                  aria-selected={category === item.name}
                  aria-controls="record-form-panel"
                  tabIndex={category === item.name ? 0 : -1}
                  style={{ "--category-color": item.color } as CSSProperties}
                  className={category === item.name ? "selected" : ""}
                  onClick={() => setCategory(item.name)}
                  onKeyDown={(event) => {
                    if (
                      !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                        event.key,
                      )
                    )
                      return;
                    event.preventDefault();
                    const index = addCategories.findIndex(
                      (item) => item.name === category,
                    );
                    const next =
                      event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? addCategories.length - 1
                          : (index + (event.key === "ArrowRight" ? 1 : addCategories.length - 1)) % addCategories.length;
                    setCategory(addCategories[next].name);
                    document
                      .getElementById(`record-tab-${addCategories[next].icon}`)
                      ?.focus();
                  }}
                >
                  <img src={`/record-assets/${item.icon}-3d.png`} alt="" />
                  <span>{item.name}</span>
                </button>
              ))}
            </div>}
            <div
              id="record-form-panel"
              className="record-form-scroll"
              data-editing={editing ? "true" : undefined}
              data-input-scroll-container
              role="tabpanel"
              aria-labelledby={`record-tab-${addCategories.find((item) => item.name === category)?.icon}`}
            >
              {addCategories.filter(item => !editing || item.name === editing.category).map((item) => (
                <div key={item.name} hidden={category !== item.name}>
                  <RecordForm
                    category={item.name}
                    initial={editing?.editInput}
                    dateKey={dateKey}
                    pending={pending || !babyId}
                    onSave={async (input) => {
                      if (!babyId || saving.current) return;
                      saving.current = true;
                      setPending(true);
                      setSaveError("");
                      try {
                        if (editing) await updateCareRecord(babyId, editing, input);
                        else await createCareRecord(babyId, input);
                        setDateKey(recordDateKey(input.category === "수면" ? input.start : input.date));
                        setLoadedWeeks(1);
                        setRecords([]);
                        setLoading(true);
                        setListError("");
                        setRevision((previous) => previous + 1);
                        onFinishEditing();
                        setFilter("전체");
                        setAdding(false);
                        setEditing(null);
                        setSavedCount(count => count + 1);
                      } catch (error) {
                        setSaveError(error instanceof Error ? error.message : "기록을 저장하지 못했어요.");
                      } finally {
                        saving.current = false;
                        setPending(false);
                      }
                    }}
                  />
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            {!babyId && <p role="status">로그인하고 아기를 등록하거나 선택해주세요.</p>}
            {listError && <p role="alert">{listError}</p>}
            <nav
              className="record-category-tabs record-filters"
              aria-label="기록 필터"
            >
              {(["전체", "수유", "수면", "체온", "울음"] as const).map(
                (item) => {
                  return (
                    <button key={item} type="button" aria-pressed={filter === item}
                      className={filter === item ? "selected" : ""}
                      onClick={() => {
                        if (filter === item) return;
                        moreController.current?.abort();
                        moreController.current = null;
                        setLoadingMore(false);
                        setLoadedWeeks(1);
                        setRecords([]);
                        setListError("");
                        setLoading(Boolean(babyId));
                        setFilter(item);
                        scrollRef.current?.scrollTo({ top: 0 });
                      }}
                    >
                      <span>{item}</span>
                    </button>
                  );
                },
              )}
            </nav>
            <div
              className="record-list-scroll"
              ref={scrollRef}
              role="region"
              aria-label="기록 목록"
              tabIndex={0}
            >
              {loading ? <RecordListSkeleton />
                : visibleRecords.length === 0 ? (
                  babyId && !listError && <section className="record-day">
                    {dateHeading(dateKey)}
                    <p className="record-empty" role="status">
                      {filter === "전체" ? "조회한 기간에 기록이 없어요." : `조회한 기간에 ${filter} 기록이 없어요.`}
                    </p>
                  </section>
                ) : <div className="record-timeline">
                {recordDates.map((date) => {
                  const group = visibleRecords.filter(
                    (record) => record.date === date,
                  );
                  return (
                    group.length > 0 && (
                      <section
                        className="record-day"
                        key={date}
                        aria-label={`${date} 기록`}
                      >
                        {dateHeading(date)}
                        <ul>
                          {group.map((record) => (
                            <li className="record-entry" key={record.id}>
                              <img
                                className="record-marker"
                                data-category={record.category}
                                src={`/record-assets/${record.icon}-3d.png`}
                                alt=""
                              />
                              <article
                                className={`record-card record-card-${record.icon}`}
                                aria-label={record.title}
                              >
                                <div className="record-card-heading">
                                  <h3>{record.title}</h3>
                                  <span>{record.time}</span>
                                </div>
                                <p className="record-card-value">{record.value}</p>
                                {record.note && (
                                  <p className="record-card-note">
                                    {record.note}
                                  </p>
                                )}
                                <div className="record-card-footer">
                                  <p className="record-card-author" data-author-tone={Array.from(record.authorId).reduce((sum, character) => sum + character.charCodeAt(0), 0) % 4}>
                                    {record.authorName || "보호자"}
                                  </p>
                                  {(isAddableCategory(record.category) || record.voiceInputId) && <div className="record-card-actions">
                                    {record.voiceInputId && <button type="button" disabled={pending} onClick={() => setVoiceInputId(record.voiceInputId!)}>음성 원문</button>}
                                    {isAddableCategory(record.category) && <><button type="button" disabled={!record.editInput || pending} onClick={() => { setEditing(record); setCategory(record.category as AddableCategory); setSaveError(""); setAdding(true); }}>수정</button>
                                    <button type="button" disabled={pending} onClick={() => { setSaveError(""); setDeleting(record); }}>삭제</button></>}
                                  </div>}
                                </div>
                              </article>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )
                  );
                })}
              </div>}
              {babyId && !loading && <div className="record-more-wrap">
                <button type="button" className="record-more-button" disabled={loadingMore} onClick={loadMore}>
                  {loadingMore ? "불러오는 중…" : "더보기"}
                </button>
              </div>}
            </div>
            <button
              className="record-add-button"
              type="button"
              aria-label="기록 추가"
              onClick={() => {
                setEditing(null);
                setCategory(isAddableCategory(filter) ? filter : "수유");
                setAdding(true);
              }}
            >
              <img src={asset("plus")} alt="" />
            </button>
          </>
        )}
      </main>
      {babyId && voiceInputId !== null && <VoiceInputModal babyId={babyId} voiceInputId={voiceInputId} onClose={() => setVoiceInputId(null)} onSaved={() => { setVoiceInputId(null); setVoiceSaved(count => count + 1); }} />}
      {deleting && <Modal title="기록 삭제" closeDisabled={pending} onClose={() => { setDeleting(null); setSaveError(""); }}>
        <p className="text-sm leading-6 text-[#526687]">{deleting.category} 기록을 삭제할까요?</p>
        {saveError && saveError !== ACTION_DENIED_MESSAGE && <p role="alert" className="mt-3 text-sm text-red-700">{saveError}</p>}
        <div className="mt-5 flex gap-3">
          <button type="button" disabled={pending} onClick={() => { setDeleting(null); setSaveError(""); }} className="min-h-11 flex-1 rounded-xl border border-[#d6e1f5] bg-white text-sm font-semibold text-[#526687] disabled:opacity-50">취소</button>
          <button type="button" disabled={pending} onClick={async () => {
            if (!babyId || saving.current) return;
            saving.current = true; setPending(true); setSaveError("");
            try {
              await deleteCareRecord(babyId, deleting);
              setDeleting(null); setRecords([]); setLoading(true); setListError(""); setRevision(value => value + 1);
            } catch (error) {
              setSaveError(error instanceof Error ? error.message : "기록을 삭제하지 못했어요.");
            } finally { saving.current = false; setPending(false); }
          }} className="min-h-11 flex-1 rounded-xl bg-[#dc2626] text-sm font-semibold text-white disabled:opacity-50">{pending ? "삭제 중…" : "삭제"}</button>
        </div>
      </Modal>}
    </div>
  );
}

function RecordListSkeleton() {
  return <div className="record-timeline" role="status" aria-label="육아 기록 로딩 중">
    <section className="record-day" aria-hidden="true">
      <h2><span className="loading-skeleton-bar block h-[15px] w-20" /></h2>
      <ul>{[0, 1, 2].map(index => <li className="record-entry" key={index}>
        <span className="record-marker loading-skeleton-avatar" />
        <div className="record-card record-skeleton-card">
          <div className="flex justify-between gap-3"><span className="loading-skeleton-bar h-3 w-12" /><span className="loading-skeleton-bar h-3 w-12" /></div>
          <span className="loading-skeleton-bar mt-2 h-4 w-24" />
          <span className="loading-skeleton-bar mt-3 h-3 w-14" />
        </div>
      </li>)}</ul>
    </section>
  </div>;
}
