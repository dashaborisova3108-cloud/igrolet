import { useState } from "react";
import type { WalkGame } from "../../../shared/contracts/game";
import { generateStoryItem, type DraftAccess } from "../hero-api";
import { useImageUrl } from "./SceneBackgroundEditor";

type Index = 0 | 1;
type Role = "item" | "platform" | "target";
type ArtKey = Index | "platform" | "exit" | "target";
export type StoryItemImages = Partial<Record<ArtKey, Blob>>;

function Thumbnail({ image, name }: { image?: Blob; name: string }) {
  const url = useImageUrl(image ?? null);
  return url ? <img className="hero-avatar" src={url} alt={name} /> : null;
}

export function StoryItemsEditor({ game, images, getAccess, onImage, automaticPending, automaticFailed }: {
  game: WalkGame;
  images: StoryItemImages;
  getAccess: () => Promise<DraftAccess>;
  onImage: (key: ArtKey, image: Blob) => void;
  automaticPending: boolean;
  automaticFailed: boolean;
}) {
  const [busy, setBusy] = useState<ArtKey | null>(null);
  const [error, setError] = useState("");
  async function draw(key: ArtKey, index: Index, role: Role) {
    if (busy !== null || automaticPending) return;
    setError("");
    setBusy(key);
    try {
      onImage(key, await generateStoryItem(await getAccess(), index, role));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось нарисовать объект.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="coral-card hero-image-editor">
      <h2>Предметы и декорации</h2>
      <p>Сюжетные предметы рисуются автоматически. Декорации можно нарисовать отдельно.</p>
      {automaticPending && <p role="status">Рисуем предметы для двух сцен…</p>}
      {automaticFailed && !automaticPending && (
        <p role="status">Не все предметы удалось нарисовать. Игра запустится со стандартной картинкой там, где нет новой.</p>
      )}
      {([0, 1] as const).map((index) => {
        const stage = game.stages[index];
        const targets: { key: ArtKey; role: Role; label: string }[] = [
          { key: index, role: "item", label: "Предмет: " + stage.item.name },
          { key: index === 0 ? "exit" : "target", role: "target", label: (index === 0 ? "Выход: " : "Цель: ") + stage.target.closedLabel },
        ];
        if (index === 0 && stage.platform) {
          targets.push({ key: "platform", role: "platform", label: "Объект для осмотра: " + stage.platform.inspectLabel });
        }
        return (
          <section key={index}>
            <h3>Сцена {index + 1}: {stage.title}</h3>
            {targets.map(({ key, role, label }) => (
              <div className="hero-preview-box" key={key}>
                <Thumbnail image={images[key]} name={label} />
                <div className="hero-preview-info"><strong>{label}</strong></div>
                <button type="button" className="coral-btn" disabled={busy !== null || automaticPending}
                  onClick={() => void draw(key, index, role)}>
                  {busy === key ? "Рисуем…" : images[key] ? "Перерисовать" : "Нарисовать"}
                </button>
              </div>
            ))}
          </section>
        );
      })}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
