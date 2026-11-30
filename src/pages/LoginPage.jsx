import { useEffect, useRef, useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { FiMail, FiLock, FiEye, FiEyeOff } from "react-icons/fi";
import { FcGoogle } from "react-icons/fc";
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { auth } from "../firebase/config";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { resolveInteractiveLoginPath } from "../utils/postLoginRoute";
import { beginInteractiveLogin, clearSuccessfulLogin, markSuccessfulLogin } from "../utils/loginSuccess";
import { authenticatedFetch, verifyMenroSession } from "../services/authenticatedApi";
import { startGooglePopup } from "../services/googleRedirectAuth";
import {
  clearPendingSwitchRequest,
  peekPendingSwitchRequest,
  readSwitchAccountPrefill,
} from "../services/accountSwitch";
import {
  getAuthErrorMessage,
  hasNewGoogleSession,
  isGoogleCancellation,
  isGoogleUnsupportedBrowserError,
} from "../utils/authErrors";
import { GOOGLE_IN_APP_BROWSER_MESSAGE } from "../utils/inAppBrowser";

import menroLogo from "../assets/menrologo-transparent.png";
import "../styles/login.css";

const isFirebaseNetworkError = (error) =>
  error?.code === "auth/network-request-failed";

const wait = (milliseconds) =>
  new Promise((resolve) => window.setTimeout(resolve, milliseconds));

const signInWithNetworkRetry = async (email, password) => {
  try {
    return await signInWithEmailAndPassword(auth, email, password);
  } catch (error) {
    // Firebase occasionally reports a transient fetch failure even while the
    // browser is online. Retry once; genuine credential errors are never retried.
    if (!isFirebaseNetworkError(error) || navigator.onLine === false) {
      throw error;
    }

    await wait(500);
    return signInWithEmailAndPassword(auth, email, password);
  }
};

export default function LoginPage() {
  const signInInProgress = useRef(false);
  const googleAttempt = useRef(0);
  const mounted = useRef(true);
  const navigate = useNavigate();
  const location = useLocation();
  // Switch Account passes the chosen email in router state or an in-memory
  // hand-off only (never the URL, so it cannot reach server logs).
  const [switchRequest, setSwitchRequest] = useState(
    () => readSwitchAccountPrefill(location.state) || peekPendingSwitchRequest()
  );
  const [email, setEmail] = useState(switchRequest?.email || "");
  const [prefillLocationKey, setPrefillLocationKey] = useState(location.key);
  if (prefillLocationKey !== location.key) {
    // The login page may already be mounted (e.g. a route guard redirected
    // here first) when the switch request arrives.
    setPrefillLocationKey(location.key);
    const nextRequest = readSwitchAccountPrefill(location.state);
    if (nextRequest) {
      setSwitchRequest(nextRequest);
      setEmail(nextRequest.email);
    }
  }
  const [password, setPassword] =
    useState("");
  const [showPassword, setShowPassword] =
    useState(false);
  const [error, setError] =
    useState("");
  const [loading, setLoading] =
    useState(false);
  const [loginStage, setLoginStage] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [showInAppGuidance, setShowInAppGuidance] = useState(false);
  const { login, verificationRequired } = useAuth();
  const { success: showSuccess } = useToast();

  const [verificationSending, setVerificationSending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      googleAttempt.current += 1;
    };
  }, []);

  useEffect(() => {
    const message = location.state?.message;
    if (!message) return;
    showSuccess(message, { dedupeKey: `login-route:${message}` });
    const preservedState = { ...location.state };
    delete preservedState.message;
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: Object.keys(preservedState).length ? preservedState : null,
    });
  }, [location.pathname, location.search, location.state, navigate, showSuccess]);

  useEffect(() => {
    clearPendingSwitchRequest();
  }, []);

  useEffect(() => {
    if (!location.state?.switchAccount) return;
    // Drop the prefill from history state once it has been read.
    const preservedState = { ...location.state };
    delete preservedState.switchAccount;
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: Object.keys(preservedState).length ? preservedState : null,
    });
  }, [location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = window.setInterval(
      () => setResendCooldown((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (signInInProgress.current) return;

    setError("");

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail || !password) {
      setError(
        "Please fill in all fields."
      );
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    signInInProgress.current = true;
    beginInteractiveLogin();
    setLoading(true);
    setLoginStage("Signing in...");

    try {
      const credential = await signInWithNetworkRetry(
        normalizedEmail,
        password
      );

      setLoginStage("Continuing...");
      const userData = await verifyMenroSession(credential.user);

      markSuccessfulLogin(userData);
      login(userData, userData.role);
      navigate(resolveInteractiveLoginPath(userData), { replace: true, state: null });
    } catch (err) {
      clearSuccessfulLogin();
      console.error("Email sign in failed:", err?.code || err?.message);
      setError(getAuthErrorMessage(err, { online: navigator.onLine !== false }));
    } finally {
      signInInProgress.current = false;
      setLoading(false);
      setLoginStage("");
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser || verificationSending || resendCooldown > 0) return;
    setVerificationSending(true);
    try {
      const response = await authenticatedFetch("/auth/resend-verification", { method: "POST" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.message || "Unable to resend verification email.");
      setError("");
      showSuccess("A new verification email was sent. Verify your address, then sign in again.");
      setResendCooldown(60);
    } catch (resendError) {
      setError(resendError.message || "Unable to resend the verification email right now. Please try again later.");
    } finally {
      setVerificationSending(false);
    }
  };

  const handleGoogleLogin =
    async () => {
      if (signInInProgress.current) return;
      const attempt = ++googleAttempt.current;
      const isCurrentAttempt = () =>
        mounted.current && googleAttempt.current === attempt;
      const userBeforePopup = auth.currentUser;
      signInInProgress.current = true;
      beginInteractiveLogin();
      setError("");
      setLoading(true);
      setLoginStage("Continuing...");

      try {
        let firebaseUser = auth.currentUser;

        if (!firebaseUser?.providerData?.some(
          (provider) => provider.providerId === "google.com"
        )) {
          try {
            const result = await startGooglePopup();
            firebaseUser = result.user;
          } catch (popupError) {
            if (!isCurrentAttempt()) return;
            const authenticatedUser = auth.currentUser;
            if (hasNewGoogleSession(userBeforePopup, authenticatedUser)) {
              firebaseUser = authenticatedUser;
            } else if (isGoogleCancellation(popupError)) {
              clearSuccessfulLogin();
              console.info("Google sign-in was cancelled before authentication completed.");
              setError("");
              return;
            } else {
              throw popupError;
            }
          }
        }

        if (!isCurrentAttempt()) return;
        setLoginStage("Continuing...");
        const userData = await verifyMenroSession(firebaseUser);
        if (!isCurrentAttempt()) return;

        setError("");
        markSuccessfulLogin(userData);
        login(userData, userData.role);
        navigate(resolveInteractiveLoginPath(userData), { replace: true, state: null });
      } catch (err) {
        if (!isCurrentAttempt()) return;
        clearSuccessfulLogin();
        console.error("Google sign in failed:", err?.code || err?.message);
        if (isGoogleUnsupportedBrowserError(err)) {
          setShowInAppGuidance(true);
          setError("");
          return;
        }
        setError(getAuthErrorMessage(err, {
          provider: "google",
          online: navigator.onLine !== false,
        }));
      } finally {
        if (isCurrentAttempt()) {
          signInInProgress.current = false;
          setLoading(false);
          setLoginStage("");
        }
      }
    };

  const handleForgotPassword = async () => {
    setError("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) { setError("Please enter your email address first."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    setResetLoading(true);
    try {
      await sendPasswordResetEmail(auth, normalizedEmail);
      showSuccess("If this email uses a MENRO email/password account, Firebase sent a reset link. Google accounts should continue with Google.");
    } catch (resetError) {
      setError(resetError.code === "auth/invalid-email"
        ? "Please enter a valid email address."
        : "Unable to send a password reset email. If this account uses Google, sign in with Google instead.");
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-bg-shape login-bg-shape-one" />
      <div className="login-bg-shape login-bg-shape-two" />
      <div className="login-bg-shape login-bg-shape-three" />

      <main className="login-shell">
        <div className="login-brand">
          <img
            src={menroLogo}
            alt="MENRO Bulan logo"
            className="login-brand-logo"
          />

          <div className="login-brand-copy">
            <strong>MENRO</strong>
            <span>
              ENVIRONMENT OFFICE · BULAN
            </span>
          </div>
        </div>

        <section className="login-card">
          <div className="login-heading">
            <h1>
              Welcome <em>back.</em>
            </h1>

            <p>
              {switchRequest?.mode === "switch"
                ? "Enter your password to continue with this account."
                : switchRequest?.mode === "add"
                  ? "Sign in with another account to add it to this device."
                  : "Sign in to access the reforestation monitoring system."}
            </p>
          </div>

          <div className="login-divider" />

          {error && (
            <div className="login-error">
              <FiLock size={13} />
              <span>{error}</span>
            </div>
          )}

          {(verificationRequired || error === "Please verify your email address before continuing.") && auth.currentUser && (
            <button type="button" className="login-forgot-button" onClick={handleResendVerification} disabled={verificationSending || resendCooldown > 0}>
              {verificationSending
                ? "Sending verification email..."
                : resendCooldown > 0
                  ? `Resend available in ${resendCooldown}s`
                  : "Resend verification email"}
            </button>
          )}

          <form
            className="login-form"
            onSubmit={handleLogin}
          >
            <div className="login-field">
              <div className="login-label">
                <label htmlFor="login-email">Email Address</label>
              </div>

              <div className="login-input-wrap">
                <FiMail
                  size={15}
                  className="login-input-icon"
                />

                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) =>
                    setEmail(
                      e.target.value
                    )
                  }
                  className="login-input"
                />
              </div>
            </div>

            <div className="login-field">
              <div className="login-label login-password-label">
                <label htmlFor="login-password">Password</label>
                <button type="button" className="login-forgot-button" onClick={handleForgotPassword} disabled={loading || resetLoading}>
                  {resetLoading ? "Sending..." : "Forgot password?"}
                </button>
              </div>

              <div className="login-input-wrap">
                <FiLock
                  size={15}
                  className="login-input-icon"
                />

                <input
                  id="login-password"
                  name="password"
                  type={
                    showPassword
                      ? "text"
                      : "password"
                  }
                  autoComplete="current-password"
                  autoFocus={switchRequest?.mode === "switch"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) =>
                    setPassword(
                      e.target.value
                    )
                  }
                  className="login-input login-password-input"
                />

                <button
                  type="button"
                  className="login-eye"
                  onClick={() =>
                    setShowPassword(
                      (previous) =>
                        !previous
                    )
                  }
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                >
                  {showPassword ? (
                    <FiEyeOff size={14} />
                  ) : (
                    <FiEye size={14} />
                  )}
                </button>
              </div>
            </div>

            <div className="login-remember">
              <input
                type="checkbox"
                id="remember"
                name="rememberMe"
              />

              <label htmlFor="remember">
                Remember me
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="login-primary-btn"
            >
              {loading
                ? loginStage || "Continuing..."
                : "Continue →"}
            </button>
          </form>

          <div className="login-separator">
            <span />
            <small>OR</small>
            <span />
          </div>

          <button
            type="button"
            className="login-google-btn"
            onClick={
              handleGoogleLogin
            }
            disabled={loading}
          >
            <FcGoogle size={17} />
            {loading ? loginStage || "Continuing..." : "Continue with Google"}
          </button>

          <div className="login-switch">
            Don't have an account?{" "}
            <Link to="/register">
              Create account
            </Link>
          </div>

          {showInAppGuidance && (
            <div className="login-guidance-backdrop" role="presentation">
              <section className="login-guidance-dialog" role="dialog" aria-modal="true" aria-labelledby="login-guidance-title" aria-describedby="login-guidance-message">
                <h2 id="login-guidance-title">Open MENRO in Chrome</h2>
                <p id="login-guidance-message">{GOOGLE_IN_APP_BROWSER_MESSAGE}</p>
                <button type="button" className="login-primary-btn" onClick={() => setShowInAppGuidance(false)} autoFocus>Close</button>
              </section>
            </div>
          )}
        </section>

        <footer className="login-footer">
          © 2025 MENRO BULAN, SORSOGON
        </footer>
      </main>

    </div>
  );
}
