export const ideaOptions = {
  place: ['🌃 Ночной город', '🪐 Космос'],
  hero: ['🐱 Котёнок', '🤖 Робот'],
  goal: ['🏠 Найти дорогу домой', '🔎 Исследовать новое место'],
} as const;

export type Idea = {
  [K in keyof typeof ideaOptions]: (typeof ideaOptions)[K][number];
};

export type Choice = {
  label: string;
  consequence: string;
  findsClue: boolean;
};

export type Game = {
  title: string;
  scenes: { text: string; choices: Choice[] }[];
  endings: { withClues: string; withoutClues: string };
};
