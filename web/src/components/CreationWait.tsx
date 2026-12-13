import { useId, type CSSProperties } from "react";
import { FoxMascot, type FoxMood } from "./FoxMascot";
import "./creation-wait.css";

const glows = [
  [15, 29], [77, 22], [83, 72], [24, 76], [51, 20],
] as const;

export function CreationWait({ drawing, caught, onCatch, onReset, phase, mood }: {
  drawing?: { done: number; total: number; subject: string; foreground: string; landscape: string };
  phase?: string;
  mood?: FoxMood;
  caught: number;
  onCatch: (index: number) => void;
  onReset: () => void;
}) {
  const title = useId();
  const score = glows.reduce((count, _, index) => count + Number(Boolean(caught & (1 << index))), 0);
  const pct = drawing
    ? Math.max(8, Math.min(100, Math.round((drawing.done / Math.max(1, drawing.total)) * 100)))
    : 32;

  const stages = [
    {
      label: "🎨 Герой",
      state: !drawing ? "active" : drawing.done >= 1 ? "done" : "active",
    },
    {
      label: "🏞️ Сцены",
      state: !drawing ? "todo" : drawing.done >= 3 ? "done" : drawing.done >= 1 ? "active" : "todo",
    },
    {
      label: "🎒 Предметы",
      state: !drawing ? "todo" : drawing.done >= drawing.total ? "done" : drawing.done >= 3 ? "active" : "todo",
    },
  ] as const;

  return (
    <section className="creation-wait" aria-labelledby={title}>
      <div className="creation-status" role="status" aria-live="polite">
        <p className="creation-kicker">{drawing ? "2 / 2 · Иллюстрации" : phase ? "Мастерская" : "1 / 2 · Сюжет"}</p>
        <h2 id={title}>{drawing ? "Лёт рисует твою игру" : phase ? "Лёт готовит твою игру" : "Лёт придумывает приключение"}</h2>
        <p>{drawing ? `Сейчас: ${drawing.subject.toLowerCase()}. Готово ${drawing.done} из ${drawing.total} рисунков.`
          : phase || "Подбираем задания и стиль по твоей идее."}</p>
      </div>

      <div
        className="creation-progress-track"
        role="progressbar"
        aria-label={drawing ? "Готовые рисунки" : "Подготовка игры"}
        aria-valuemin={0}
        aria-valuemax={drawing ? drawing.total : 100}
        aria-valuenow={drawing ? drawing.done : pct}
      >
        <div
          className={`creation-progress-fill${drawing ? "" : " creation-progress-pulse"}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="creation-milestones" aria-hidden="true">
        {stages.map((st) => (
          <span key={st.label} className={`creation-milestone is-${st.state}`}>
            {st.state === "done" ? "✓ " : ""}{st.label}
          </span>
        ))}
      </div>

      <div className="creation-garden" aria-label="Собери светлячков, пока игра готовится">
        {drawing?.landscape && <img className="creation-scenery" src={drawing.landscape} alt="" />}
        <div className="creation-mascot" aria-hidden="true">
          {drawing?.foreground ? <img src={drawing.foreground} alt="" /> : <FoxMascot mood={mood ?? "ponder"} size="hero" preload={["flight"]} />}
        </div>
        {glows.map(([x, y], i) => {
          const picked = Boolean(caught & (1 << i));
          return <button key={i} type="button" className={`creation-glow${picked ? " creation-glow-found" : ""}`}
            style={{ "--glow-x": `${x}%`, "--glow-y": `${y}%`, "--glow-delay": `${i * -0.47}s` } as CSSProperties}
            aria-label={picked ? `Светлячок ${i + 1} уже пойман` : `Поймать светлячка ${i + 1}`}
            aria-pressed={picked} onClick={() => onCatch(i)}>
            <span aria-hidden="true">{picked ? "✓" : "✦"}</span>
          </button>;
        })}
      </div>
      <div className="creation-game-caption">
        <p aria-live="polite">{score === glows.length
          ? "Все светлячки собраны!"
          : `Поймай светлячков: ${score} из ${glows.length}`}</p>
        {score === glows.length && <button type="button" className="creation-replay" onClick={onReset}>Ещё раз</button>}
      </div>
    </section>
  );
}
