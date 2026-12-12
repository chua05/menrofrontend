import base from "./vite.phase3c-test.config.js";

export default {
  ...base,
  define: { ...base.define, "import.meta.env.VITE_API_URL": JSON.stringify("http://127.0.0.1:5184/api") },
};
