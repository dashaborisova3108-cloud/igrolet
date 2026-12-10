export type WalkItem = { id: string; name: string; x: number; y: number; image: string };

export type WalkStage = {
  title: string;
  background: string;
  floorY: number;
  spawnX: number;
  platform?: { left: number; right: number; height: number; image: string; inspectLabel: string };
  item: WalkItem;
  target: { x: number; closedLabel: string; openLabel: string; closedImage?: string; openImage?: string; actionLabel: string };
  messages: {
    start: string;
    revealed?: string;
    carrying: string;
    completed: string;
    inspectTip?: string;
    collectTip: string;
    applyTip: string;
    exitTip?: string;
  };
};

export type WalkGame = {
  version: 1;
  hero: { name: string; walkSheet: string; neutralFace?: string; happyPose?: string; portrait?: string };
  stages: [WalkStage & {
    platform: NonNullable<WalkStage['platform']>;
    target: WalkStage['target'] & { closedImage: string; openImage: string };
    messages: WalkStage['messages'] & { revealed: string; inspectTip: string; exitTip: string };
  }, WalkStage];
};
