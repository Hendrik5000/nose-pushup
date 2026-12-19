import { useRef, useState, useSyncExternalStore } from "react";
import "./gta6-import.css";
import { formatGta6Date, formatGta6Money } from "@/lib/gta6-catalog";
import { confirmGta6Import, parseGta6Import } from "@/lib/gta6-import";
import { GTA6_BACKUP_STORAGE_KEY, type Gta6Progress, type Gta6Storage } from "@/lib/gta6-progress";
import type { Gta6Mutate } from "./gta6-sections";

const noSubscription = () => () => {};
const unavailable = () => true;
const button =
  "min-h-11 rounded-xl border border-[var(--studio-line)] px-4 font-medium motion-reduce:transition-none";

export function Gta6Import({
  storage,
  progress,
  mutate,
}: {
  storage: Gta6Storage | null;
  progress: Gta6Progress;
  mutate: Gta6Mutate;
}) {
  const blocked = useSyncExternalStore(
    storage?.subscribe ?? noSubscription,
    storage?.blocked ?? unavailable,
    unavailable,
  );
  const [json, setJson] = useState("");
  const [preview, setPreview] = useState<Gta6Progress | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);

  function reset(value = "") {
    setJson(value);
    setPreview(null);
    setError("");
    setStatus("");
  }
  function inspect(backup: boolean) {
    reset(backup ? "" : json);
    try {
      const source = backup ? storage?.getItem(GTA6_BACKUP_STORAGE_KEY) : json;
      if (!source) throw new Error("Keine lokale Sicherung für dieses Konto vorhanden.");
      setPreview(parseGta6Import(source));
      setJson(source);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Spielstand nicht lesbar.");
    }
  }
  function confirmImport() {
    if (!preview || blocked) return;
    try {
      const next = confirmGta6Import(storage, progress, json);
      mutate((draft) => {
        Object.assign(draft, next);
      });
      reset();
      setStatus("Spielstand importiert. Der vorherige Stand ist lokal gesichert.");
      input.current?.focus({ preventScroll: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import fehlgeschlagen.");
    }
  }
  return (
    <div className="gta6-import mt-4 space-y-3 text-sm text-[var(--studio-ink)]">
      {blocked && (
        <p role="alert" className="rounded-xl bg-[var(--studio-wash)] p-3">
          Lokaler Speicher blockiert oder voll. Änderungen können beim Neuladen verloren gehen.
          Bitte den Spielstand als JSON kopieren.
        </p>
      )}
      <details
        onToggle={(event) => {
          if (!event.currentTarget.open) reset();
        }}
      >
        <summary className="cursor-pointer py-3 font-semibold">Spielstand importieren</summary>
        <div className="space-y-3">
          <label className="block">
            JSON aus „Als JSON kopieren“ einfügen
            <textarea
              ref={input}
              className="mt-2 block w-full rounded-xl border border-[var(--studio-line)] bg-[var(--studio-paper)] p-3 font-mono"
              rows={4}
              spellCheck={false}
              value={json}
              onChange={(event) => reset(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={button}
              disabled={!json.trim()}
              onClick={() => inspect(false)}
            >
              Vorschau anzeigen
            </button>
            <button
              type="button"
              className={button}
              disabled={blocked}
              onClick={() => inspect(true)}
            >
              Letzte Sicherung prüfen
            </button>
          </div>
          {preview && (
            <section
              aria-live="polite"
              className="space-y-2 rounded-xl bg-[var(--studio-wash)] p-3"
            >
              <h3 className="font-semibold">Vorschau vom {formatGta6Date(preview.updatedAt)}</h3>
              <p>
                Geld {formatGta6Money(preview.money)} · Story {preview.storyPercent} % ·{" "}
                {preview.missions.length} Missionen · {preview.garage.length} Fahrzeuge ·{" "}
                {preview.collectibles.length} Sammelobjekte · {preview.markers.length}{" "}
                Kartenmarkierungen
              </p>
              <p>
                Der Import ersetzt den Spielstand dieses Kontos auf diesem Gerät. Der aktuelle Stand
                wird vorher gesichert und ersetzt die letzte Sicherung.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={button}
                  onClick={() => {
                    reset();
                    input.current?.focus();
                  }}
                >
                  Abbrechen
                </button>
                <button
                  type="button"
                  className={button + " bg-[var(--studio-panel)] disabled:opacity-50"}
                  disabled={blocked}
                  onClick={confirmImport}
                >
                  Sichern und Spielstand ersetzen
                </button>
              </div>
            </section>
          )}
          {error && <p role="alert">{error}</p>}
          <p role="status">{status}</p>
        </div>
      </details>
    </div>
  );
}
