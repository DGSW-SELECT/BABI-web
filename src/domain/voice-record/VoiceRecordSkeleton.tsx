import "./voice-home.css";

export default function VoiceRecordSkeleton() {
  return <section className="babi-screen babi-screen--voice babi-screen--voice-home voice-home-skeleton" role="status" aria-label="음성 기록 화면을 불러오는 중">
    <div className="voice-home-intro" aria-hidden="true">
      <div className="care-placeholder voice-home-skeleton-title" />
      <div className="care-placeholder voice-home-skeleton-subtitle" />
      <div className="voice-home-example">
        <img src="/redesign/babi-wave.png" alt="" />
        <ul>
          <li>🍼 방금 분유 160ml 먹었어</li>
          <li>💤 2시부터 낮잠 자는 중이야</li>
        </ul>
      </div>
    </div>
    <div className="babi-voice-controls" aria-hidden="true">
      <div className="care-placeholder voice-home-skeleton-mic" />
      <div className="care-placeholder voice-home-skeleton-hint" />
    </div>
  </section>;
}
