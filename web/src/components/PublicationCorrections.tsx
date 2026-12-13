import { useId, useState, type CSSProperties, type FormEvent } from "react";
import type { PublicationFieldError } from "../publication-api";
import {
  applyPublicationCorrections, correctionError, normalizeCorrection, publicationCorrections,
  type CorrectablePublication,
} from "../publication-corrections";

export type { CorrectablePublication } from "../publication-corrections";

const layout: CSSProperties = { display: "grid", gap: 12, margin: 0 };
const fieldStyle: CSSProperties = {
  width: "100%", boxSizing: "border-box", minHeight: 44, padding: "8px 12px",
  border: "1.5px solid var(--line)", borderRadius: 12, font: "inherit", fontSize: 16,
};

export function PublicationCorrections<T extends CorrectablePublication>({ fields, original, busy, onSubmit }: {
  fields: readonly PublicationFieldError[];
  original: T;
  busy: boolean;
  onSubmit: (corrected: T) => void;
}) {
  const prefix = useId();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [showErrors, setShowErrors] = useState(false);
  const known = publicationCorrections(original, fields);
  if (known.unavailable || !known.fields.length) {
    return <p className="error-text" role="alert">Не удалось открыть исправления. Игра не опубликована.</p>;
  }
  const current = ({ path, value }: { path: string; value: string }) => edits[path] ?? value;
  const changed = known.fields.some((field) => normalizeCorrection(current(field)) !== normalizeCorrection(field.value));

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !changed) return;
    setShowErrors(true);
    if (known.fields.some((field) => correctionError(current(field), field.spec))) return;
    const corrections = Object.fromEntries(known.fields.filter(
      (field) => normalizeCorrection(current(field)) !== normalizeCorrection(field.value),
    ).map((field) => [field.path, current(field)]));
    onSubmit(applyPublicationCorrections(original, fields, corrections));
  }

  return (
    <form onSubmit={submit} noValidate aria-labelledby={prefix + "-title"} style={layout}>
      <strong id={prefix + "-title"}>Поправь текст перед публикацией</strong>
      <p style={{ margin: 0 }}>Измени отмеченные фразы. Картинки и сама игра останутся прежними.</p>
      {known.fields.map((field, index) => {
        const id = prefix + "-" + index;
        const problem = showErrors && correctionError(current(field), field.spec);
        const props = {
          id, style: fieldStyle, value: current(field), maxLength: field.spec.limit, disabled: busy,
          "aria-invalid": problem ? true : undefined,
          "aria-describedby": id + "-hint",
          onChange: (event: { target: { value: string } }) =>
            setEdits((old) => ({ ...old, [field.path]: event.target.value })),
        };
        return (
          <label key={field.path} htmlFor={id} style={{ display: "grid", gap: 4 }}>
            <strong>{field.spec.label}</strong>
            {field.spec.multiline ? <textarea {...props} rows={2} /> : <input {...props} type="text" />}
            <small id={id + "-hint"} className="error-text">{problem || field.message}</small>
          </label>
        );
      })}
      <button type="submit" className="publish-btn" disabled={busy || !changed}>
        {busy ? "Проверяем игру…" : "Проверить и опубликовать"}
      </button>
    </form>
  );
}
