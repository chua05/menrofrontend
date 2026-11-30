import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { FiCheckCircle, FiLock, FiMail } from "react-icons/fi";
import { auth } from "../firebase/config";
import { requestPasswordReset } from "../services/passwordReset";
import { validateResetEmail } from "../utils/passwordReset";

import menroLogo from "../assets/menrologo-transparent.png";
import "../styles/login.css";

const RESEND_COOLDOWN_SECONDS = 60;

export default function ForgotPasswordPage() {
  const location = useLocation();
  const inFlight = useRef(false);
  const [email, setEmail] = useState(() => String(location.state?.email || ""));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setInterval(
      () => setCooldown((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (inFlight.current) return;

    const validationMessage = validateResetEmail(email);
    if (validationMessage) {
      setNotice("");
      setError(validationMessage);
      return;
    }

    inFlight.current = true;
    setError("");
    setNotice("");
    setSending(true);
    try {
      const outcome = await requestPasswordReset(auth, email);
      if (outcome.status === "sent") {
        setNotice(outcome.message);
        setCooldown(RESEND_COOLDOWN_SECONDS);
      } else {
        setError(outcome.message);
      }
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  const buttonLabel = sending
    ? "Sending reset link..."
    : cooldown > 0
      ? `Resend available in ${cooldown}s`
      : notice
        ? "Resend reset link"
        : error
          ? "Try again"
          : "Send reset link";

  return (
    <div className="login-page">
      <div className="login-bg-shape login-bg-shape-one" />
      <div className="login-bg-shape login-bg-shape-two" />
      <div className="login-bg-shape login-bg-shape-three" />

      <main className="login-shell">
        <div className="login-brand">
          <img src={menroLogo} alt="MENRO Bulan logo" className="login-brand-logo" />
          <div className="login-brand-copy">
            <strong>MENRO</strong>
            <span>ENVIRONMENT OFFICE · BULAN</span>
          </div>
        </div>

        <section className="login-card">
          <div className="login-heading">
            <h1>Forgot <em>password?</em></h1>
            <p>
              Enter the email address of your MENRO account and we will send you
              a link to reset your password.
            </p>
          </div>

          <div className="login-divider" />

          <div aria-live="polite">
            {error && (
              <div className="login-error" role="alert">
                <FiLock size={13} />
                <span>{error}</span>
              </div>
            )}
            {notice && (
              <div className="login-notice" role="status">
                <FiCheckCircle size={13} />
                <span>{notice}</span>
              </div>
            )}
          </div>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <div className="login-field">
              <div className="login-label">
                <label htmlFor="forgot-email">Email Address</label>
              </div>
              <div className="login-input-wrap">
                <FiMail size={15} className="login-input-icon" />
                <input
                  id="forgot-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Enter your registered email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  aria-invalid={Boolean(error)}
                  disabled={sending}
                  className="login-input"
                />
              </div>
            </div>

            <button type="submit" disabled={sending || cooldown > 0} className="login-primary-btn">
              {buttonLabel}
            </button>
          </form>

          <div className="login-reset-hint">
            Accounts created with Google do not use a MENRO password. Continue with Google on the login page instead.
          </div>

          <div className="login-switch">
            Remembered your password? <Link to="/login">Back to login</Link>
          </div>
        </section>

        <footer className="login-footer">© 2025 MENRO BULAN, SORSOGON</footer>
      </main>
    </div>
  );
}
