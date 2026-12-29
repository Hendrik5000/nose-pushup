import { SettingsFlow } from "./SettingsFlow";
/**
 * Alo 1.224-1.228: "Meine Alo-Daten" in den Einstellungen.
 * - 1.224 Backup-Export (JSON-Download aller alo-local-Daten)
 * - 1.225 Backup-Import (Datei-Auswahl, schreibt nur alo-local-Keys)
 * - 1.226 Schriftgrößen-Stufen, 1.227 Bewegungs-Präferenz (gerätelokal)
 * - 1.228 Nutzungsstatistik (nur echte lokale Zählungen)
 * Alles bleibt auf dem Gerät — kein Upload, keine Synchronisation.
 */
import { useEffect, useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import {
  exportLocalData,
  hasLegacyUsage,
  importLocalData,
  readLocal,
  writeLocal,
} from "@/lib/local-store";
import { applyEffects, type EffectsPreference } from "@/lib/alo-effects";
import { getAloOwnerEpoch } from "@/lib/alo-store";
import {
  APP_LABELS,
  applyA11yPrefsToDocument,
  CONTRAST_LABELS,
  DEFAULT_A11Y_PREFS,
  EFFECTS_LABELS,
  MOTION_LABELS,
  normalizeA11yPrefs,
  normalizeUsageStore,
  TEXT_SCALE_LABELS,
  topApps,
  type A11yPrefs,
  type ContrastPreference,
  type MotionPreference,
  type TextScale,
} from "@/lib/alo-preferences";

const TEXT_SCALES: TextScale[] = ["standard", "gross", "xxl"];
const MOTION_OPTIONS: MotionPreference[] = ["system", "reduced", "subtle", "dynamic"];
const EFFECTS_OPTIONS: EffectsPreference[] = ["auto", "full", "reduced"];
const CONTRAST_OPTIONS: ContrastPreference[] = ["standard", "hoch"];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      data-preference={title}
      tabIndex={-1}
      className="rounded-2xl border border-border bg-card/50 p-4"
    >
      <h3 className="text-sm font-bold">{title}</h3>
      <div className="mt-3 space-y-2">{children}</div>
    </section>
  );
}

