import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Github,
  Globe,
  Info,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api, ApiRequestError } from "../api";
import { Brand } from "../components/Brand";
import { useAppStore } from "../store";
import type { AuthProviders, Notify } from "../types";
import { firstName, isValidEmail } from "../utils";

type Mode = "signin" | "signup" | "verify" | "forgot" | "reset";

const MODE_COPY: Record<Mode, { eyebrow: string; title: string; lead: string }> = {
  signin: {
    eyebrow: "Welcome back",
    title: "Sign in to your desk.",
    lead: "Your templates, documents, and audit trails are waiting in your private workspace.",
  },
  signup: {
    eyebrow: "Create an account",
    title: "Set up your private desk.",
    lead: "Use your email to create a free DocuSlate account. Your documents stay private to you.",
  },
  verify: {
    eyebrow: "Check your email",
    title: "Enter your 6-digit code.",
    lead: "We sent a short code to your email. It expires in 10 minutes.",
  },
  forgot: {
    eyebrow: "Reset password",
    title: "Forgot your password?",
    lead: "Enter the email for your account and we will send a 6-digit reset code.",
  },
  reset: {
    eyebrow: "New password",
    title: "Choose a new password.",
    lead: "Enter the 6-digit code from your email and a new password with at least 8 characters.",
  },
};

function errorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) return error.message;
  return "Something went wrong. Try again.";
}

