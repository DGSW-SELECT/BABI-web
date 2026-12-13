import "./LoadingSkeleton.css";

export default function LoadingSkeleton({ label, variant = "cards" }: {
  label: string;
  variant?: "inline" | "list" | "cards";
}) {
  return <div className={`loading-skeleton loading-skeleton--${variant}`} role="status" aria-label={label}>
    {variant === "inline" ? <span className="loading-skeleton-bar" aria-hidden="true" />
      : Array.from({ length: variant === "list" ? 3 : 2 }, (_, index) => (
        <div className="loading-skeleton-card" key={index} aria-hidden="true">
          {variant === "list" && <span className="loading-skeleton-avatar" />}
          <div className="loading-skeleton-lines">
            <span className="loading-skeleton-bar" />
            <span className="loading-skeleton-bar" />
            {variant === "cards" && <span className="loading-skeleton-bar" />}
          </div>
        </div>
      ))}
  </div>;
}
