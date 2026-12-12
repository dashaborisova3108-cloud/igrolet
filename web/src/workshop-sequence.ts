export const artSlots = [
  ["hero", "герой"], ["background0", "фон первой сцены"], ["item0", "первый предмет"],
  ["platform", "платформа"], ["exit", "выход"], ["background1", "фон второй сцены"],
  ["item1", "второй предмет"], ["target", "финальный объект"],
] as const;
export type ArtSlot = typeof artSlots[number][0];
export type ArtPiece = { path: string; png: Blob };
export type WorkshopArt = Partial<Record<ArtSlot, ArtPiece>>;
export async function fillArtSlots(
  existing: WorkshopArt,
  draw: (slot: ArtSlot) => Promise<ArtPiece>,
  onProgress: (done: number, label: string, current: WorkshopArt) => void,
  isCurrent: () => boolean,
  shouldPause: (error: unknown) => boolean,
) {
  const current = { ...existing };
  let error = "";
  for (const [slot, label] of artSlots) {
    if (!isCurrent()) break;
    if (current[slot]) continue;
    onProgress(Object.keys(current).length, label, { ...current });
    try {
      const piece = await draw(slot);
      if (!isCurrent()) break;
      current[slot] = piece;
    } catch (failure) {
      if (!isCurrent()) break;
      const message = failure instanceof Error ? failure.message : "Не удалось получить рисунок.";
      error ||= message;
      if (shouldPause(failure)) {
        error = message;
        break;
      }
    }
  }
  return { artwork: current, error };
}
