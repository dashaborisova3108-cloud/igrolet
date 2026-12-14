import { StarIcon } from "./StarIcon";
import { useEffect, useRef, useState } from "react";
import { dictationLang, keyboardHint, localRecognizer, prepareLocalSpeech, type LocalRecognition } from "../dictation";
import { localSpeechReady, startLocalRecording, type LocalRecording } from "../local-voice";
import "./dictation.css";

type Phase = "checking" | "ready" | "pack" | "installing" | "keyboard" | "listening" | "sidecar" | "transcribing";

export function DictationButton({ field, onText, disabled = false }: {
  field: string;
  onText: (text: string) => void;
  disabled?: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("checking");
  const [message, setMessage] = useState("");
  const recognizer = useRef<LocalRecognition | null>(null);
  const mounted = useRef(false);
  const localRun = useRef<AbortController | null>(null);
  const localRecording = useRef<LocalRecording | null>(null);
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
    void (async () => {
      if (await localSpeechReady()) return set("sidecar");
      if (!Recognition) return set("keyboard");
      try {
        const status = await Recognition.available({ langs: [dictationLang], processLocally: true });
        set(status === "available" ? "ready" :
          status === "downloadable" && Recognition.install ? "pack" : "keyboard");
      } catch { set("keyboard"); }
    })();
    return () => {
      active = false;
      mounted.current = false;
      localRun.current?.abort();
      localRun.current = null;
      localRecording.current = null;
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
    if (!disabled) return;
    if (localRun.current) {
      localRun.current.abort();
      localRun.current = null;
      localRecording.current = null;
      setPhase("sidecar");
      setMessage("");
    }
    try { recognizer.current?.abort(); } catch { /* already stopped */ }
  }, [disabled]);

  async function activate() {
    setMessage("");
    if (localRun.current) {
      if (localRecording.current) localRecording.current.stop();
      else {
        localRun.current.abort();
        localRun.current = null;
        setPhase("sidecar");
      }
      return;
    }
    if (phase === "sidecar") {
      const run = new AbortController();
      localRun.current = run;
      setPhase("listening");
      setMessage("Включаем микрофон…");
      const finish = (text: string) => {
        if (run.signal.aborted || localRun.current !== run) return;
        localRun.current = null;
        localRecording.current = null;
        setPhase("sidecar");
        setMessage(text);
      };
      try {
        const recording = await startLocalRecording(
          () => { if (!run.signal.aborted) { setPhase("transcribing"); setMessage("Распознаём текст на ноутбуке…"); } },
          (text) => { if (run.signal.aborted) return; callback.current(text); finish("Текст можно поправить перед отправкой."); },
          finish,
          run.signal,
        );
        if (run.signal.aborted || localRun.current !== run) recording.cancel();
        else { localRecording.current = recording; setMessage("Слушаю… Нажми «Остановить», когда договоришь."); }
      } catch (problem) {
        finish(problem instanceof Error ? problem.message : keyboardHint);
      }
      return;
    }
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
    : phase === "installing" ? "Загрузка…" : phase === "transcribing" ? "Распознаём…" : "Надиктовать";
  return (
    <div className="dictation" data-no-app-sound>
      <button type="button" className="dictation-button" onClick={() => void activate()}
        disabled={disabled || phase === "checking" || phase === "installing" || phase === "transcribing"}
        aria-controls={field} aria-pressed={phase === "listening"}>
        <StarIcon name="mic" /> {label}
      </button>
      {message && <small className="dictation-message" role="status">{message}</small>}
    </div>
  );
}
