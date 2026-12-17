import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import type { MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { ButtonLink } from "../../shared/components/Button";
import { transitionAuthPage } from "./authTransition";
import "./auth-redesign.css";

export function Brand({ tagline = false }: { tagline?: boolean }) {
  return (
    <div className="auth-redesign-brand">
      <img src="/redesign/wordmark.webp" alt="BABI" width="720" height="245" />
      {tagline && <p>AI 공동육아비서</p>}
    </div>
  );
}

export function SplashView() {
  return <main className="auth-redesign auth-redesign--splash"><Brand /></main>;
}

export default function WelcomeView() {
  const location = useLocation();
  const navigate = useNavigate();
  const skipSplash = location.state?.skipSplash === true;
  const [showSplash, setShowSplash] = useState(!skipSplash);

  useEffect(() => {
    if (skipSplash) return;
    const timer = window.setTimeout(() => {
      if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setShowSplash(false);
        return;
      }
      document.documentElement.dataset.splashTransition = "true";
      const transition = document.startViewTransition(() => flushSync(() => setShowSplash(false)));
      void transition.finished.finally(() => {
        delete document.documentElement.dataset.splashTransition;
      }).catch(() => undefined);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [skipSplash]);

  function openAuth(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const path = event.currentTarget.hash.slice(1);
    event.preventDefault();
    transitionAuthPage(() => navigate(path));
  }

  if (showSplash && !skipSplash) return <SplashView />;

  return (
    <main className="auth-redesign auth-redesign--welcome">
      <Brand tagline />
      <div className="auth-redesign-links">
        <ButtonLink to="/login" onClick={openAuth}>로그인</ButtonLink>
        <ButtonLink variant="secondary" to="/signup" onClick={openAuth}>회원가입</ButtonLink>
      </div>
    </main>
  );
}
