import {
  ArtworkRequestError, draftArtPath, generateHeroPreview, generateSceneBackground,
  generateStoryItem, loadHeroPreview, type DraftAccess,
} from "./hero-api.ts";

import { fillArtSlots, type ArtSlot, type ArtPiece, type WorkshopArt } from "./workshop-sequence.ts";
import type { CodexArtwork } from "./codex-workshop";
export { artSlots, type WorkshopArt } from "./workshop-sequence.ts";

async function drawPiece(access: DraftAccess, slot: ArtSlot, hero: string): Promise<ArtPiece> {
  if (slot === "hero") {
    const result = await generateHeroPreview(access, hero);
    if (result.backgroundRemoved === false) throw new Error("Не получилось отделить героя от фона.");
    return { path: result.imagePath, png: await loadHeroPreview(access, result.imagePath) };
  }
  const png = slot === "background0" || slot === "background1"
    ? await generateSceneBackground(access, undefined, slot === "background0" ? 0 : 1)
    : await generateStoryItem(access, slot === "item1" || slot === "target" ? 1 : 0,
        slot === "platform" ? "platform" : slot === "exit" || slot === "target" ? "target" : "item");
  return { path: draftArtPath(png), png };
}

export async function completeWorkshopArt(
  access: DraftAccess, hero: string, existing: WorkshopArt,
  onProgress: (done: number, label: string, current: WorkshopArt) => void,
  isCurrent: () => boolean,
  saved?: CodexArtwork,
) {
  async function getPiece(slot: ArtSlot) {
    const path = saved?.[slot];
    return path ? {path, png:await loadHeroPreview(access,path)} : drawPiece(access,slot,hero);
  }
  return fillArtSlots(existing, getPiece, onProgress, isCurrent,
    (failure) => failure instanceof ArtworkRequestError &&
      ["HERO_LIMIT", "HERO_BUSY", "HERO_IMAGE_NOT_CONFIGURED", "HERO_FREE_MODEL_UNAVAILABLE",
        "ART_DISABLED", "HERO_GENERATION_DISABLED", "ART_BUSY", "STORAGE_UNAVAILABLE"].includes(failure.code || ""));
}
