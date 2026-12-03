import { useEffect, useState } from "react";
import { Link } from "react-router";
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
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowSplash(false), 900);
    return () => window.clearTimeout(timer);
  }, []);

  if (showSplash) return <SplashView />;

  return (
    <main className="auth-redesign auth-redesign--welcome">
      <Brand tagline />
      <div className="auth-redesign-links">
        <img src="/redesign/mascot-peek.png" alt="" className="auth-redesign-peek" />
        <Link className="auth-redesign-button" to="/login">로그인</Link>
        <Link className="auth-redesign-button auth-redesign-button--secondary" to="/signup">회원가입</Link>
      </div>
    </main>
  );
}