export function AuthPage({ notify }: { notify: Notify }) {
  const { completeAuth } = useAppStore();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"submit" | "resend" | null>(null);
  const [providers, setProviders] = useState<AuthProviders | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((current) => (current <= 1 ? 0 : current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    let active = true;
    api
      .authProviders()
      .then((response) => {
        if (active) setProviders(response.providers);
      })
      .catch(() => {
        if (active) setProviders(null);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authError = params.get("authError");
    if (!authError) return;
    setError(authError);
    params.delete("authError");
    const query = params.toString();
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash || "#/"}`,
    );
  }, []);

  const copy = MODE_COPY[mode];
  const targetEmail = pendingEmail || email.trim().toLowerCase();

  function resetMessages() {
    setError(null);
    setNotice(null);
  }

  function switchMode(next: Mode) {
    resetMessages();
    setMode(next);
    setPassword("");
    setConfirm("");
    setCode("");
    setDevCode(null);
    setBusy(null);
    setShowPassword(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    resetMessages();

    if (mode === "signin") {
      const cleanEmail = email.trim().toLowerCase();
      if (!isValidEmail(cleanEmail)) {
        setError("Enter a valid email address.");
        return;
      }
      if (!password) {
        setError("Enter your password.");
        return;
      }
      setBusy("submit");
      try {
        const response = await api.login({ email: cleanEmail, password });
        completeAuth(response.user, response.config);
        notify(`Welcome back, ${firstName(response.user.name)}.`, "success");
      } catch (err) {
        if (
          err instanceof ApiRequestError &&
          err.code === "email_not_verified" &&
          err.extra.needsVerification
        ) {
          const nextEmail =
            typeof err.extra.email === "string" ? err.extra.email : cleanEmail;
          const nextDevCode =
            typeof err.extra.devCode === "string" ? err.extra.devCode : null;
          setPendingEmail(nextEmail);
          setEmail(nextEmail);
          setDevCode(nextDevCode);
          if (nextDevCode) setCode(nextDevCode);
          setMode("verify");
          setNotice(err.message);
          setCooldown(30);
          setPassword("");
        } else {
          setError(errorMessage(err));
        }
      } finally {
        setBusy(null);
      }
      return;
    }

    if (mode === "signup") {
      const cleanEmail = email.trim().toLowerCase();
      if (!name.trim()) {
        setError("Enter your name.");
        return;
      }
      if (!isValidEmail(cleanEmail)) {
        setError("Enter a valid email address.");
        return;
      }
      if (password.length < 8) {
        setError("Use a password with at least 8 characters.");
        return;
      }
      if (password !== confirm) {
        setError("The passwords do not match.");
        return;
      }
      setBusy("submit");
      try {
        const response = await api.register({
          name: name.trim(),
          email: cleanEmail,
          password,
        });
        if (response.needsVerification) {
          const nextEmail = response.email ?? cleanEmail;
          setPendingEmail(nextEmail);
          setEmail(nextEmail);
          setDevCode(response.devCode ?? null);
          if (response.devCode) setCode(response.devCode);
          setMode("verify");
          setNotice(response.message ?? "Enter the 6-digit code we sent to your email.");
          setCooldown(30);
          setPassword("");
          setConfirm("");
        } else if (response.user && response.config) {
          completeAuth(response.user, response.config);
          notify(
            response.message ?? "Account created. Welcome to DocuSlate.",
            "success",
          );
        } else {
          setMode("signin");
          setNotice(response.message ?? "Check your email to finish creating your account.");
        }
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setBusy(null);
      }
      return;
    }

    if (mode === "verify") {
      const cleanCode = code.trim();
      if (!/^\d{6}$/.test(cleanCode)) {
        setError("Enter the 6-digit code from the email.");
        return;
      }
      if (!isValidEmail(targetEmail)) {
        setError("Enter a valid email address.");
        return;
      }
      setBusy("submit");
      try {
        const response = await api.verify({ email: targetEmail, code: cleanCode });
        completeAuth(response.user, response.config);
        notify("Email verified. You're in.", "success");
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setBusy(null);
      }
      return;
    }

    if (mode === "forgot") {
      const cleanEmail = email.trim().toLowerCase();
      if (!isValidEmail(cleanEmail)) {
        setError("Enter a valid email address.");
        return;
      }
      setBusy("submit");
      try {
        const response = await api.forgotPassword({ email: cleanEmail });
        setPendingEmail(cleanEmail);
        setEmail(cleanEmail);
        setDevCode(response.devCode ?? null);
        if (response.devCode) setCode(response.devCode);
        setMode("reset");
        setNotice(response.message ?? "If that account exists, a reset code is on its way.");
        setCooldown(60);
        setPassword("");
        setConfirm("");
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setBusy(null);
      }
      return;
    }

    const cleanCode = code.trim();
    if (!isValidEmail(targetEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!/^\d{6}$/.test(cleanCode)) {
      setError("Enter the 6-digit code from the email.");
      return;
    }
    if (password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    setBusy("submit");
    try {
      const response = await api.resetPassword({
        email: targetEmail,
        code: cleanCode,
        password,
      });
      setMode("signin");
      setEmail(targetEmail);
      setPassword("");
      setConfirm("");
      setCode("");
      setDevCode(null);
      setNotice(response.message ?? "Password updated. Sign in with your new password.");
      notify("Password updated. Sign in with your new password.", "success");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function handleResend() {
    if (busy || cooldown > 0) return;
    resetMessages();
    const cleanEmail = mode === "verify" ? pendingEmail : email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy("resend");
    try {
      const response = await api.resendCode({
        email: cleanEmail,
        purpose: mode === "reset" ? "reset_password" : "verify_email",
      });
      setNotice(response.message ?? "A new code is on its way.");
      if (response.devCode) {
        setDevCode(response.devCode);
        setCode(response.devCode);
      }
      setCooldown(60);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const showEmail = mode === "verify" || mode === "reset";
  const showPasswordField =
    mode === "signin" || mode === "signup" || mode === "reset";
  const showConfirmField = mode === "signup" || mode === "reset";
  const showCodeField = mode === "verify" || mode === "reset";
  const submitLabel =
    busy === "submit"
      ? mode === "signin"
        ? "Signing in…"
        : mode === "signup"
          ? "Creating account…"
          : mode === "verify"
            ? "Verifying…"
            : mode === "forgot"
              ? "Sending code…"
              : "Updating password…"
      : mode === "signin"
        ? "Sign in"
        : mode === "signup"
          ? "Create account"
          : mode === "verify"
            ? "Verify and continue"
            : mode === "forgot"
              ? "Send reset code"
              : "Update password";

  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <Brand light />
        <div className="auth-aside-body">
          <span className="auth-kicker">
            <Sparkles size={14} /> Free · Open source · Private workspace
          </span>
          <h1 className="auth-hero">
            Sign it. Send it.
            <br />
            <em>Skip the invoice.</em>
          </h1>
          <p className="auth-hero-text">
            Ready-to-use agreements, secure signing links, and a clean audit trail.
            Your documents live in your private workspace, and the price is always
            zero.
          </p>
          <ul className="auth-points">
            <li>
              <ShieldCheck size={17} />
              <span>Private account with an HttpOnly session cookie and hashed passwords.</span>
            </li>
            <li>
              <CheckCircle2 size={17} />
              <span>Documents, signatures, and audit trails stored per account on the server.</span>
            </li>
            <li>
              <Sparkles size={17} />
              <span>AI review for your own templates, plus ten ready templates to start from.</span>
            </li>
          </ul>
        </div>
        <div className="auth-aside-foot">DocuSlate 1.0 · MIT License</div>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-mobile-brand">
            <Brand />
          </div>

          {mode === "verify" || mode === "reset" || mode === "forgot" ? (
            <button
              type="button"
              className="back-link auth-back"
              onClick={() => switchMode("signin")}
            >
              <ArrowLeft size={15} /> Back to sign in
            </button>
          ) : null}

          <div className="eyebrow">{copy.eyebrow}</div>
          <h2 className="auth-title">{copy.title}</h2>
          <p className="auth-lead">{copy.lead}</p>

          {mode === "verify" && targetEmail ? (
            <p className="auth-target">
              Code sent to <strong>{targetEmail}</strong>
            </p>
          ) : null}
          {mode === "reset" && targetEmail ? (
            <p className="auth-target">
              Reset code for <strong>{targetEmail}</strong>
            </p>
          ) : null}

          {notice && (
            <div className="auth-banner auth-banner-info" role="status">
              <Info size={16} />
              <span>{notice}</span>
            </div>
          )}
          {error && (
            <div className="auth-banner auth-banner-error" role="alert">
              <Info size={16} />
              <span>{error}</span>
            </div>
          )}
          {devCode && (mode === "verify" || mode === "reset") && (
            <div className="dev-code-banner">
              <div>
                <strong>Local email is in console mode.</strong>
                <span>
                  Your 6-digit code: <code>{devCode}</code>
                </span>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setCode(devCode)}
              >
                Use code
              </button>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {mode === "signup" && (
              <div className="field">
                <label className="field-label" htmlFor="auth-name">
                  Full name
                </label>
                <input
                  id="auth-name"
                  className="input"
                  type="text"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    resetMessages();
                  }}
                  placeholder="Alex Rivera"
                  autoComplete="name"
                  maxLength={80}
                  required
                />
              </div>
            )}

            {!showEmail && (
              <div className="field">
                <label className="field-label" htmlFor="auth-email">
                  Email address
                </label>
                <input
                  id="auth-email"
                  className="input"
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    resetMessages();
                  }}
                  placeholder="you@company.com"
                  autoComplete="email"
                  maxLength={254}
                  required
                />
              </div>
            )}

            {showCodeField && (
              <div className="field">
                <label className="field-label" htmlFor="auth-code">
                  6-digit code
                </label>
                <input
                  id="auth-code"
                  className="input auth-code-input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                    resetMessages();
                  }}
                  placeholder="000000"
                  autoComplete="one-time-code"
                  required
                />
                <div className="auth-resend-row">
                  <span>
                    {mode === "verify"
                      ? "The code expires in 10 minutes."
                      : "Didn't get it? You can ask for a new code."}
                  </span>
                  <button
                    type="button"
                    className="text-link auth-resend"
                    onClick={handleResend}
                    disabled={busy !== null || cooldown > 0}
                  >
                    {cooldown > 0
                      ? `Resend code in ${cooldown}s`
                      : busy === "resend"
                        ? "Sending…"
                        : "Resend code"}
                  </button>
                </div>
              </div>
            )}

            {showPasswordField && (
              <div className="field">
                <div className="auth-label-row">
                  <label className="field-label" htmlFor="auth-password">
                    {mode === "reset" ? "New password" : "Password"}
                  </label>
                  {mode === "signin" && (
                    <button
                      type="button"
                      className="text-link auth-forgot"
                      onClick={() => switchMode("forgot")}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="auth-input-wrap">
                  <input
                    id="auth-password"
                    className="input"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      resetMessages();
                    }}
                    placeholder={mode === "reset" ? "At least 8 characters" : "Your password"}
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    maxLength={128}
                    required
                  />
                  <button
                    type="button"
                    className="icon-btn auth-eye"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                {mode === "signup" && (
                  <div className="field-help">Use at least 8 characters.</div>
                )}
              </div>
            )}

            {showConfirmField && (
              <div className="field">
                <label className="field-label" htmlFor="auth-confirm">
                  {mode === "reset" ? "Confirm new password" : "Confirm password"}
                </label>
                <input
                  id="auth-confirm"
                  className="input"
                  type={showPassword ? "text" : "password"}
                  value={confirm}
                  onChange={(event) => {
                    setConfirm(event.target.value);
                    resetMessages();
                  }}
                  placeholder="Type your password again"
                  autoComplete="new-password"
                  maxLength={128}
                  required
                />
              </div>
            )}

            <button
              type="submit"
              className="btn btn-dark btn-lg btn-full auth-submit"
              disabled={busy !== null}
            >
              {submitLabel}
              {busy === "submit" ? null : <ArrowRight size={18} />}
            </button>
          </form>

          {(mode === "signin" || mode === "signup") &&
            providers &&
            (providers.google || providers.github) && (
              <div className="auth-oauth">
                <div className="auth-divider">
                  <span>or continue with</span>
                </div>
                <div className="auth-oauth-stack">
                  {providers.google && (
                    <a
                      className="btn btn-outline btn-full auth-oauth-btn"
                      href="/api/auth/oauth/google/start"
                    >
                      <Globe size={17} /> Continue with Google
                    </a>
                  )}
                  {providers.github && (
                    <a
                      className="btn btn-outline btn-full auth-oauth-btn"
                      href="/api/auth/oauth/github/start"
                    >
                      <Github size={17} /> Continue with GitHub
                    </a>
                  )}
                </div>
              </div>
            )}

          <div className="auth-switch">
            {mode === "signin" && (
              <>
                <span>New to DocuSlate?</span>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => switchMode("signup")}
                >
                  Create an account
                </button>
              </>
            )}
            {mode === "signup" && (
              <>
                <span>Already have an account?</span>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => switchMode("signin")}
                >
                  Sign in
                </button>
              </>
            )}
            {mode === "verify" && (
              <>
                <span>Wrong email address?</span>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => switchMode("signup")}
                >
                  Start over
                </button>
              </>
            )}
            {mode === "forgot" && (
              <>
                <span>Remembered your password?</span>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => switchMode("signin")}
                >
                  Sign in
                </button>
              </>
            )}
            {mode === "reset" && (
              <>
                <span>Remembered it?</span>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => switchMode("signin")}
                >
                  Sign in
                </button>
              </>
            )}
          </div>

          <p className="auth-fine">
            By continuing, you agree that DocuSlate is a free signing tool and not a
            law firm. Templates are starting points, not legal advice.
          </p>
        </div>
      </main>
    </div>
  );
}
