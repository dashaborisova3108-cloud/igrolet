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
  return (
    <section className="creation-wait" aria-labelledby={title}>
      <div className="creation-status" role="status" aria-live="polite">
        <p className="creation-kicker">{drawing ? "2 / 2 · Иллюстрации" : phase ? "Мастерская" : "1 / 2 · Сюжет"}</p>
        <h2 id={title}>{drawing ? "Лёт рисует твою игру" : phase ? "Лёт готовит твою игру" : "Лёт придумывает приключение"}</h2>
        <p>{drawing ? `Сейчас: ${drawing.subject.toLowerCase()}. Готово ${drawing.done} из ${drawing.total} рисунков.`
          : phase || "Подбираем задания и стиль по твоей идее."}</p>
      </div>
      {drawing && <progress className="creation-progress" max={drawing.total} value={drawing.done}
        aria-label="Готовые рисунки" />}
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
