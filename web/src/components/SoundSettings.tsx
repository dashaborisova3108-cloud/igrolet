import { StarIcon } from "./StarIcon";
import { useEffect, useId, useRef, useState } from "react";
import { preferences, previewButtonSound, setSoundPreference } from "../game-audio";
import "./sound-settings.css";

const rangeKeys = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);

export function SoundSettings() {
  const [values, setValues] = useState(() => ({ ...preferences }));
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function change(key: keyof typeof values, level: number) {
    setSoundPreference(key, level);
    setValues({ ...preferences });
  }

  return (
    <div className="sound-settings" ref={root}>
      <button
        ref={toggle}
        type="button"
        className="sound-gear"
        aria-label="Настройки звука"
        title="Настройки звука"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}
      >
        <StarIcon name={values.music || values.clicks ? "sound" : "mute"} />
      </button>
      {open && (
        <div className="sound-settings-panel" id={panelId} role="group" aria-label="Громкость" data-no-app-sound>
          <div className="sound-settings-heading">Настройки звука</div>
          <label>
            <span>Музыка</span><span className="sound-level" aria-hidden="true">{values.music}%</span>
            <input type="range" min="0" max="100" step="1" value={values.music} aria-valuetext={`${values.music}%`}
              onChange={(event) => change("music", event.currentTarget.valueAsNumber)} />
          </label>
          <label>
            <span>Щелчки кнопок</span><span className="sound-level" aria-hidden="true">{values.clicks}%</span>
            <input type="range" min="0" max="100" step="1" value={values.clicks} aria-valuetext={`${values.clicks}%`}
              onChange={(event) => change("clicks", event.currentTarget.valueAsNumber)}
              onPointerUp={previewButtonSound}
              onKeyUp={(event) => { if (rangeKeys.has(event.key)) previewButtonSound(); }} />
          </label>
        </div>
      )}
    </div>
  );
}
