import { useEffect, useRef, useState } from "react";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import {
  MAX_DRAFT_BACKUP_BYTES,
  parseDraftBackup,
  type DraftBackup,
} from "@/lib/alo-code/draft-backup";
import { aloCodeSession, type AloCodeState } from "@/lib/alo-code/session";

function download(name: string, data: DraftBackup) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  if (blob.size > MAX_DRAFT_BACKUP_BYTES) throw new Error("Die Entwurfsdatei ist zu groß.");
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AloCodeDraftBackup({
  userId,
  state,
  onClose,
}: {
  userId: string;
  state: AloCodeState;
  onClose: () => void;
}) {
  const [preview, setPreview] = useState<DraftBackup | null>(null);
  const [message, setMessage] = useState("");
  const generation = useRef(0);
  const [reading, setReading] = useState(false);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  const locked = state.busy !== null;
  const canOpen = !locked && !state.changes.length && !state.work;
  async function selectFile(file: File | undefined) {
    const ticket = ++generation.current;
    const epoch = getAloOwnerEpoch();
    const current = () =>
      ticket === generation.current && getAloOwner() === userId && getAloOwnerEpoch() === epoch;
    setPreview(null);
    setMessage("");
    setReading(Boolean(file));
    if (!file) return;
    try {
      if (file.size > MAX_DRAFT_BACKUP_BYTES) throw new Error("Die Entwurfsdatei ist zu groß.");
      const text = await file.text();
      if (!current()) return;
      setPreview(parseDraftBackup(text));
    } catch (error) {
      if (current()) setMessage(error instanceof Error ? error.message : "Datei nicht lesbar.");
    } finally {
      if (current()) setReading(false);
    }
  }
  async function restore() {
    if (!preview || !canOpen || reading) return;
    const ticket = ++generation.current;
    const epoch = getAloOwnerEpoch();
    const current = () =>
      ticket === generation.current && getAloOwner() === userId && getAloOwnerEpoch() === epoch;
    setMessage("");
    if (await aloCodeSession.restoreDraftBackup(userId, preview)) {
      if (current()) onClose();
    } else if (current()) setMessage("Entwurf nicht übernommen. Prüfe den Hinweis zum Auftrag.");
  }
  function save() {
    try {
      const data = aloCodeSession.draftBackup(userId);
      download("alo-code-" + data.repository.replace("/", "-") + "-entwurf.json", data);
      setMessage("Download gestartet.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Entwurfsdatei nicht verfügbar.");
    }
  }
  return (
    <section className="work-card space-y-3" aria-label="Private Entwurfsdatei">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Entwurfsdatei</h2>
        <button
          type="button"
          className="min-h-11 rounded-xl px-3 text-sm text-muted-foreground"
          onClick={onClose}
        >
          Schließen
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        Nur geänderte Dateien, Repository, Branch und ursprüngliche Datei-IDs. Keine
        Verbindungsschlüssel oder Gesprächsverläufe. Der Quellcode selbst kann vertrauliche
        Informationen enthalten. Die Datei bleibt bei dir; Alo lädt sie nicht hoch.
      </p>
      {state.changes.length > 0 && (
        <button
          type="button"
          className="min-h-11 rounded-xl border border-border px-3 py-2 text-sm font-medium"
          disabled={locked}
          onClick={save}
        >
          Entwurf herunterladen
        </button>
      )}
      {canOpen ? (
        <>
          <label className="block text-sm font-medium">
            Entwurfsdatei auswählen
            <input
              type="file"
              accept=".json,application/json"
              className="mt-2 block w-full min-w-0 text-sm"
              disabled={reading}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                void selectFile(file);
              }}
            />
          </label>
          {preview && (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="break-all text-sm font-medium">
                {preview.repository} · {preview.baseBranch}
              </p>
              <p className="text-sm">{preview.files.length} Dateiänderungen</p>
              <ul className="max-h-40 space-y-1 overflow-y-auto text-sm text-muted-foreground">
                {preview.files.map((file) => (
                  <li key={file.path} className="break-all">
                    {file.path} ·{" "}
                    {file.content === null
                      ? "gelöscht"
                      : file.sourceSha === null
                        ? "neu"
                        : "geändert"}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                Alo prüft die ursprünglichen Datei-IDs im verbundenen Repository. Bei
                Überschneidungen wird nichts übernommen. Kein KI-Aufruf und kein GitHub-Push. Prüfe
                danach den Entwurf.
              </p>
              <button
                type="button"
                className="min-h-11 rounded-xl border border-border px-3 py-2 text-sm font-medium"
                disabled={!canOpen || reading}
                onClick={() => void restore()}
              >
                Entwurf übernehmen
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Zum Öffnen einer Datei muss der verbundene Arbeitsbereich frei sein.
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
    </section>
  );
}
