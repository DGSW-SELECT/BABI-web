import { useEffect, useState } from "react";

type Tone = "info" | "error" | "success";

export default function CareToast({ message, tone = "info", persistent = false }: {
  message: string;
  tone?: Tone;
  persistent?: boolean;
}) {
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (persistent) return;
    const timeout = window.setTimeout(() => setExpired(true), 3500);
    return () => window.clearTimeout(timeout);
  }, [persistent]);

  if (expired) return null;

  return <div className="care-toast" role={tone === "error" ? "alert" : "status"} data-persistent={persistent}>
    {tone !== "info" && <span aria-hidden="true">{tone === "error" ? "!" : "✓"}</span>}
    {message}
  </div>;
}
