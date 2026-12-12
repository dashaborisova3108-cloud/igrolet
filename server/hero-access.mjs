import { DraftError, getDraft } from "./drafts.mjs";
import { databaseRequest } from "./supabase.mjs";

const heroPath = /^\/api\/hero-art\/([a-f0-9]{64})\.png$/;

export async function requireWalkDraft(draftId, editToken) {
  const { draft } = await getDraft(draftId, editToken);

  if (draft.templateId !== "walk-v1") {
    throw new DraftError(
      400,
      "HERO_TEMPLATE_NOT_SUPPORTED",
      "Свой герой пока доступен только в режиме бродилки.",
    );
  }

  return draft;
}

export async function requireDraftHeroImage(draftId, editToken, imagePath) {
  const draft = await requireWalkDraft(draftId, editToken);
  const match = typeof imagePath === "string" && heroPath.exec(imagePath);

  if (!match || match[0] !== imagePath) {
    throw new DraftError(
      400,
      "INVALID_HERO_REFERENCE",
      "Некорректный путь к PNG.",
    );
  }

  const rows = await databaseRequest("hero_assets", {
    query: {
      select: "hash",
      draft_id: `eq.${draft.id}`,
      hash: `eq.${match[1]}`,
      limit: 1,
    },
  });

  if (rows.length !== 1) {
    throw new DraftError(
      404,
      "HERO_NOT_FOUND",
      "Картинка не найдена или недоступна.",
    );
  }

  return { draft, imagePath };
}
// Вызывать только после проверки токена и сохранения PNG.
export async function registerDraftHeroImage(draft, imagePath) {
  const match = typeof imagePath === "string" && heroPath.exec(imagePath);

  if (!match || match[0] !== imagePath) {
    throw new DraftError(
      400,
      "INVALID_HERO_REFERENCE",
      "Некорректный путь к PNG.",
    );
  }

  await databaseRequest("hero_assets", {
    method: "POST",
    query: { on_conflict: "draft_id,hash" },
    body: { draft_id: draft.id, hash: match[1] },
    ignoreDuplicates: true,
  });

  return { imagePath };
}