export function LocalDataPanel() {
  const [a11y, setA11y] = useState<A11yPrefs>(() =>
    normalizeA11yPrefs(readLocal("a11y-prefs", DEFAULT_A11Y_PREFS)),
  );
  const [saveFailed, setSaveFailed] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importEpoch = useRef(0);

  useEffect(() => {
    return () => {
      importEpoch.current += 1;
    };
  }, []);

  useEffect(() => {
    applyA11yPrefsToDocument(a11y, document);
    applyEffects(a11y.effects);
  }, [a11y]);

  const updateA11y = (next: A11yPrefs) => {
    setA11y(next);
    setSaveFailed(!writeLocal("a11y-prefs", next));
  };

  const handleExport = () => {
    const data = exportLocalData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `alo-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    const count = Object.keys(data.entries).length;
    setBackupMessage(
      count === 0
        ? "Keine lokalen Alo-Daten zum Exportieren vorhanden."
        : `Export erstellt: ${count} Datenbereiche.`,
    );
  };

  const handleImportFile = async (file: File) => {
    const ownerEpoch = getAloOwnerEpoch();
    const epoch = ++importEpoch.current;
    try {
      const text = await file.text();
      if (epoch !== importEpoch.current) return;
      if (getAloOwnerEpoch() !== ownerEpoch) {
        setBackupMessage("Konto gewechselt. Es wurde nichts importiert.");
        return;
      }
      const result = importLocalData(JSON.parse(text));
      if (result.error) {
        setBackupMessage(result.error);
        return;
      }
      setA11y(normalizeA11yPrefs(readLocal("a11y-prefs", DEFAULT_A11Y_PREFS)));
      applyA11yPrefsToDocument(
        normalizeA11yPrefs(readLocal("a11y-prefs", DEFAULT_A11Y_PREFS)),
        document,
      );
      setBackupMessage(
        `Import abgeschlossen: ${result.imported} Datenbereiche übernommen.${result.skipped ? ` ${result.skipped} nicht übernommen (nicht zugeordnet, fremdes Konto oder Speicherfehler).` : ""}`,
      );
    } catch {
      if (epoch === importEpoch.current)
        setBackupMessage("Datei konnte nicht gelesen werden — es wurde nichts geändert.");
    } finally {
      if (epoch === importEpoch.current && fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const usage = normalizeUsageStore(readLocal("usage", { opens: {}, firstOpenedAt: {} }));
  const top = topApps(usage, 5);

  return (
    <SettingsFlow>
      <Section title="Barrierefreiheit">
        <p className="text-sm text-muted-foreground">
          Diese Einstellungen gelten für Alo auf diesem Gerät.
        </p>
        <p className="text-sm font-semibold">Schriftgröße</p>
        <div role="group" aria-label="Schriftgröße" className="flex flex-wrap gap-2">
          {TEXT_SCALES.map((scale) => (
            <button
              key={scale}
              type="button"
              aria-pressed={a11y.textScale === scale}
              onClick={() => updateA11y({ ...a11y, textScale: scale })}
              className={`min-h-11 rounded-xl border px-4 text-sm font-semibold transition ${
                a11y.textScale === scale
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-secondary/40 text-muted-foreground"
              }`}
            >
              {TEXT_SCALE_LABELS[scale]}
            </button>
          ))}
        </div>
        <p className="pt-2 text-sm font-semibold">Bewegung</p>
        <div
          role="group"
          aria-label="Bewegung"
          aria-describedby="alo-motion-hint"
          className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,8.5rem),1fr))]"
        >
          {MOTION_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={a11y.motion === option}
              onClick={() => updateA11y({ ...a11y, motion: option })}
              className={`min-h-11 rounded-xl border px-4 text-sm font-semibold transition ${
                a11y.motion === option
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-secondary/40 text-muted-foreground"
              }`}
            >
              {MOTION_LABELS[option]}
            </button>
          ))}
        </div>
        <p id="alo-motion-hint" className="text-sm text-muted-foreground">
          Automatisch passt Effekte an die Geräteleistung an. Weniger Bewegung im System hat immer
          Vorrang.
        </p>
        {saveFailed && (
          <p role="status">Die Änderung gilt vorübergehend. Speichern war nicht möglich.</p>
        )}
        <p className="pt-2 text-sm font-semibold">Kontrast</p>
        {/* Alo 1.240: Kontrast-Präferenz (gerätelokal, data-alo-contrast auf <html>) */}
        <div role="group" aria-label="Kontrast" className="flex flex-wrap gap-2">
          {CONTRAST_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={a11y.contrast === option}
              onClick={() => updateA11y({ ...a11y, contrast: option })}
              className={`min-h-11 rounded-xl border px-4 text-sm font-semibold transition ${
                a11y.contrast === option
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-secondary/40 text-muted-foreground"
              }`}
            >
              {CONTRAST_LABELS[option]}
            </button>
          ))}
        </div>
        <p className="pt-2 text-sm font-semibold">Effekte</p>
        <div role="group" aria-label="Effekte" className="flex flex-wrap gap-2">
          {EFFECTS_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={a11y.effects === option}
              onClick={() => updateA11y({ ...a11y, effects: option })}
              className={`min-h-11 rounded-xl border px-4 text-sm font-semibold transition ${
                a11y.effects === option
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-secondary/40 text-muted-foreground"
              }`}
            >
              {EFFECTS_LABELS[option]}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Automatisch lässt Glas- und Nebeleffekte weg, wenn dieses Gerät beim Scrollen nicht
          mitkommt. Inhalte und Funktionen bleiben gleich.
        </p>
      </Section>

      <Section title="Backup (gerätelokal)">
        <p className="text-sm text-muted-foreground">
          Sichert, was Alo nur auf diesem Gerät speichert. Cloud-Daten sind nicht enthalten.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold"
          >
            <Download aria-hidden="true" className="h-4 w-4" /> Backup exportieren
          </button>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold">
            <Upload aria-hidden="true" className="h-4 w-4" /> Backup importieren
            <span className="sr-only">Backup-Datei auswählen (JSON)</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleImportFile(file);
              }}
            />
          </label>
        </div>
        <details className="alo-fold">
          <summary>Was dabei gilt</summary>
          <p className="text-sm text-muted-foreground">
            Gesundheitsprotokolle, gespeicherte Browserseiten, Fokus-Timer und Nutzungszahlen gelten
            nur für dieses Konto. Einträge anderer Konten und alte Einträge ohne Konto bleiben
            unverändert. Andere Einstellungen gelten für das ganze Gerät.
          </p>
        </details>
        {backupMessage && (
          <p role="status" className="text-sm text-muted-foreground">
            {backupMessage}
          </p>
        )}
      </Section>

      <Section title="Meine Alo-Nutzung">
        <p className="text-sm text-muted-foreground">
          Nur Aufrufe dieses Kontos auf diesem Gerät. Die Daten werden nicht synchronisiert.
        </p>
        {hasLegacyUsage() && (
          <p className="text-xs text-muted-foreground">
            Frühere geräteweite Zähler bleiben erhalten, werden aber keinem Konto zugeordnet.
          </p>
        )}
        {top.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Noch keine Öffnungen gezählt. Die Zählung beginnt, wenn du eine Alo-App öffnest.
            Unterseiten derselben App zählen nicht erneut.
          </p>
        ) : (
          <ol className="space-y-2">
            {top.map((entry, index) => (
              <li
                key={entry.key}
                className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 text-sm"
              >
                <span>
                  <span className="mr-2 font-semibold text-muted-foreground">{index + 1}.</span>
                  {APP_LABELS[entry.key]}
                </span>
                <span className="font-semibold">{entry.opens}× geöffnet</span>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </SettingsFlow>
  );
}
