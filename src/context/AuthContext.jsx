/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth } from "../firebase/config";
import {
  abortAuthenticatedRequests,
  resetMenroSessionRequest,
  verifyMenroSession,
} from "../services/authenticatedApi";
import { resetAccountScopedState } from "../services/accountSwitch";
import { rememberCurrentAccount } from "../services/rememberedAccountsStore";
import { publishNotifications } from "../utils/notificationRoutes";
import { clearPendingSubmission } from "../utils/pendingPlantingSubmission";
import { normalizeRole } from "../utils/roleRoutes";
import { clearSuccessfulLogin } from "../utils/loginSuccess";

function browserLocalStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// Drops everything that belongs to the account that just ended: pending
// authenticated requests, published notification data and temporary caches.
function clearAccountScopedState() {
  resetAccountScopedState({ abortRequests: abortAuthenticatedRequests, resetNotifications: () => publishNotifications([]), storage: browserLocalStorage() });
}

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const authRevision = useRef(0);
  const firebaseUid = useRef(null);

  useEffect(() => {
    // Remove credentials/profile state written by older frontend versions.
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("profile");

    return onAuthStateChanged(auth, async (firebaseUser) => {
      const revision = ++authRevision.current;
      const previousUid = firebaseUid.current;
      firebaseUid.current = firebaseUser?.uid || null;

      if (!firebaseUser) {
        if (revision !== authRevision.current) return;
        clearAccountScopedState();
        resetMenroSessionRequest();
        setCurrentUser(null);
        setUserRole(null);
        setVerificationRequired(false);
        setAuthLoading(false);
        return;
      }

      if (previousUid && previousUid !== firebaseUser.uid) {
        // Another account signed in (for example from another tab). Unmount the
        // previous account's screens before the new profile is verified.
        clearAccountScopedState();
        resetMenroSessionRequest();
        setCurrentUser(null);
        setUserRole(null);
        setAuthLoading(true);
      }

      try {
        const profile = await verifyMenroSession(firebaseUser);
        if (revision !== authRevision.current) return;
        const resolvedRole = normalizeRole(profile.role);
        setCurrentUser({ ...profile, role: resolvedRole });
        setUserRole(resolvedRole);
        rememberCurrentAccount(profile);
      } catch {
        if (revision !== authRevision.current) return;
        setCurrentUser(null);
        setUserRole(null);
        const providerIds = firebaseUser.providerData.map((provider) => provider.providerId);
        setVerificationRequired(
          providerIds.includes("password") && firebaseUser.emailVerified !== true
        );
      } finally {
        if (revision === authRevision.current) setAuthLoading(false);
      }
    });
  }, []);

  const login = (user, role) => {
    // A profile restore can start as soon as Firebase reports the sign-in.
    // Invalidate that request so a late failure cannot erase this verified login.
    authRevision.current += 1;
    const resolvedRole = normalizeRole(role || user.role);
    const userWithRole = { ...user, role: resolvedRole };
    setCurrentUser(userWithRole);
    setUserRole(resolvedRole);
    setVerificationRequired(false);
    setAuthLoading(false);
    rememberCurrentAccount(userWithRole);
  };

  const logout = async () => {
    clearPendingSubmission("participant-draft", auth.currentUser?.uid);
    clearSuccessfulLogin();
    authRevision.current += 1;
    clearAccountScopedState();
    resetMenroSessionRequest();
    await signOut(auth);
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    localStorage.removeItem("profile");
    setCurrentUser(null);
    setUserRole(null);
    setVerificationRequired(false);
  };

  return (
    <AuthContext.Provider value={{ currentUser, userRole, authLoading, verificationRequired, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
