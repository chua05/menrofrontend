import { auth as fixtureAuth } from "./firebaseConfig.js";
export { default, googleProvider } from "./firebaseConfig.js";

export const auth = {
  authStateReady: fixtureAuth.authStateReady,
  onAuthStateChanged: fixtureAuth.onAuthStateChanged,
  get currentUser() {
    const user = fixtureAuth.currentUser;
    if (!user) return null;
    const account = new URLSearchParams(window.location.search).get("account");
    if (account === "switched") {
      return { uid: "switched-account", getIdToken: async () => "switched-test-token" };
    }
    return { ...user, uid: "initial-account", emailVerified: true };
  },
};
