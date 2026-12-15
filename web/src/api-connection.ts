const configuredBase = String(import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const proxySetting = import.meta.env.VITE_USE_PROXY;
export const useProxy = import.meta.env.MODE === "lab" || proxySetting === "true" ||
  (proxySetting === undefined && import.meta.env.DEV && !configuredBase);
export const apiBase = useProxy ? "" : configuredBase;
export const apiConnected = useProxy || Boolean(apiBase);
