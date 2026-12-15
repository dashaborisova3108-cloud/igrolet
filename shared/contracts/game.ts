import type { ArtStyleId } from "../art-style.ts";
import type { ArtBrief } from "../art-brief.ts";
import type { WalkChallenge } from "../walk/challenges.ts";


export type GenerateGameRequest = {
  idea: string;
  themeId?: string;
  artStyleId?: ArtStyleId;
  templateId?: "walk-v1" | "space-v1";
};

export type WalkItem = {
  id: string;
  name: string;
  x: number;
  y: number;
  image: string;
};

export type WalkTarget = {
  x: number;
  closedLabel: string;
  openLabel: string;
  closedImage?: string;
  openImage?: string;
  actionLabel: string;
};

export type WalkMessages = {
  start: string;
  revealed?: string;
  carrying: string;
  completed: string;
  inspectTip?: string;
  collectTip: string;
  applyTip: string;
  exitTip?: string;
};

export type WalkStage = {
  title: string;
  background: string;
  artMirror?: boolean;
  floorY: number;
  challenge?: WalkChallenge;
  spawnX: number;
  platform?: {
    left: number;
    right: number;
    height: number;
    image: string;
    inspectLabel: string;
  };
  item: WalkItem;
  target: WalkTarget;
  messages: WalkMessages;
};

export type WalkGame = {
  projectGame?: import('../project-game.ts').ProjectGame;
  tableGame?: import('../table-game.ts').TablePlan;
  director?: import('../director.ts').DirectorPlan;
  version: 1;
  artStyleId?: ArtStyleId;
  artBrief?: ArtBrief;
  title?: string;
  goal?: string;
  hero: {
    name: string;
    walkSheet: string;
    customSprite?: string;
    neutralFace?: string;
    blinkSheet?: string;
    crouchPose?: string;
    happyPose?: string;
    portrait?: string;
  };
  stages: [
    WalkStage & {
      platform: NonNullable<WalkStage["platform"]>;
      target: WalkTarget & {
        closedImage: string;
        openImage: string;
      };
      messages: WalkMessages & {
        revealed: string;
        inspectTip: string;
        exitTip: string;
      };
    },
    WalkStage,
    { kind: "lake"; title: string; background?: string; win?: string;
      bridge?: "ice" | "leaves" | "stones" | "stars" | "clouds"; bridgeArt?: string;
      alternateBridgeArt?: string; goalArt?: string; cutaway?: boolean;
      glowItem?: Pick<WalkItem, 'name' | 'image'> }?,
  ];
};

export type GenerateGameSuccess = {
  game: WalkGame;
};

export type GenerateGameError = {
  error: {
    code: string;
    message: string;
    retryable: boolean;
  };
};
