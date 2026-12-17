export default function CareSkeleton({ result = false }: { result?: boolean }) {
  return <div className="care-skeleton" aria-hidden="true">
    <div className="care-placeholder care-placeholder--title" />
    {result && <div className="care-placeholder care-placeholder--subtitle" />}
    <div className="care-card">
      <div className="care-skeleton-line">
        <div className="care-placeholder care-placeholder--circle" />
        <div className="care-placeholder care-placeholder--text" />
      </div>
      {(result ? [0, 1, 2, 3] : [0, 1]).map(line =>
        <div key={line} className="care-placeholder care-placeholder--row" />
      )}
    </div>
    <div className="care-skeleton-actions">
      <div className="care-placeholder care-placeholder--button" />
      {result ? <div className="care-placeholder care-placeholder--button" /> : <div className="care-action-pair">
        <div className="care-placeholder care-placeholder--button" />
        <div className="care-placeholder care-placeholder--button" />
      </div>}
    </div>
  </div>;
}
