import { useState } from "react";
import {
  isIntent,
  initial,
  step,
  won,
  solution,
  type Rules,
  type State,
} from "../../shared/rules";
import "./rules.css";
import { Kitchen } from "./Kitchen";

export function RulesPlayer({
  rules: r,
  back,
  background,
}: {
  rules: Rules;
  back: () => void;
  background?: string;
}) {
  const [history, set] = useState<{ s: State; note: string }[]>([]);
  const [mistake, warn] = useState("");
  const { s, note } = history.at(-1) ?? {
    s: initial(r),
    note: "Выбери действие",
  };
  const end = won(r, s);
  const hint = solution(r);
  return (
    <main
      className="rules-play"
      style={
        background
          ? {
              backgroundImage:
                "linear-gradient(#16204696,#162046df),url(" +
                JSON.stringify(background) +
                ")",
            }
          : {}
      }
    >
      <article>
        <button onClick={back}>← Назад</button>
        <small>Пошаговая игра · Ход {history.length}</small>
        <h2>{r.title}</h2>
        {isIntent(r) && r.mode === "transform" && r.actions.length === 4 &&
          r.actions.slice(0,3).every(a=>a.label.startsWith("Добавить ") && a.count===1) &&
          /^(Приготовить|Испечь|Сварить|Пожарить) /u.test(r.actions[3]!.label) ? (
          <Kitchen rules={r} state={s} note={note}
            play={(next,result)=>set([...history, {s:next,note:result}])}/>
        ) : isIntent(r) ? (
          <>
            <h3>
              Цель · {r.actions.at(-1)!.label}
              {r.actions.at(-1)!.count > 1
                ? " × " + r.actions.at(-1)!.count
                : ""}
            </h3>
            <p>
              {r.mode === "transform"
                ? "Подготовь всё нужное в любом порядке. Затем выполни действие из цели."
                : r.mode === "reach"
                  ? "Пройди путь по порядку."
                  : "Каждая находка идёт в зачёт."}
            </p>
            <p role="status">
              {end ? "🏆 Победа! " + r.ending : mistake || note}
            </p>
            {!end &&
              r.actions.map((a, i) => {
                const next = step(r, s, i);
                return (
                  <button
                    className="do"
                    key={i}
                    disabled={!next}
                    onClick={() =>
                      next && set([...history, { s: next, note: a.result }])
                    }
                  >
                    {a.label}
                    <span>
                      {a.count > 1
                        ? s.values[i] + " / " + a.count
                        : s.values[i]
                          ? "✓"
                          : !next
                            ? "Пока недоступно"
                            : ""}
                    </span>
                  </button>
                );
              })}
          </>
        ) : (
          <>
            <p>{r.goal}</p>
            <p>{r.limit}</p>
            {"mode" in r ? (
              <>
                <p>
                  {r.mode === "order"
                    ? "Упрощённый режим. Подбери правильный порядок действий."
                    : "Упрощённый режим. Выполни задания в любом порядке."}{" "}
                  Готово {s.at} из {r.actions.length}.
                </p>
                <p role="status">
                  {end ? "🏆 Победа! " + r.ending : mistake || note}
                </p>
                {!end &&
                  [
                    ...new Set(
                      r.actions.map((a) => a.label.trim().toLowerCase()),
                    ),
                  ]
                    .sort((a, b) => a.localeCompare(b, "ru"))
                    .map((key) => {
                      const pending = r.actions
                        .map((a, i) =>
                          !s.values[i] && a.label.trim().toLowerCase() === key
                            ? i
                            : -1,
                        )
                        .filter((i) => i >= 0);
                      if (!pending.length) return null;
                      const i = pending[0];
                      const a = r.actions[i];
                      return (
                        <button
                          key={key}
                          className="do"
                          onClick={() => {
                            const next = step(r, s, i);
                            if (!next)
                              return warn(
                                "Сначала нужно другое действие. Попробуй ещё!",
                              );
                            warn("");
                            set([...history, { s: next, note: a.result }]);
                          }}
                        >
                          {a.label}
                          {pending.length > 1 && (
                            <span>Осталось {pending.length}</span>
                          )}
                        </button>
                      );
                    })}
              </>
            ) : (
              <>
                <details>
                  <summary>Как устроена игра</summary>Значения от 0 до 5. Для
                  победы набери ровно столько, сколько указано после стрелки.
                </details>
                <h3>📍 {r.places[s.at]}</h3>
                <div className="meters">
                  {r.meters.map((m, i) => (
                    <section key={m}>
                      {m}
                      <strong>
                        {s.values[i]} {r.target[i] >= 0 && "→ " + r.target[i]}
                      </strong>
                    </section>
                  ))}
                </div>
                <p role="status">{end ? "🏆 Победа! " + r.ending : note}</p>
                {!end &&
                  r.actions.map((a, i) => {
                    if (a.from !== s.at) return null;
                    const next = step(r, s, i);
                    const effects = a.delta
                      .map((n, j) =>
                        n ? r.meters[j] + " " + (n > 0 ? "+" : "") + n : "",
                      )
                      .filter(Boolean);
                    if (a.to !== a.from) effects.push("→ " + r.places[a.to]);
                    return (
                      <button
                        className="do"
                        key={i}
                        disabled={!next}
                        onClick={() =>
                          next && set([...history, { s: next, note: a.result }])
                        }
                      >
                        {a.label}
                        <span>{effects.join(" · ")}</span>
                      </button>
                    );
                  })}
                {!end && !r.actions.some((_, i) => step(r, s, i)) && (
                  <p>Ходов нет. Отмени последний ход.</p>
                )}
              </>
            )}
          </>
        )}
        <button
          disabled={!history.length}
          onClick={() => {
            warn("");
            set(history.slice(0, -1));
          }}
        >
          Отменить ход
        </button>
        <button
          onClick={() => {
            warn("");
            set([]);
          }}
        >
          Заново
        </button>
        {!end && hint && (
          <details>
            <summary>Подсказка от начала</summary>
            {hint.map((i) => r.actions[i].label).join(" → ")}
          </details>
        )}
      </article>
    </main>
  );
}
