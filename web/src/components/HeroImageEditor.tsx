import { useEffect, useRef, useState } from "react";
import {
  type DraftAccess,
  generateHeroPreview,
  loadHeroPreview,
} from "../hero-api";
import { DictationButton } from "./DictationButton";
import { appendDictation } from "../dictation";
import type { DraftGame } from "../types";

export type HeroImageChoice = { path: string; png: Blob; backgroundRemoved?: boolean };

const HERO_STYLE_CHIPS = [
  "Жёлтый дождевик",
  "Космический шлем",
  "Волшебная шляпа",
  "Красный шарф",
  "Крылья дракона",
];

function HeroPicture({ png, label }: { png: Blob; label: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(png);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [png]);

  return url ? <img src={url} alt={label} width={112} height={112} /> : null;
}

export function HeroImageEditor({
  draft,
  current,
  getAccess,
  onChoose,
  onClose,
}: {
  draft: DraftGame;
  getAccess: () => Promise<DraftAccess>;
  current: HeroImageChoice | null;
  onChoose: (choice: HeroImageChoice) => void;
  onClose?: () => void;
}) {
  const access = useRef<DraftAccess | null>(null);
  const [description, setDescription] = useState("");
  const [preview, setPreview] = useState<HeroImageChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (preview) document.querySelector(".hero-compare-grid")?.scrollIntoView({block:"center"});
  }, [preview]);

  async function draw(promptOverride?: string) {
    const prompt = (promptOverride ?? description).trim();
    if (!prompt || busy) return;
    if (!draft.idea.trim()) {
      setError("Сначала напиши идею игры.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const session = access.current ?? (await getAccess());
      access.current = session;
      const { imagePath: path, backgroundRemoved } = await generateHeroPreview(
        session,
        prompt,
        current?.path,
      );
      const png = await loadHeroPreview(session, path);
      setPreview({ path, png, backgroundRemoved });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не получилось нарисовать героя.",
      );
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void draw();
  }

  return (
    <section className="coral-card hero-image-editor">
      <div className="hero-editor-head">
        <h2>🎨 Как выглядит герой?</h2>
        {onClose && (
          <button
            type="button"
            className="secondary-btn"
            onClick={onClose}
            disabled={busy}
          >
            Свернуть
          </button>
        )}
      </div>

      <div className="hero-presets" role="group" aria-label="Быстрые идеи для героя">
        {HERO_STYLE_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            className="preset-chip"
            disabled={busy}
            onClick={() => setDescription(chip)}
          >
            ✦ {chip}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit}>
        <div className="dictation-label-row">
          <label htmlFor="hero-image-description">
            {current ? "Что изменить в герое?" : "Опиши своего героя"}
          </label>
          <DictationButton field="hero-image-description" disabled={busy}
            onText={(text) => setDescription((previous) => appendDictation(previous, text, 300))} />
        </div>
        <div className="hero-edit-row">
          <input
            id="hero-image-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={300}
            placeholder={
              current ? "Например, добавь красный шарф" : "Опиши внешний вид героя"
            }
          />
          <button
            type="submit"
            className="coral-btn"
            disabled={busy || !description.trim()}
          >
            {busy ? "Рисуем…" : current ? "Показать вариант" : "Нарисовать"}
          </button>
        </div>
      </form>

      {error && <p className="error-text" role="alert">{error}</p>}

      {(current || preview) && (
        <div className="hero-compare-grid">
          {current && (
            <figure className="hero-tile">
              <HeroPicture png={current.png} label="Выбранный герой" />
              <figcaption>Сейчас</figcaption>
            </figure>
          )}
          {preview && (
            <div className="hero-preview-box">
              <figure className="hero-tile">
                <HeroPicture png={preview.png} label="Новый вариант героя" />
                <figcaption>Новый вариант</figcaption>
              </figure>
              {preview.backgroundRemoved === false && (
                <p>Фон не отделился. Этот вариант нельзя выбрать для игры. Можно попробовать нарисовать ещё раз.</p>
              )}
              <div className="preview-buttons">
                <button
                  type="button"
                  className="accept-btn hero-image-choose"
                  disabled={busy || preview.backgroundRemoved === false}
                  onClick={() => {
                    onChoose(preview);
                    setPreview(null);
                    setDescription("");
                  }}
                >
                  Оставить
                </button>
                <button
                  type="button"
                  className="secondary-btn hero-image-cancel"
                  disabled={busy}
                  onClick={() => setPreview(null)}
                >
                  Отменить
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
