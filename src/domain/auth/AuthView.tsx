import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { sendSignupVerification, signup as signupAccount, verifySignupEmail } from "../../global/api/auth";
import Modal from "../../shared/components/Modal";
import { Brand } from "./WelcomeView";

const policySections = {
  이용약관: [
    ["서비스 소개", "서비스의 목적과 적용 범위를 입력하세요."],
    ["계정 및 서비스 이용", "가입과 서비스 이용에 관한 내용을 입력하세요."],
    ["문의처", "문의 방법과 담당 연락처를 입력하세요."],
  ],
  "개인정보 처리방침": [
    ["수집하는 개인정보", "수집하는 항목을 입력하세요."],
    ["개인정보 이용 목적", "항목별 이용 목적을 입력하세요."],
    ["보유 기간과 파기", "보유 기간과 파기 방법을 입력하세요."],
    ["개인정보 문의처", "담당 부서와 연락처를 입력하세요."],
  ],
} as const;

const signupSuccessNotice = "회원가입이 완료되었어요. 로그인해주세요.";

type Fields = { nickname: string; email: string; password: string; passwordConfirm: string };

export default function AuthView({ onLogin }: { onLogin: (email: string, password: string) => Promise<void> }) {
  const navigate = useNavigate();
  const location = useLocation();
  const signup = location.pathname === "/signup";
  const [fields, setFields] = useState<Fields>({ nickname: "", email: "", password: "", passwordConfirm: "" });
  const [policy, setPolicy] = useState<keyof typeof policySections | null>(null);
  const [pending, setPending] = useState(false);
  const [visiblePasswords, setVisiblePasswords] = useState({ password: false, passwordConfirm: false });
  const [error, setError] = useState("");
  const [verificationEmail, setVerificationEmail] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  const [code, setCode] = useState("");
  const [expiresAt, setExpiresAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const busy = useRef(false);
  const showSignupSuccess = !signup && location.state?.notice === signupSuccessNotice;
  const passwordsMatch = fields.passwordConfirm !== "" && fields.password === fields.passwordConfirm;
  const canSignUp = Boolean(fields.nickname.trim() && passwordsMatch && verificationToken && verificationEmail === fields.email.trim());

  useEffect(() => {
    if (!expiresAt || verificationToken) return;
    const update = () => setRemaining(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    const interval = window.setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", update);
    };
  }, [expiresAt, verificationToken]);

  function changeScreen(value: boolean) {
    navigate((value ? "/signup" : "/login") + location.search, { state: { ...location.state, notice: undefined } });
  }

  async function run(action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      await action();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "요청을 처리하지 못했어요.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function sendCode() {
    return run(async () => {
      const email = fields.email.trim();
      await sendSignupVerification(email);
      setVerificationEmail(email);
      setVerificationToken("");
      setCode("");
      setRemaining(120);
      setExpiresAt(Date.now() + 120_000);
    });
  }

  function verifyCode() {
    return run(async () => {
      const result = await verifySignupEmail(verificationEmail, code);
      if (!result.verified || !result.verificationToken) {
        throw new Error("이메일 인증을 완료하지 못했어요. 인증번호를 확인해주세요.");
      }
      setVerificationToken(result.verificationToken);
    });
  }

  function resetVerification() {
    setVerificationEmail("");
    setVerificationToken("");
    setCode("");
    setExpiresAt(0);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      const email = fields.email.trim();
      if (signup) {
        if (!canSignUp) return;
        await signupAccount({ ...fields, email, nickname: fields.nickname.trim(), verificationToken });
        navigate(`/login${location.search}`, {
          replace: true,
          state: { notice: signupSuccessNotice },
        });
      } else {
        await onLogin(email, fields.password);
      }
    });
  }

  function field(name: keyof Fields, label: string, placeholder: string, type = "text") {
    const password = name === "password" || name === "passwordConfirm";
    const input = (
      <input
        className={`auth-redesign-input ${password ? "auth-redesign-input--password" : ""}`}
        name={name}
        aria-label={label}
        type={password && visiblePasswords[name] ? "text" : type}
        required
        minLength={password && signup ? 8 : undefined}
        maxLength={password && signup ? 20 : name === "nickname" ? 50 : name === "email" ? 320 : undefined}
        pattern={password && signup ? "[!-~]+" : undefined}
        title={password && signup ? "비밀번호는 영문·숫자·기호로 8~20자 입력해주세요." : undefined}
        autoComplete={password ? (signup ? "new-password" : "current-password") : name === "email" ? "email" : "nickname"}
        placeholder={placeholder}
        value={fields[name]}
        onChange={(event) => {
          const value = event.target.value;
          setFields((previous) => ({ ...previous, [name]: value }));
        }}
      />
    );
    if (name !== "password" && name !== "passwordConfirm") return input;

    return (
      <div className="auth-redesign-password">
        {input}
        <button type="button" aria-pressed={visiblePasswords[name]} aria-label={visiblePasswords[name] ? `${label} 숨기기` : `${label} 보기`}
          onClick={() => setVisiblePasswords((previous) => ({ ...previous, [name]: !previous[name] }))}>
          <img src="/auth/eye.png" width="20" height="20" alt="" />
        </button>
      </div>
    );
  }

  return (
    <main className="auth-redesign auth-redesign--form">
      <header><Brand /></header>
      <form onSubmit={submit} aria-label={signup ? "회원가입" : "로그인"} className="auth-redesign-form">
        {showSignupSuccess && <p role="status" className="auth-redesign-note">{signupSuccessNotice}</p>}
        {error && <p role="alert" className="auth-redesign-note auth-redesign-note--error">{error}</p>}
        <fieldset disabled={pending} className="auth-redesign-fields">
          {signup && field("nickname", "이름", "이름을 입력해주세요")}
          {signup ? (
            <div>
              {verificationEmail ? (
                <>
                  <div className="auth-redesign-row">
                    <input aria-label="인증번호" className="auth-redesign-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="인증번호를 입력해주세요" readOnly={Boolean(verificationToken)} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} />
                    <button type="button" className="auth-redesign-button" disabled={code.length !== 6 || remaining === 0 || Boolean(verificationToken)} onClick={verifyCode}>인증하기</button>
                  </div>
                  <div className="auth-redesign-meta">
                    <span role="status">{verificationToken ? "인증 완료 되었습니다." : remaining > 0 ? `남은 시간 ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}` : "인증번호가 만료됐어요."}</span>
                    {!verificationToken && <button type="button" onClick={sendCode}>재발송하기</button>}
                    <button type="button" onClick={resetVerification}>이메일 변경</button>
                  </div>
                </>
              ) : (
                <div className="auth-redesign-row">
                  {field("email", "이메일", "이메일을 입력해주세요", "email")}
                  <button type="button" className="auth-redesign-button" onClick={(event) => {
                    const emailInput = event.currentTarget.form?.elements.namedItem("email");
                    if (emailInput instanceof HTMLInputElement && emailInput.reportValidity()) void sendCode();
                  }}>인증번호 발송</button>
                </div>
              )}
            </div>
          ) : field("email", "이메일", "이메일을 입력해주세요", "email")}
          {field("password", "비밀번호", "비밀번호를 입력해주세요", "password")}
          {signup && (
            <div>
              {field("passwordConfirm", "비밀번호 확인", "비밀번호를 다시 입력해주세요", "password")}
              {fields.passwordConfirm && <p className={`auth-redesign-note ${passwordsMatch ? "" : "auth-redesign-note--error"}`}>{passwordsMatch ? "비밀번호가 일치합니다" : "비밀번호가 일치하지 않아요"}</p>}
            </div>
          )}
        </fieldset>
        <button type="submit" disabled={pending || (signup && !canSignUp)} className="auth-redesign-button auth-redesign-submit">
          {pending ? "처리 중…" : signup ? "회원가입" : "로그인"}
        </button>
        <p className="auth-redesign-switch">
          {signup ? "이미 계정이 있으신가요?" : "아직 계정이 없으신가요?"}
          <button type="button" disabled={pending} onClick={() => changeScreen(!signup)}>{signup ? "로그인" : "회원가입"}</button>
        </p>
      </form>
      {signup && <nav className="auth-policy-links" aria-label="약관 안내">
        <button type="button" onClick={() => setPolicy("이용약관")}>이용약관</button>
        <button type="button" onClick={() => setPolicy("개인정보 처리방침")}>개인정보 처리방침</button>
      </nav>}
      {signup && policy && <Modal title={policy} variant="page" onClose={() => setPolicy(null)}>
        <p className="auth-policy-note">작성용 양식</p>
        {policySections[policy].map(([heading, guide], index) => <section key={heading} className="auth-policy-section">
          <h3>{String(index + 1).padStart(2, "0")} {heading}</h3>
          <p>[{guide}]</p>
        </section>)}
      </Modal>}
    </main>
  );
}
