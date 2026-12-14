import { fileURLToPath } from "node:url";
import base from "./vite.phase3c-test.config.js";

export default {
  ...base,
  // Keep Firebase mocked but exercise the actual request helper for report downloads.
  resolve: {
    alias: {
      "../firebase/config": fileURLToPath(new URL("./tests/phase3c/mocks/reportsFirebaseConfig.js", import.meta.url)),
      "../services/authenticatedApi": fileURLToPath(new URL("./src/services/authenticatedApi.js", import.meta.url)),
    },
  },
  define: { ...base.define, "import.meta.env.VITE_API_URL": "(new URLSearchParams(window.location.search).has('unnormalizedApiBase') ? 'http://127.0.0.1:5184/api/' : 'http://127.0.0.1:5184/api')" },
};
