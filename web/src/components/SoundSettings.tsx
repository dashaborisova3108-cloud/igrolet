import { useState } from "react";
import { preferences, setSoundPreference } from "../game-audio";
import "./sound-settings.css";

export function SoundSettings() {
  const [values, setValues] = useState(() => ({ ...preferences }));

  return (
    <details className="sound-settings" data-no-app-sound>
      <summary>Звук</summary>
      <div className="sound-settings-options">
        <label>
          <input type="checkbox" checked={values.music} onChange={(event) => {
            const music = event.target.checked;
            setSoundPreference("music", music);
            setValues({ ...preferences });
          }} />
          Музыка
        </label>
        <label>
          <input type="checkbox" checked={values.clicks} onChange={(event) => {
            const clicks = event.target.checked;
            setSoundPreference("clicks", clicks);
            setValues({ ...preferences });
          }} />
          Звуки кнопок
        </label>
      </div>
    </details>
  );
}
