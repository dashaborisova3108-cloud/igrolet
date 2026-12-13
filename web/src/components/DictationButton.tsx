import { useEffect, useRef, useState } from "react";
import { dictationLang, keyboardHint, localRecognizer, prepareLocalSpeech, type LocalRecognition } from "../dictation";
import { authorizeTeamVoice, localSpeechReady, startLocalRecording, teamVoiceAuthorized, type LocalRecording } from "../local-voice";
import "./dictation.css";

type Phase = "checking" | "ready" | "pack" | "installing" | "keyboard" | "listening" | "sidecar" | "team" | "team-locked" | "team-checking" | "transcribing";

export function DictationButton({ field, onText, disabled = false }: {
  field: string;
  onText: (text: string) => void;
  disabled?: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("checking");
  const [message, setMessage] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [code, setCode] = useState("");
  const recognizer = useRef<LocalRecognition | null>(null);
  const mounted = useRef(false);
  const localRun = useRef<AbortController | null>(null);
  const activeMode = useRef<"local" | "team">("local");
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
      let canInstall = false;
      if (Recognition) {
        try {
          const status = await Recognition.available({ langs: [dictationLang], processLocally: true });
          if (status === "available") return set("ready");
          canInstall = status === "downloadable" && !!Recognition.install;
        } catch { /* use the available fallback */ }
      }
      if (await localSpeechReady("team")) return set(teamVoiceAuthorized() ? "team" : "team-locked");
      set(canInstall ? "pack" : "keyboard");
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
      setPhase(activeMode.current === "team" ? "team" : "sidecar");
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
        setPhase(activeMode.current === "team" ? "team" : "sidecar");
      }
      return;
    }
    if (phase === "team-locked" && !teamVoiceAuthorized()) {
      setShowCode(true);
      return;
    }
    if (phase === "sidecar" || phase === "team" || phase === "team-locked") {
      const mode = phase === "sidecar" ? "local" : "team";
      activeMode.current = mode;
      const run = new AbortController();
      localRun.current = run;
      setPhase("listening");
      setMessage("Включаем микрофон…");
      const finish = (text: string) => {
        if (run.signal.aborted || localRun.current !== run) return;
        localRun.current = null;
        localRecording.current = null;
        setPhase(mode === "team" ? (teamVoiceAuthorized() ? "team" : "team-locked") : "sidecar");
        setMessage(text);
      };
      try {
        const recording = await startLocalRecording(
          () => { if (!run.signal.aborted) { setPhase("transcribing"); setMessage(mode === "team" ? "Распознаём на сервере Игролёта…" : "Распознаём текст на ноутбуке…"); } },
          (text) => { if (run.signal.aborted) return; callback.current(text); finish("Текст можно поправить перед отправкой."); },
          finish,
          run.signal,
          mode,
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

  async function submitCode() {
    if (disabled || phase !== "team-locked") return;
    setPhase("team-checking");
    setMessage("");
    try {
      await authorizeTeamVoice(code);
      if (!mounted.current) return;
      setCode("");
      setShowCode(false);
      setPhase("team");
      setMessage("Диктовка открыта. Нажми «Надиктовать», чтобы включить микрофон.");
    } catch (problem) {
      if (!mounted.current) return;
      setPhase("team-locked");
      setMessage(problem instanceof Error ? problem.message : "Код проверить не удалось.");
    }
  }

  const teamSelected = phase === "team" || phase === "team-locked" || phase === "team-checking";
  const label = phase === "listening" ? "Остановить" : phase === "pack" ? "Настроить диктовку"
    : phase === "installing" ? "Загрузка…" : phase === "transcribing" ? "Распознаём…" : "Надиктовать";
  return (
    <div className="dictation" data-no-app-sound>
      <button type="button" className="dictation-button" onClick={() => void activate()}
        disabled={disabled || phase === "checking" || phase === "installing" || phase === "transcribing" || phase === "team-checking"}
        aria-controls={field} aria-pressed={phase === "listening"}>
        <span aria-hidden="true">🎙</span> {label}
      </button>
      {teamSelected && <small className="dictation-message">Запись до 12 секунд обработает сервер Игролёта. Аудио не сохраняется.</small>}
      {showCode && (phase === "team-locked" || phase === "team-checking") && (
        <div className="dictation-code">
          <label>
            Код команды
            <input type="password" autoComplete="off" maxLength={128} value={code}
              onChange={(event) => setCode(event.currentTarget.value)}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void submitCode(); } }} />
          </label>
          <button type="button" className="dictation-button" onClick={() => void submitCode()}
            disabled={disabled || phase === "team-checking" || !code.trim()}>Подтвердить</button>
        </div>
      )}
      {message && <small className="dictation-message" role="status">{message}</small>}
    </div>
  );
}
