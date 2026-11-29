import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { FiCheckCircle, FiEye, FiEyeOff, FiLock } from "react-icons/fi";
import { confirmPasswordReset, signOut, verifyPasswordResetCode } from "firebase/auth";
import { auth } from "../firebase/config";
import {
  getPasswordResetLinkError,
  readPasswordResetParams,
  validateNewPassword,
} from "../utils/passwordReset";

import menroLogo from "../assets/menrologo-transparent.png";
import "../styles/login.css";

const LINK_ERROR_CODES = new Set(["auth/expired-action-code", "auth/invalid-action-code"]);

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const { mode, oobCode, valid } = readPasswordResetParams(searchParams);
  const inFlight = useRef(false);
  const [linkState, setLinkState] = useState(() => (
    valid
      ? { status: "checking", email: "", message: "" }
      : { status: "invalid", email: "", message: "This password reset link is incomplete or invalid. Please request a new reset link." }
  ));
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!valid) return undefined;
    let active = true;
    verifyPasswordResetCode(auth, oobCode)
      .then((email) => {
        if (active) setLinkState({ status: "ready", email, message: "" });
      })
      .catch((verifyError) => {
        if (!active) return;
        setLinkState({
          status: LINK_ERROR_CODES.has(verifyError?.code) ? "invalid" : "unavailable",
          email: "",
          message: getPasswordResetLinkError(verifyError),
        });
      });
    return () => { active = false; };
  }, [valid, oobCode, attempt]);

  if (mode === "verifyEmail") {
    return <Navigate to={`/verify-email?${searchParams.toString()}`} replace />;
  }

  const retryCheck = () => {
    setLinkState({ status: "checking", email: "", message: "" });
    setAttempt((value) => value + 1);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (inFlight.current) return;

    const validationMessage = validateNewPassword(password, confirmPassword);
    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    inFlight.current = true;
    setError("");
    setSaving(true);
    try {
      await confirmPasswordReset(auth, oobCode, password);
      if (auth.currentUser?.email?.toLowerCase() === linkState.email.toLowerCase()) {
        await signOut(auth).catch(() => {});
      }
      setPassword("");
      setConfirmPassword("");
      setLinkState((current) => ({ ...current, status: "done" }));
    } catch (confirmError) {
      const message = getPasswordResetLinkError(confirmError);
      if (LINK_ERROR_CODES.has(confirmError?.code)) {
        setLinkState({ status: "invalid", email: "", message });
      } else {
        setError(message);
      }
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const heading = {
    checking: <>Checking <em>link...</em></>,
    ready: <>Reset <em>password.</em></>,
    done: <>Password <em>updated.</em></>,
    invalid: <>Link <em>problem.</em></>,
    unavailable: <>Link <em>problem.</em></>,
  }[linkState.status];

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

        <section className="login-card" aria-live="polite">
          <div className="login-heading">
            <h1>{heading}</h1>
            <p>
              {linkState.status === "checking" && "Verifying your password reset link..."}
              {linkState.status === "ready" && <>Create a new password for <strong>{linkState.email}</strong>.</>}
              {linkState.status === "done" && "Your password has been changed. Sign in with your new password."}
              {(linkState.status === "invalid" || linkState.status === "unavailable") && "We could not use this password reset link."}
            </p>
          </div>

          <div className="login-divider" />

          {(linkState.status === "invalid" || linkState.status === "unavailable") && (
            <>
              <div className="login-error" role="alert">
                <FiLock size={13} />
                <span>{linkState.message}</span>
              </div>
              {linkState.status === "unavailable" ? (
                <button type="button" className="login-primary-btn" onClick={retryCheck}>Try again</button>
              ) : (
                <Link className="login-primary-btn login-link-btn" to="/forgot-password">Request a new reset link</Link>
              )}
            </>
          )}

          {linkState.status === "done" && (
            <>
              <div className="login-notice" role="status">
                <FiCheckCircle size={13} />
                <span>Password reset successful.</span>
              </div>
              <Link className="login-primary-btn login-link-btn" to="/login">Continue to Login</Link>
            </>
          )}

          {linkState.status === "ready" && (
            <form className="login-form" onSubmit={handleSubmit} noValidate>
              {error && (
                <div className="login-error" role="alert">
                  <FiLock size={13} />
                  <span>{error}</span>
                </div>
              )}

              <div className="login-field">
                <div className="login-label">
                  <label htmlFor="reset-password">New Password</label>
                </div>
                <div className="login-input-wrap">
                  <FiLock size={15} className="login-input-icon" />
                  <input
                    id="reset-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={saving}
                    className="login-input login-password-input"
                  />
                  <button
                    type="button"
                    className="login-eye"
                    onClick={() => setShowPassword((previous) => !previous)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <FiEyeOff size={14} /> : <FiEye size={14} />}
                  </button>
                </div>
              </div>

              <div className="login-field">
                <div className="login-label">
                  <label htmlFor="reset-confirm-password">Confirm New Password</label>
                </div>
                <div className="login-input-wrap">
                  <FiLock size={15} className="login-input-icon" />
                  <input
                    id="reset-confirm-password"
                    name="confirmPassword"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Re-enter your new password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    disabled={saving}
                    className="login-input"
                  />
                </div>
              </div>

              <button type="submit" disabled={saving} className="login-primary-btn">
                {saving ? "Saving new password..." : error ? "Try again" : "Reset password"}
              </button>
            </form>
          )}

          <div className="login-switch">
            <Link to="/login">Back to login</Link>
          </div>
        </section>

        <footer className="login-footer">© 2025 MENRO BULAN, SORSOGON</footer>
      </main>
    </div>
  );
}
