import { useEffect, useRef, useState } from "react";
import { dictationLang, keyboardHint, localRecognizer, prepareLocalSpeech, type LocalRecognition } from "../dictation";
import "./dictation.css";

type Phase = "checking" | "ready" | "pack" | "installing" | "keyboard" | "listening";

export function DictationButton({ field, onText, disabled = false }: {
  field: string;
  onText: (text: string) => void;
  disabled?: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("checking");
  const [message, setMessage] = useState("");
  const recognizer = useRef<LocalRecognition | null>(null);
  const mounted = useRef(false);
  const timer = useRef<number | null>(null);
  const callback = useRef(onText);
  useEffect(() => { callback.current = onText; }, [onText]);

  function clearTimer() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }

  useEffect(() => {
    mounted.current = true;
    const Recognition = localRecognizer(window);
    let active = true;
    const set = (next: Phase) => { if (active) setPhase(next); };
    if (!Recognition) set("keyboard");
    else {
      void Recognition.available({ langs: [dictationLang], processLocally: true })
        .then((status) => set(status === "available" ? "ready" :
          status === "downloadable" && Recognition.install ? "pack" : "keyboard"))
        .catch(() => set("keyboard"));
    }
    return () => {
      active = false;
      mounted.current = false;
      clearTimer();
      const session = recognizer.current;
      recognizer.current = null;
      if (session) {
        session.onstart = session.onresult = session.onerror = session.onend = null;
        try { session.abort(); } catch { /* already stopped */ }
      }
    };
  }, []);

  useEffect(() => {
    if (!disabled || !recognizer.current) return;
    try { recognizer.current.abort(); } catch { /* already stopped */ }
  }, [disabled]);

  async function activate() {
    setMessage("");
    if (recognizer.current) {
      try { recognizer.current.stop(); } catch { /* already stopping */ }
      return;
    }
    const Recognition = localRecognizer(window);
    if (!Recognition || phase === "keyboard") {
      document.getElementById(field)?.focus();
      setMessage(keyboardHint);
      return;
    }
    if (phase === "pack" && Recognition.install) {
      setPhase("installing");
      setMessage("Загружаем русский язык. Микрофон пока выключен.");
      const ready = await Recognition.install({ langs: [dictationLang] }).catch(() => false);
      if (!mounted.current) return;
      setPhase(ready ? "ready" : "keyboard");
      setMessage(ready ? "Готово. Теперь можно надиктовать текст." : keyboardHint);
      return;
    }
    if (phase !== "ready") return;
    try {
      const session = prepareLocalSpeech(Recognition);
      recognizer.current = session;
      let received = false;
      let failed = false;
      const active = () => mounted.current && recognizer.current === session;
      session.onstart = () => { if (active()) setMessage("Слушаю…"); };
      session.onresult = ({ resultIndex, results }) => {
        if (!active()) return;
        const phrase = Array.from(results).slice(resultIndex)
          .filter((result) => result.isFinal).map((result) => result[0]?.transcript ?? "").join(" ").trim();
        if (!phrase) return;
        received = true;
        callback.current(phrase);
      };
      session.onerror = ({ error }) => {
        if (!active()) return;
        failed = true;
        if (error === "aborted") {
          setMessage("");
          return;
        }
        setMessage(error === "not-allowed" || error === "service-not-allowed"
          ? "Микрофон не разрешён. Можно напечатать текст."
          : error === "no-speech" ? "Не расслышала. Попробуй ещё раз или напиши текст."
          : keyboardHint);
      };
      session.onend = () => {
        if (!active()) return;
        recognizer.current = null;
        clearTimer();
        setPhase("ready");
        if (!failed) setMessage(received ? "Текст можно поправить перед отправкой." : "Микрофон выключен.");
      };
      setPhase("listening");
      setMessage("Включаем микрофон…");
      session.start();
      timer.current = window.setTimeout(() => {
        if (active()) { try { session.stop(); } catch { /* already stopping */ } }
      }, 20_000);
    } catch {
      recognizer.current = null;
      clearTimer();
      setPhase("keyboard");
      setMessage(keyboardHint);
    }
  }

  const label = phase === "listening" ? "Остановить" : phase === "pack" ? "Настроить диктовку"
    : phase === "installing" ? "Загрузка…" : "Надиктовать";
  return (
    <div className="dictation" data-no-app-sound>
      <button type="button" className="dictation-button" onClick={() => void activate()}
        disabled={disabled || phase === "checking" || phase === "installing"}
        aria-controls={field} aria-pressed={phase === "listening"}>
        <span aria-hidden="true">🎙</span> {label}
      </button>
      {message && <small className="dictation-message" role="status">{message}</small>}
    </div>
  );
}
