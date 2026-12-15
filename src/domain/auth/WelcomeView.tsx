import { useEffect, useState } from "react";
import type { MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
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
  return <main className="auth-redesign auth-redesign--splash"><Brand tagline /></main>;
}

export default function WelcomeView() {
  const location = useLocation();
  const navigate = useNavigate();
  const skipSplash = location.state?.skipSplash === true;
  const [showSplash, setShowSplash] = useState(!skipSplash);

  useEffect(() => {
    if (skipSplash) return;
    const timer = window.setTimeout(() => setShowSplash(false), 900);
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
        <Link className="auth-redesign-button" to="/login" onClick={openAuth}>로그인</Link>
        <Link className="auth-redesign-button auth-redesign-button--secondary" to="/signup" onClick={openAuth}>회원가입</Link>
      </div>
    </main>
  );
}
