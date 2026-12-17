import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { sendSignupVerification, signup as signupAccount, verifySignupEmail } from "../../global/api/auth";
import Modal from "../../shared/components/Modal";
import { authPolicies } from "./authPolicies";
import { transitionAuthPage } from "./authTransition";
import "./auth-redesign.css";

const signupTitles = [
  "반가워요! 시작하기 전에\n약관을 확인해 주세요",
  "사용할 이메일을\n알려주세요",
  "받은 인증번호\n6자리를 적어주세요",
  "안전한 기록을 위해\n비밀번호를 만들어 주세요",
  "바비에서 사용할\n닉네임을 정해 주세요",
];

const signupSuccessNotice = "회원가입이 완료되었어요. 로그인해주세요.";

type Fields = { nickname: string; email: string; password: string; passwordConfirm: string };

export default function AuthView({ onLogin }: { onLogin: (email: string, password: string) => Promise<void> }) {
  const navigate = useNavigate();
  const location = useLocation();
  const signup = location.pathname === "/signup";
  const [fields, setFields] = useState<Fields>({ nickname: "", email: "", password: "", passwordConfirm: "" });
  const [policy, setPolicy] = useState<keyof typeof authPolicies | null>(null);
  const [step, setStep] = useState(0);
  const [stepDirection, setStepDirection] = useState<"forward" | "back">("forward");
  const [accepted, setAccepted] = useState({ terms: false, privacy: false });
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
  const acceptedAll = accepted.terms && accepted.privacy;
  const validPassword = /^[!-~]{8,20}$/.test(fields.password);
  const verifiedEmail = Boolean(verificationToken && verificationEmail === fields.email.trim());
  const canProceed = signup
    ? [acceptedAll, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim()), Boolean(verifiedEmail || (code.length === 6 && remaining > 0)), validPassword && passwordsMatch, Boolean(fields.nickname.trim() && verifiedEmail && acceptedAll && validPassword && passwordsMatch)][step]
    : Boolean(fields.email.trim() && fields.password);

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
    transitionAuthPage(() => navigate((value ? "/signup" : "/login") + location.search, { state: { ...location.state, notice: undefined } }));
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

  function changeStep(nextStep: number, direction: "forward" | "back" = "forward") {
    setStepDirection(direction);
    setStep(nextStep);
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
      changeStep(2);
    });
  }

  function verifyCode() {
    return run(async () => {
      const result = await verifySignupEmail(verificationEmail, code);
      if (!result.verified || !result.verificationToken) {
        throw new Error("이메일 인증을 완료하지 못했어요. 인증번호를 확인해주세요.");
      }
      setVerificationToken(result.verificationToken);
      changeStep(3);
    });
  }

  function resetVerification() {
    setVerificationEmail("");
    setVerificationToken("");
    setCode("");
    setExpiresAt(0);
    setRemaining(0);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canProceed || busy.current) return;
    if (signup && step < 4) {
      setError("");
      if (step === 1 && !verifiedEmail && (verificationEmail !== fields.email.trim() || remaining === 0)) {
        void sendCode();
      } else if (step === 2 && !verifiedEmail) {
        void verifyCode();
      } else {
        changeStep(step + 1);
      }
      return;
    }

    void run(async () => {
      const email = fields.email.trim();
      if (signup) {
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

  function back() {
    if (busy.current) return;
    if (signup && step > 0) {
      setError("");
      changeStep(step - 1, "back");
    } else {
      transitionAuthPage(() => navigate(`/${location.search}`, { state: { ...location.state, skipSplash: true } }), "back");
    }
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
          if (name === "email" && signup && value.trim() !== fields.email.trim()) resetVerification();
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
          <img src={visiblePasswords[name] ? "/redesign/auth-eye-off.svg" : "/redesign/auth-eye.svg"} width="18" height="18" alt="" />
        </button>
      </div>
    );
  }

  function agreement(key: "terms" | "privacy", label: keyof typeof authPolicies) {
    return (
      <div className="auth-step-agreement">
        <label>
          <input type="checkbox" checked={accepted[key]} onChange={(event) => {
            const checked = event.target.checked;
            setAccepted((previous) => ({ ...previous, [key]: checked }));
          }} />
          {label} 동의 (필수)
        </label>
        <button type="button" aria-label={`${label} 보기`} onClick={() => setPolicy(label)}>보기</button>
      </div>
    );
  }

  return (
    <main className={`auth-redesign auth-redesign--steps ${signup ? "" : "auth-redesign--login"}`}>
      <header className="auth-step-header">
        <button type="button" className="auth-step-back" aria-label="뒤로가기" disabled={pending} onClick={back}>
          <img src="/redesign/auth-back.svg" alt="" />
        </button>
        {signup && <div className="auth-step-progress" role="progressbar" aria-label="회원가입 진행 단계" aria-valuemin={1} aria-valuemax={5} aria-valuenow={step + 1}>
          {signupTitles.map((title, index) => <span key={title} data-complete={index <= step} />)}
        </div>}
      </header>
      <form onSubmit={submit} aria-label={signup ? "회원가입" : "로그인"} className="auth-step-form">
        <div className="auth-step-content">
          <div key={signup ? step : "login"} className={`auth-step-slide auth-step-slide--${stepDirection}`}>
            <h1>{signup ? signupTitles[step] : "이메일과 비밀번호로\n로그인해 주세요"}</h1>
        <fieldset disabled={pending} className="auth-redesign-fields">
          {!signup && <>
            {field("email", "이메일", "이메일", "email")}
            {field("password", "비밀번호", "비밀번호", "password")}
          </>}
          {signup && step === 0 && <div className="auth-step-agreements">
            <div className="auth-step-agreement auth-step-agreement--all">
              <label>
                <input type="checkbox" checked={acceptedAll} onChange={(event) => setAccepted({
                  terms: event.target.checked, privacy: event.target.checked,
                })} />
                약관 전체 동의
              </label>
            </div>
            {agreement("terms", "이용약관")}
            {agreement("privacy", "개인정보 처리방침")}
          </div>}
          {signup && step === 1 && field("email", "이메일", "이메일", "email")}
          {signup && step === 2 && <div>
            <div className="auth-step-code">
              <input aria-label="인증번호" className="auth-redesign-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6자리 숫자" readOnly={verifiedEmail} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} />
              {!verifiedEmail && <span role="timer" aria-label="인증번호 남은 시간">
                {`${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`}
              </span>}
            </div>
            <div className="auth-redesign-meta">
              <span>{verifiedEmail ? "인증이 완료되었어요." : remaining === 0 ? "인증번호가 만료됐어요." : "번호가 오지 않았나요?"}</span>
              {!verifiedEmail && <button type="button" onClick={sendCode}>재전송</button>}
            </div>
          </div>}
          {signup && step === 3 && <>
            <div>
              {field("password", "비밀번호", "비밀번호", "password")}
              <p className="auth-redesign-note">공백 없이 8~20자 (영문·숫자·특수문자 사용 가능)</p>
            </div>
            {field("passwordConfirm", "비밀번호 확인", "비밀번호 확인", "password")}
            {fields.passwordConfirm && !passwordsMatch && <p className="auth-redesign-note auth-redesign-note--error">비밀번호가 일치하지 않아요.</p>}
          </>}
          {signup && step === 4 && field("nickname", "닉네임", "닉네임")}
        </fieldset>
        {showSignupSuccess && <p role="status" className="auth-redesign-note">{signupSuccessNotice}</p>}
        {error && <p role="alert" className="auth-redesign-note auth-redesign-note--error">{error}</p>}
          </div>
        </div>
        <div className="auth-step-actions">
          {!signup && <p className="auth-redesign-switch">처음이신가요?<button type="button" disabled={pending} onClick={() => changeScreen(true)}>회원가입</button></p>}
          <button type="submit" disabled={pending || !canProceed} className="auth-redesign-button auth-redesign-submit">
            {pending ? "처리 중…" : !signup ? "로그인" : step === 4 ? "가입하기" : "다음"}
          </button>
        </div>
      </form>
      {signup && policy && <Modal title={policy} variant="page" onClose={() => setPolicy(null)}>
        {authPolicies[policy].map(({ heading, body }) => <section key={heading} className="auth-policy-section">
          <h3>{heading}</h3>
          <p>{body}</p>
        </section>)}
      </Modal>}
    </main>
  );
}
