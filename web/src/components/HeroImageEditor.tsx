import { useEffect, useRef, useState } from "react";
import {
  type DraftAccess,
  generateHeroPreview,
  loadHeroPreview,
} from "../hero-api";
import type { DraftGame } from "../types";

export type HeroImageChoice = { path: string; png: Blob; backgroundRemoved?: boolean };

function HeroPicture({ png, label }: { png: Blob; label: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(png);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [png]);

  return url ? <img src={url} alt={label} width={144} height={144} /> : null;
}
export function HeroImageEditor({
  draft,
  current,
  getAccess,
  onChoose,
}: {
  draft: DraftGame;
  getAccess: () => Promise<DraftAccess>;
  current: HeroImageChoice | null;
  onChoose: (choice: HeroImageChoice) => void;
}) {
  const access = useRef<DraftAccess | null>(null);
  const [description, setDescription] = useState("");
  const [preview, setPreview] = useState<HeroImageChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function draw() {
    if (!description.trim() || busy) return;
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
        description.trim(),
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

  return (
    <section className="coral-card hero-image-editor">
      <h2>Как выглядит герой?</h2>
      <label htmlFor="hero-image-description">
        {current ? "Что изменить в герое?" : "Опиши своего героя"}
      </label>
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
          type="button"
          className="coral-btn"
          onClick={draw}
          disabled={busy || !description.trim()}
        >
          {busy ? "Рисуем…" : current ? "Показать вариант" : "Нарисовать"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {current && <HeroPicture png={current.png} label="Выбранный герой" />}
      {preview && (
        <div className="hero-preview-box">
          <HeroPicture png={preview.png} label="Новый вариант героя" />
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
              Выбрать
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
    </section>
  );
}
