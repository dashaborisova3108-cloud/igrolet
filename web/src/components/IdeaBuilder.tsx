import { useState } from "react";
import { cubeTrials, type CubeSelection } from "../cubes/session.mjs";

type BuilderChoice = { id: string; icon: string; label: string; phrase: string; themeId?: string };

const HERO_CHOICES: readonly BuilderChoice[] = [
  { id: "fox", icon: "🦊", label: "Лисёнок", phrase: "Отважный лисёнок" },
  { id: "cat", icon: "🐱", label: "Котёнок", phrase: "Любопытный котёнок" },
  { id: "octopus", icon: "🐙", label: "Осьминожек", phrase: "Добрый осьминожек" },
  { id: "robot", icon: "🤖", label: "Робот", phrase: "Маленький робот" },
  { id: "dragon", icon: "🐉", label: "Дракончик", phrase: "Дружелюбный дракончик" },
];

const PLACE_CHOICES: readonly BuilderChoice[] = [
  { id: "forest", icon: "🌲", label: "Лес", phrase: "в волшебном лесу", themeId: "forest" },
  { id: "garden", icon: "🌷", label: "Сад", phrase: "в цветущем саду", themeId: "garden" },
  { id: "space", icon: "🚀", label: "Космос", phrase: "в открытом космосе", themeId: "space" },
  { id: "sea", icon: "🌊", label: "Море", phrase: "в подводном царстве", themeId: "sea" },
];

const GOAL_CHOICES: readonly BuilderChoice[] = [
  { id: "key", icon: "🔑", label: "Ключ", phrase: "ищет золотой ключ от тайной двери" },
  { id: "star", icon: "⭐", label: "Звезда", phrase: "спасает потерянную звёздочку" },
  { id: "fire", icon: "🔥", label: "Костёр", phrase: "собирает огоньки для большого костра" },
  { id: "flower", icon: "🌼", label: "Цветок", phrase: "хочет вырастить редкий светящийся цветок" },
];

function composeIdea(hero: BuilderChoice, place: BuilderChoice, goal: BuilderChoice): string {
  return `${hero.phrase} ${place.phrase} ${goal.phrase}.`;
}

export function randomIdea() {
  const pick = (items: readonly BuilderChoice[]) => items[Math.floor(Math.random() * items.length)];
  const place = pick(PLACE_CHOICES);
  return { idea: composeIdea(pick(HERO_CHOICES), place, pick(GOAL_CHOICES)), themeId: place.id };
}

export function IdeaBuilder({
  onBuild,
}: {
  onBuild: (idea: string, themeId: string | null, selection: CubeSelection) => void;
}) {
  const [heroId, setHeroId] = useState<string | null>(null);
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [goalId, setGoalId] = useState<string | null>(null);

  function applySelection(nextHeroId: string | null, nextPlaceId: string | null, nextGoalId: string | null) {
    const hero = HERO_CHOICES.find((item) => item.id === nextHeroId) ?? HERO_CHOICES[0];
    const place = PLACE_CHOICES.find((item) => item.id === nextPlaceId) ?? PLACE_CHOICES[0];
    const goal = GOAL_CHOICES.find((item) => item.id === nextGoalId) ?? GOAL_CHOICES[0];
    setHeroId(hero.id);
    setPlaceId(place.id);
    setGoalId(goal.id);
    onBuild(composeIdea(hero, place, goal), place.themeId ?? null, {hero:hero.id, place:place.id, goal:goal.id});
  }

  function pickRandom() {
    const pick = <T extends { id: string }>(list: readonly T[], currentId: string | null) => {
      const pool = list.length > 1 ? list.filter((item) => item.id !== currentId) : list;
      return pool[Math.floor(Math.random() * pool.length)];
    };
    const hero = pick(HERO_CHOICES, heroId);
    const place = pick(PLACE_CHOICES, placeId);
    const goal = pick(GOAL_CHOICES, goalId);
    setHeroId(hero.id);
    setPlaceId(place.id);
    setGoalId(goal.id);
    onBuild(composeIdea(hero, place, goal), place.themeId ?? null, {hero:hero.id, place:place.id, goal:goal.id});
  }

  function pickTrial() {
    const trials = cubeTrials.filter(trial=>trial.hero!==heroId || trial.place!==placeId || trial.goal!==goalId);
    const trial = trials[Math.floor(Math.random()*trials.length)];
    applySelection(trial.hero,trial.place,trial.goal);
  }

  return (
    <div className="idea-builder" aria-label="Конструктор идеи">
      <div className="idea-builder-head">
        <span>🧩 Собери идею из кубиков</span>
        <button type="button" className="random-idea-btn" onClick={pickRandom}>
          🎲 Случайная идея!
        </button>
      </div>

      <button type="button" className="random-idea-btn" onClick={pickTrial}>
        Случайная пробная игра
      </button>

      <div className="idea-builder-row">
        <span className="idea-builder-label">Кто?</span>
        <div className="idea-builder-chips" role="group" aria-label="Выбор героя">
          {HERO_CHOICES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={heroId === item.id ? "active" : undefined}
              onClick={() => applySelection(item.id, placeId, goalId)}
            >
              <span aria-hidden="true">{item.icon}</span> {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="idea-builder-row">
        <span className="idea-builder-label">Где?</span>
        <div className="idea-builder-chips" role="group" aria-label="Выбор мира">
          {PLACE_CHOICES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={placeId === item.id ? "active" : undefined}
              onClick={() => applySelection(heroId, item.id, goalId)}
            >
              <span aria-hidden="true">{item.icon}</span> {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="idea-builder-row">
        <span className="idea-builder-label">Цель?</span>
        <div className="idea-builder-chips" role="group" aria-label="Выбор цели">
          {GOAL_CHOICES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={goalId === item.id ? "active" : undefined}
              onClick={() => applySelection(heroId, placeId, item.id)}
            >
              <span aria-hidden="true">{item.icon}</span> {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
