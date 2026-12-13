import type { WalkGame } from '../../shared/contracts/game';

export type ThemeItem = {
  id: string;
  label: string;
  idea: string;
  badge: string;
};

export type DraftGame = {
  id: string;
  idea: string;
  themeId: string | null;
  title: string;
  game: WalkGame;
  updatedAt: string;
};

export type PublishedGame = {
  coverBackground?: string;
  id: string;
  title: string;
  idea: string;
  themeId: string | null;
  authorNickname: string;
  heroName: string;
  publishedAt: string;
  game: WalkGame;
};
