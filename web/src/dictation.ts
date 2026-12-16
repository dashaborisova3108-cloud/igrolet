export const dictationLang = "ru-RU";
export const keyboardHint = "Попробуй микрофон на клавиатуре телефона или Win + H на Windows.";

type Availability = "available" | "downloadable" | "downloading" | "unavailable";
export type LocalRecognition = {
  processLocally: boolean;
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: null | (() => void);
  onend: null | (() => void);
  onerror: null | ((event: { error: string }) => void);
  onresult: null | ((event: {
    resultIndex: number;
    results: ArrayLike<{ isFinal: boolean; 0?: { transcript: string } }>;
  }) => void);
  start(): void;
  stop(): void;
  abort(): void;
};
export type LocalRecognitionClass = {
  new(): LocalRecognition;
  available(options: { langs: string[]; processLocally: true }): Promise<Availability>;
  install?(options: { langs: string[] }): Promise<boolean>;
};

export function localRecognizer(
  host: Pick<Window, "isSecureContext"> & {
    ReactNativeWebView?: unknown;
    SpeechRecognition?: LocalRecognitionClass;
    webkitSpeechRecognition?: LocalRecognitionClass;
  },
): LocalRecognitionClass | null {
  if (!host.isSecureContext) return null;
  // Android WebView advertises this API but can terminate its renderer on available().
  if ("ReactNativeWebView" in host) return null;
  const candidate = host.SpeechRecognition ?? host.webkitSpeechRecognition;
  if (!candidate || typeof candidate.available !== "function") return null;
  return candidate;
}

export function prepareLocalSpeech(Recognition: LocalRecognitionClass): LocalRecognition {
  const recognition = new Recognition();
  if (!("processLocally" in recognition)) throw new Error("local recognition unavailable");
  recognition.processLocally = true;
  if (recognition.processLocally !== true) throw new Error("local recognition unavailable");
  recognition.lang = dictationLang;
  recognition.continuous = false;
  recognition.interimResults = false;
  return recognition;
}

export function appendDictation(current: string, transcript: string, limit: number): string {
  const addition = transcript.replace(/\s+/gu, " ").trim();
  if (!addition) return current;
  const separator = current && !/\s$/u.test(current) ? " " : "";
  const available = limit - current.length - separator.length;
  if (available < 1) return current;
  return current + separator + addition.slice(0, available).trimEnd();
}
