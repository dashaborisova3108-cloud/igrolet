import { useEffect, useState } from "react";
import { generateSceneBackground, type DraftAccess } from "../hero-api";

export function useImageUrl(image: Blob | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!image) {
      setUrl("");
      return;
    }
    const next = URL.createObjectURL(image);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [image]);
  return url;
}

export function SceneBackgroundEditor({ idea, initial, initialError, getAccess, onChoose, stageIndex = 0 }: {
  idea: string;
  initial: Blob | null;
  initialError?: string;
  stageIndex?: 0 | 1;
  getAccess: () => Promise<DraftAccess>;
  onChoose: (image: Blob, place: string) => void;
}) {
  const [description, setDescription] = useState("");
  const [preview, setPreview] = useState(initial);
  const [previewPlace, setPreviewPlace] = useState(idea);
  const [error, setError] = useState(initialError ?? "");
  const [busy, setBusy] = useState(false);
  const url = useImageUrl(preview);
  async function draw() {
    if (busy) return;
    if (!idea.trim()) {
      setError("Сначала напиши идею игры.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const place = description.trim();
      setPreview(await generateSceneBackground(await getAccess(), place || undefined, stageIndex));
      setPreviewPlace(place || idea);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось создать фон.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="coral-card hero-image-editor">
      <h2>{stageIndex === 0 ? "Где происходит игра?" : "Фон второй сцены"}</h2>
      <label htmlFor={"scene-description-" + stageIndex}>Уточни место или оставь поле пустым, чтобы взять его из сюжета.</label>
      <div className="hero-edit-row">
        <input id={"scene-description-" + stageIndex} value={description} maxLength={500}
          onChange={(event) => setDescription(event.target.value)} />
        <button type="button" className="coral-btn" disabled={busy} onClick={draw}>
          {busy ? "Рисуем…" : "Нарисовать фон"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {preview && url && (
        <div>
          <img className="draft-cover" src={url} alt={"Предпросмотр фона сцены " + (stageIndex + 1)} />
          <div className="preview-buttons">
            <button type="button" className="accept-btn hero-image-choose" onClick={() => {
              onChoose(preview, previewPlace);
              setPreview(null);
            }} disabled={busy}>Выбрать фон</button>
            <button type="button" className="secondary-btn hero-image-cancel"
              onClick={() => setPreview(null)} disabled={busy}>Отменить</button>
          </div>
        </div>
      )}
    </section>
  );
}
