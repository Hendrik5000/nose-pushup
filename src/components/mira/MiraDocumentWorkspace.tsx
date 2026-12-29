import { useEffect, useRef, useState } from "react";
import { FieldLeft } from "@/components/alo/AloLineField";
import { getAloOwnerEpoch } from "@/lib/alo-store";
import {
  localDocumentDigest,
  canEditMiraDocument,
  readMiraDocument,
  replaceMiraDocument,
  miraAttachmentPrompt,
} from "@/lib/mira-document-workspace";
import type { LocalMiraAttachment } from "@/lib/mira-attachments";

type Props = {
  items: LocalMiraAttachment[];
  disabled: boolean;
  onChange: (items: LocalMiraAttachment[]) => void;
  onPrompt?: (prompt: string) => void;
  language?: "de" | "en";
};

export function MiraDocumentWorkspace({ items, disabled, onChange, onPrompt, language }: Props) {
  const [edit, setEdit] = useState<{
    original: LocalMiraAttachment;
    text: string;
    epoch: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const request = useRef(0);
  const current = useRef({ items, disabled });
  current.current = { items, disabled };
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  const read = async (item: LocalMiraAttachment) => {
    const generation = ++request.current;
    const epoch = getAloOwnerEpoch();
    setError("");
    setReading(true);
    setEdit(null);
    try {
      const text = await readMiraDocument(item.file);
      if (
        request.current === generation &&
        getAloOwnerEpoch() === epoch &&
        current.current.items.includes(item) &&
        !current.current.disabled
      )
        setEdit({ original: item, text, epoch });
    } catch (e) {
      if (request.current === generation && getAloOwnerEpoch() === epoch)
        setError(e instanceof Error ? e.message : "Datei nicht lesbar.");
    } finally {
      if (request.current === generation) setReading(false);
    }
  };
  const draft =
    edit && items.includes(edit.original) && edit.epoch === getAloOwnerEpoch() ? edit : null;
  const summary = miraAttachmentPrompt(items, "summary", language);
  const image = miraAttachmentPrompt(items, "image", language);
  const commit = () => {
    if (!draft || disabled) return;
    try {
      onChange(replaceMiraDocument(items, draft.original, draft.text));
      setEdit(null);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Änderung nicht übernommen.");
    }
  };
  return (
    <div className="space-y-2 px-2 py-2 text-sm" aria-label="Dokumente und Bilder bearbeiten">
      <div className="flex flex-wrap gap-2">
        {summary && onPrompt && (
          <button
            type="button"
            className="rounded-full border px-3 py-1.5"
            disabled={disabled || !!draft}
            onClick={() => onPrompt(summary)}
          >
            Zusammenfassen
          </button>
        )}
        {image && onPrompt && (
          <button
            type="button"
            className="rounded-full border px-3 py-1.5"
            disabled={disabled || !!draft}
            onClick={() => onPrompt(image)}
          >
            Bilder erklären
          </button>
        )}
        {!draft &&
          items
            .filter((item) => canEditMiraDocument(item.file))
            .map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={disabled || reading}
                className="min-w-0 max-w-full truncate rounded-full border px-3 py-1.5"
                onClick={() => void read(item)}
              >
                Bearbeiten: {item.file.name}
              </button>
            ))}
      </div>
      {draft && (
        <div className="space-y-2" aria-label="Lokaler Dokumententwurf">
          <label
            className="block text-xs font-medium break-all"
            htmlFor={`mira-document-${draft.original.id}`}
          >
            {draft.original.file.name} · lokale Kopie
          </label>
          <details>
            <summary className="cursor-pointer">Lokal zusammenfassen</summary>
            <p className="text-xs">Bis zu drei Auszüge aus dieser Kopie, ohne Versand.</p>
            <ul className="list-disc pl-4 break-words">
              {localDocumentDigest(draft.text).map((text, index) => (
                <li key={index}>{text}</li>
              ))}
            </ul>
          </details>
          <textarea
            id={`mira-document-${draft.original.id}`}
            value={draft.text}
            disabled={disabled}
            onChange={(e) => setEdit({ ...draft, text: e.target.value })}
            maxLength={10000}
            rows={6}
            className="w-full rounded-xl border bg-background p-3 font-mono text-sm"
          />
          <FieldLeft value={draft.text} max={10000} />
          <p className="text-xs text-muted-foreground">
            Das Original bleibt unverändert. Nur der übernommene Anhang wird beim ausdrücklichen
            Senden übertragen.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={disabled}
              className="rounded-full bg-foreground px-3 py-2 text-background"
              onClick={commit}
            >
              Entwurf übernehmen
            </button>
            <button
              type="button"
              className="rounded-full border px-3 py-2"
              onClick={() => {
                setEdit(null);
                setError("");
              }}
            >
              Verwerfen
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
