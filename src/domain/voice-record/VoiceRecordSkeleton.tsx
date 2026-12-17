import "./voice-home.css";

export default function VoiceRecordSkeleton() {
  return <section className="babi-screen babi-screen--voice babi-screen--voice-home voice-home-skeleton" role="status" aria-label="음성 기록 화면을 불러오는 중">
    <div className="voice-home-intro" aria-hidden="true">
      <div className="care-placeholder voice-home-skeleton-title" />
      <div className="care-placeholder voice-home-skeleton-subtitle" />
      <div className="voice-home-example">
        <div className="care-placeholder voice-home-skeleton-art" />
        <div className="voice-home-skeleton-examples">
          <div className="care-placeholder" />
          <div className="care-placeholder" />
        </div>
      </div>
    </div>
    <div className="babi-voice-controls" aria-hidden="true">
      <div className="care-placeholder voice-home-skeleton-mic" />
      <div className="care-placeholder voice-home-skeleton-hint" />
    </div>
  </section>;
}
