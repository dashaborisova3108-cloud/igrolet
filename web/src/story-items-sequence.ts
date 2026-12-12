export type StoryItemIndex = 0 | 1;

export async function generateStoryItemsInOrder<T>(
  draw: (index: StoryItemIndex) => Promise<T>,
  onReady: (index: StoryItemIndex, image: T) => void,
  isCurrent: () => boolean,
): Promise<number> {
  let failed = 0;
  // Workers AI uses one shared slot for art. Do not send concurrent
  // requests or spend the free quota on automatic retries.
  for (const index of [0, 1] as const) {
    if (!isCurrent()) break;
    let image: T;
    try {
      image = await draw(index);
    } catch {
      failed++;
      continue;
    }
    if (!isCurrent()) break;
    onReady(index, image);
  }
  return failed;
}
