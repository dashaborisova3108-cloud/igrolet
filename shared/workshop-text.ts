import type { WalkGame } from './contracts/game';

// Only player-facing strings can be changed when publishing a queued game.
export function workshopText(game: WalkGame) {
  const fields: { path: string; text: string; label: string; limit: number; set: (text: string) => void }[] = [];
  function add(owner: object, key: string, prefix: string, label: string, limit: number) {
    const record = owner as Record<string, unknown>;
    const text = record[key];
    if (typeof text === 'string' && text.trim()) {
      fields.push({ path: prefix + '.' + key, text, label, limit, set: value => { record[key] = value; } });
    }
  }
  if (game.projectGame) {
    add(game.projectGame, 'goal', 'game.projectGame', 'Цель игры', 160);
    return fields;
  }
  const plan = game.director ?? game.tableGame;
  if (!plan) return fields;
  const prefix = game.director ? 'game.director' : 'game.tableGame';
  add(plan, 'goal', prefix, 'Цель игры', 120);
  if (game.director) {
    add(game.director.hero, 'name', prefix + '.hero', 'Имя героя', 30);
    add(plan, 'win', prefix, 'Финал', 120);
    game.director.chapters.forEach((chapter, i) => {
      const base = prefix + '.chapters[' + i + ']';
      const label = 'Глава ' + (i + 1);
      add(chapter, 'title', base, label, 60);
      chapter.tasks.forEach((task, j) => {
        const path = base + '.tasks[' + j + ']';
        const taskLabel = label + ', задание ' + (j + 1);
        add(task, 'name', path, taskLabel, 40);
        add(task, 'hint', path, taskLabel + ', подсказка', 100);
      });
    });
  }
  if (game.tableGame) {
    add(plan, 'targetName', prefix, 'Название цели', 60);
    game.tableGame.rounds.forEach((round, i) => {
      const base = prefix + '.rounds[' + i + ']';
      const label = 'Раунд ' + (i + 1);
      add(round, 'title', base, label, 50);
      add(round, 'hint', base, label + ', подсказка', 100);
      add(round, 'word', base, label + ', слово', 8);
      if (round.play) {
        add(round.play, 'result', base + '.play', label + ', итог', 100);
      }
    });
  }
  return fields;
}
