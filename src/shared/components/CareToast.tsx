import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Tone = "info" | "error" | "success";

export default function CareToast({ message, tone = "info", persistent = false, inline = false, target, onExpire }: {
  message: string;
  tone?: Tone;
  persistent?: boolean;
  inline?: boolean;
  target?: Element | null;
  onExpire?: () => void;
}) {
  const [expired, setExpired] = useState(false);
  const onExpireRef = useRef(onExpire);
  useEffect(() => { onExpireRef.current = onExpire }, [onExpire]);

  useEffect(() => {
    if (persistent) return;
    const timeout = window.setTimeout(() => { setExpired(true); onExpireRef.current?.(); }, 3500);
    return () => window.clearTimeout(timeout);
  }, [persistent]);

  if (expired) return null;

  const toast = <div className="care-toast" role={tone === "error" ? "alert" : "status"} data-persistent={persistent}>
    {tone !== "info" && <span aria-hidden="true">{tone === "error" ? "!" : "✓"}</span>}
    {message}
  </div>;
  if (persistent) return toast;
  if (target?.isConnected) return createPortal(toast, target);
  if (inline) return toast;
  const dialogs = document.querySelectorAll('dialog[open]');
  const dialog = dialogs.item(dialogs.length - 1);
  if (dialog) return createPortal(toast, dialog);
  const anchor = document.querySelector('[data-toast-anchor]') ?? document.querySelector('[data-babi-layout]');
  return anchor ? createPortal(toast, anchor) : toast;
}
