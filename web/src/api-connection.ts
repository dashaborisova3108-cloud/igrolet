const configuredBase = String(import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const proxySetting = import.meta.env.VITE_USE_PROXY;
export const useProxy = proxySetting === "true" ||
  (proxySetting === undefined && !configuredBase);
export const apiBase = useProxy ? "" : configuredBase;
export const apiConnected = useProxy || Boolean(apiBase);
