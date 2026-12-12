export type GenerateGameRequest = {
  idea: string;
  themeId?: string;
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
  floorY: number;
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
  version: 1;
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
    { kind: "lake"; title: string }?,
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
