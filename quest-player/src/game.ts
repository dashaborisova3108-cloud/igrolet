export type QuestAction = {
  label: string;
  nextScene: string;
  consequence?: string;
  unavailableText?: string;
  itemEffect?: { type: 'take' | 'use'; itemId: string };
  requiresFlag?: string;
  setsFlag?: string;
  hotspot?: { x: number; y: number; width?: number; image?: string };
};

export type Game = {
  title: string;
  startScene: string;
  items: Record<string, string>;
  itemImages?: Record<string, string>;
  scenes: Record<string, {
    title: string;
    text: string;
    litText?: string;
    actions: QuestAction[];
    art?: {
      background: string;
      lightFlag?: string;
      decoration?: { x: number; y: number; width: number; image: string };
    };
  }>;
};

export type Progress = {
  sceneId: string;
  inventory: string[];
  flags: string[];
  pending: { text: string; nextScene: string } | null;
};

export function startGame(game: Game): Progress {
  return { sceneId: game.startScene, inventory: [], flags: [], pending: null };
}

export function isVisible(action: QuestAction, progress: Progress): boolean {
  if (action.requiresFlag && !progress.flags.includes(action.requiresFlag)) return false;
  if (action.setsFlag && progress.flags.includes(action.setsFlag)) return false;
  const effect = action.itemEffect;
  return effect?.type !== 'take' || !progress.inventory.includes(effect.itemId);
}

export function canChoose(action: QuestAction, progress: Progress): boolean {
  const effect = action.itemEffect;
  return isVisible(action, progress)
    && (effect?.type !== 'use' || progress.inventory.includes(effect.itemId));
}

export function chooseAction(progress: Progress, action: QuestAction): Progress {
  if (progress.pending || !canChoose(action, progress)) return progress;

  let inventory = progress.inventory;
  const effect = action.itemEffect;
  if (effect?.type === 'take') inventory = [...inventory, effect.itemId];
  if (effect?.type === 'use') inventory = inventory.filter((id) => id !== effect.itemId);
  const flags = action.setsFlag ? [...progress.flags, action.setsFlag] : progress.flags;

  if (action.consequence) {
    return { ...progress, inventory, flags, pending: { text: action.consequence, nextScene: action.nextScene } };
  }
  return { sceneId: action.nextScene, inventory, flags, pending: null };
}

export function advanceAction(progress: Progress): Progress {
  if (!progress.pending) return progress;
  return { ...progress, sceneId: progress.pending.nextScene, pending: null };
}
