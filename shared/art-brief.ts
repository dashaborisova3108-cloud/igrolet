import { gameArtProfile } from "./art-style.ts";

export const visualStyles = {
  storybook: "Hand-painted picture-book animation, with expressive rounded silhouettes, drawing-like brown or deep local-color contours, carefully controlled edge weight, warm reflected light, gentle form shadows and deliberate material details. Polished, crisp matte 2D; clear at phone size.",
  animation: "High-end 2D animated adventure, with expressive poses, clean variable-weight colored contours, dimensional cel shading, subtle reflected highlights and solid sculpted shapes. Avoid uniform heavy black outlines, cheap clip art or glossy 3D.",
  gouache: "Layered illustrated fairy tale, with clean graphic silhouettes, hand-placed color accents, soft layered opaque paint, fine selective outlines and delicate bounce light. Restrained grain-free finish with visible separation between foreground and distant planes.",
} as const;

export const visualSubjects = ["hero", "background0", "background1", "item0", "item1", "platform", "exit", "target"] as const;
export type VisualSubject = typeof visualSubjects[number];
export type ArtBrief = { treatment: keyof typeof visualStyles } & Record<VisualSubject, string>;

export function isArtBrief(value: unknown): value is ArtBrief {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return Object.keys(row).length === visualSubjects.length + 1 &&
    typeof row.treatment === "string" && Object.hasOwn(visualStyles, row.treatment) &&
    visualSubjects.every((key) => {
      const field = row[key];
      return typeof field === "string" && field.length >= 5 && field.length <= 230 &&
        /[A-Za-z]/u.test(field) && !/[^\x20-\x7e]|[<>]/u.test(field);
    });
}

export function productionArtDirection(brief: ArtBrief | undefined, preset: unknown, idea: string) {
  const profile = gameArtProfile(preset, idea);
  return brief ? {
    ...profile,
    treatment: visualStyles[brief.treatment],
    production: true,
  } : profile;
}
