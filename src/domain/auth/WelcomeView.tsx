import { useEffect, useState } from "react";
import type { MouseEvent } from "react";
import { useNavigate } from "react-router";
import { ButtonLink } from "../../shared/components/Button";
import { transitionAuthPage } from "./authTransition";
import "./auth-redesign.css";

export function Brand({ tagline = false }: { tagline?: boolean }) {
  return (
    <div className="auth-redesign-brand">
      <img src="/redesign/babi-auth-logo.png" alt="BABI" width="738" height="247" />
      {tagline && <p>AI 공동육아비서</p>}
    </div>
  );
}

export function SplashView() {
  return <main className="auth-redesign auth-redesign--splash"><Brand /></main>;
}

let welcomeShown = false;

export default function WelcomeView() {
  const navigate = useNavigate();
  const [animateEntry] = useState(() => !welcomeShown);
  useEffect(() => { welcomeShown = true; }, []);

  function openAuth(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const path = event.currentTarget.hash.slice(1);
    event.preventDefault();
    transitionAuthPage(() => navigate(path));
  }

  return (
    <main className={`auth-redesign auth-redesign--welcome${animateEntry ? " auth-redesign--welcome-entry" : ""}`}>
      <Brand tagline />
      <div className="auth-redesign-links">
        <ButtonLink to="/login" onClick={openAuth}>로그인</ButtonLink>
        <ButtonLink variant="secondary" to="/signup" onClick={openAuth}>회원가입</ButtonLink>
      </div>
    </main>
  );
}
