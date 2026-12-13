export const ART_STYLES = {
  auto: {
    label: "Подобрать по идее",
    hint: "ИИ рисует всю игру в одной палитре, подобранной под её мир.",
    prompt: "Readably illustrated 2D storybook game.",
  },
  cartoon: {
    label: "Мультяшный",
    hint: "Чёткие контуры, тёплые цвета и простые формы.",
    prompt: "Clean illustrated 2D cartoon. Rounded shapes, crisp medium deep-slate outlines, matte colors and simple two-tone shading.",
  },
  mira: {
    label: "В стиле Миры",
    hint: "Рисованные детали, сине-сиреневая палитра и золотой свет.",
    prompt: "Hand-painted 2D children's storybook illustration with soft contours, fine navy outlines and matte painted shading. Do not add space scenery, stars, rockets or an astronaut unless requested.",
  },
} as const;

export type ArtStyleId = keyof typeof ART_STYLES;

export function isArtStyleId(value: unknown): value is ArtStyleId {
  return typeof value === "string" && Object.hasOwn(ART_STYLES, value);
}

export function artStyleId(value: unknown): ArtStyleId {
  return isArtStyleId(value) ? value : "auto";
}

const moods = [
  { pattern: /пустын|сахар|оазис|desert/u, palette: "sand gold, warm terracotta, muted turquoise and cocoa", treatment: "clean rounded cartoon with matte cel shading" },
  { pattern: /снег|ледян|аркти|зим|snow|arctic/u, palette: "ice blue, desaturated plum, cream and amber accents", treatment: "soft painted storybook layers with fine slate contours" },
  { pattern: /подвод|океан|морск|underwater|ocean/u, palette: "deep teal, seafoam, pearl and warm coral", treatment: "smooth softly shaded marine storybook illustration" },
  { pattern: /космос|планет|лун|звёзд|звезд|space|planet/u, palette: "indigo, lavender, starlight gold and soft apricot", treatment: "retro painted storybook with fine navy contours" },
  { pattern: /лес|сад|дерев|forest|garden/u, palette: "moss green, warm cream, muted teal and honey", treatment: "matte gouache-like shapes with rounded fine contours" },
] as const;

const otherMoods = [
  { palette: "warm coral, dusty teal, pale gold and cocoa", treatment: "crisp rounded cartoon outlines and flat matte shading" },
  { palette: "plum, pale jade, warm sand and copper", treatment: "soft painted shapes and fine plum outlines" },
  { palette: "slate blue, warm peach, moss green and ivory", treatment: "clean rounded storybook ink contours and matte two-tone shading" },
] as const;

type GameArtProfile = { id: ArtStyleId; palette: string; treatment: string; production?: boolean };

export function gameArtProfile(value: unknown, idea: string): GameArtProfile {
  const id = artStyleId(value);
  const normalized = idea.normalize("NFKC").toLowerCase().trim().replace(/\s+/gu, " ");
  let hash = 0;
  for (const char of normalized) hash = (Math.imul(31, hash) + char.codePointAt(0)!) >>> 0;
  const mood = moods.find(({ pattern }) => pattern.test(normalized)) ?? otherMoods[hash % otherMoods.length];
  return { id, palette: mood.palette, treatment: mood.treatment };
}

export function artDirection(value: unknown): string {
  const profile = typeof value === "object" && value !== null && "id" in value
    ? value as GameArtProfile
    : gameArtProfile(value, "");
  const style = ART_STYLES[profile.id];
  return [
    "FIXED ART DIRECTION FOR THIS GAME:",
    profile.production ? profile.treatment : style.prompt,
    !profile.production && profile.id === "auto" ? `Rendering: ${profile.treatment}.` : "",
    `Shared palette across the character, both scenery illustrations and all items: ${profile.palette}.`,
    "Reuse the shared contours, palette and matte shading; light from the upper left. Respect explicitly requested subject colors and setting. Keep backgrounds calmer than foreground art.",
    "No grain, realistic textures, pixel art, photography, glossy 3D rendering or heavy noise. The production magenta matte is not part of the artwork palette.",
  ].filter(Boolean).join(" ");
}
