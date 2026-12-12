import type { WalkGame } from '../../shared/contracts/game';
import type { SpaceGame } from '../../shared/space/space-game';
import type { SpaceRoute } from '../../shared/space/route';

export type CoverSource = {
  author: string;
  url: string;
  license: string;
};

export type GameCover = {
  image: string;
  desktopImage?: string;
  source?: CoverSource;
  desktopSource?: CoverSource;
};

export type SpaceV1Game = {
  kind: 'space';
  title: string;
  goal: string;
  hero: {
    name: string;
    preset: string;
  };
  stages: Array<{
    kind: 'launch' | 'flight' | 'landing';
    title: string;
    hint: string;
    terrain?: string;
  }>;
  cover?: GameCover;
};

export type AnyGame = (WalkGame | SpaceGame | SpaceV1Game | SpaceRoute) & {
  cover?: GameCover;
};

export type ThemeItem = {
  id: string;
  label: string;
  idea: string;
  badge: string;
};

export type DraftGame = {
  id: string;
  templateId?: string;
  idea: string;
  themeId: string | null;
  title: string;
  game: AnyGame;
  updatedAt: string;
};

export type PublishedGame = {
  id: string;
  templateId?: string;
  title: string;
  idea: string;
  themeId: string | null;
  authorNickname: string;
  heroName: string;
  publishedAt: string;
  game: AnyGame;
};
