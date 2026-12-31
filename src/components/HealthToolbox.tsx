/**
 * Health-Werkzeugkasten: Messwerte werden hier nur angezeigt oder lokal verarbeitet.
 * Nur die bevorzugte Anzeigeeinheit wird im Konto gespeichert:
 * 1. CSV-Export der Gesundheitsdaten
 * 2. BMI-Rechner mit gerätelokal gespeicherter Körpergröße
 * 3. Gesundheits-Meilensteine
 * 4. kg/lb-Einheiten-Umschalter
 * 5. Schlaf-Insights
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  getAccountPreferenceStatus,
  resolveWeightUnitConflict,
  saveAccountPreference,
  subscribeAccountPreference,
} from "@/lib/account-preferences-sync";
import { Download, Ruler, Trophy, Scale, Moon } from "lucide-react";
import { buildHealthCsv, downloadHealthCsv, type HealthExportEntry } from "@/lib/health-export";
import {
  bmiCategory,
  calculateBmi,
  getStoredHeightCm,
  setStoredHeightCm,
} from "@/lib/body-metrics";
import { evaluateHealthMilestones } from "@/lib/health-milestones";
import {
  formatWeight,
  readLegacyWeightUnit,
  readWeightUnitPreference,
  kgToLb,
  lbToKg,
  writeWeightUnitPreference,
  type WeightUnit,
} from "@/lib/weight-units";
import { summarizeSleep } from "@/lib/sleep-insights";
import { formatDecimal } from "@/lib/format-number";

const cardClass = "rounded-3xl border border-border bg-card/60 p-4 backdrop-blur";
const labelClass = "text-xs text-muted-foreground";

export function HealthToolbox({
  entries,
  isAnonymous = false,
}: {
  entries: HealthExportEntry[];
  isAnonymous?: boolean;
}) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const owner = getAloOwner();
  return (
    <AccountHealthToolbox
      key={(owner ?? "none") + ":" + epoch}
      owner={owner}
      epoch={epoch}
      entries={entries}
      isAnonymous={isAnonymous}
    />
  );
}

function AccountHealthToolbox({
  entries,
  owner,
  epoch,
  isAnonymous,
}: {
  entries: HealthExportEntry[];
  owner: string | null;
  epoch: number;
  isAnonymous: boolean;
}) {
  const [heightCm, setHeightCm] = useState<number | null>(() => getStoredHeightCm(owner));
  const [heightInput, setHeightInput] = useState<string>(() => {
    const value = getStoredHeightCm(owner);
    return value == null ? "" : String(value);
  });
  const [heightMsg, setHeightMsg] = useState<string | null>(null);
  const [unit, setUnit] = useState<WeightUnit>("kg");
  const [unitStatus, setUnitStatus] = useState<"local" | "pending" | "synced" | "conflict">(
    "local",
  );
  const [legacyUnit, setLegacyUnit] = useState<WeightUnit | null>(null);
  const [unitMessage, setUnitMessage] = useState("");
  useEffect(() => {
    if (!owner) return;
    const refresh = () => {
      if (getAloOwner() !== owner || getAloOwnerEpoch() !== epoch) return;
      try {
        const saved = readWeightUnitPreference(owner, window.localStorage);
        setUnit(saved ?? "kg");
        setLegacyUnit(
          saved === null && !isAnonymous ? readLegacyWeightUnit(window.localStorage) : null,
        );
        setUnitStatus(isAnonymous ? "local" : getAccountPreferenceStatus(owner, "weight-unit"));
      } catch {
        setUnitStatus("conflict");
        setLegacyUnit(null);
      }
    };
    refresh();
    const unsubscribe = subscribeAccountPreference(owner, "weight-unit", refresh, true);
    window.addEventListener("storage", refresh);
    return () => {
      unsubscribe();
      window.removeEventListener("storage", refresh);
    };
  }, [owner, epoch, isAnonymous]);
  const [convertInput, setConvertInput] = useState<string>("");
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const latestWeight = useMemo(() => {
    const withWeight = entries
      .filter((e) => e.weight_kg != null)
      .sort((a, b) => a.day.localeCompare(b.day));
    return withWeight.length ? (withWeight[withWeight.length - 1].weight_kg as number) : null;
  }, [entries]);

  const bmi = useMemo(
    () => (latestWeight != null && heightCm != null ? calculateBmi(latestWeight, heightCm) : null),
    [latestWeight, heightCm],
  );
  const bmiCat = bmi != null ? bmiCategory(bmi) : null;
  const milestones = useMemo(() => evaluateHealthMilestones(entries), [entries]);
  const sleep = useMemo(() => summarizeSleep(entries), [entries]);

  const saveHeight = () => {
    if (!owner || getAloOwner() !== owner || getAloOwnerEpoch() !== epoch) {
      setHeightMsg("Bitte öffne deinen Gesundheitsbereich erneut.");
      return;
    }
    const value = Number(heightInput.replace(",", "."));
    if (heightInput.trim() === "") {
      if (!setStoredHeightCm(owner, null)) {
        setHeightMsg("Körpergröße konnte nicht entfernt werden.");
        return;
      }
      setHeightCm(null);
      setHeightMsg("Körpergröße entfernt.");
      return;
    }
    if (!Number.isFinite(value) || value < 80 || value > 250) {
      setHeightMsg("Bitte eine Größe zwischen 80 und 250 cm eingeben.");
      return;
    }
    if (!setStoredHeightCm(owner, value)) {
      setHeightMsg("Körpergröße konnte nicht sicher gespeichert werden.");
      return;
    }
    setHeightCm(value);
    setHeightMsg("Körpergröße für dein Konto lokal gespeichert (nicht in der Datenbank).");
  };

  const runExport = () => {
    if (entries.length === 0) {
      setExportMsg("Noch keine Einträge zum Exportieren.");
      return;
    }
    downloadHealthCsv(entries);
    setExportMsg(`${entries.length} Einträge als CSV exportiert.`);
  };

  const changeUnit = (next: WeightUnit) => {
    if (!owner || getAloOwner() !== owner || getAloOwnerEpoch() !== epoch) return;
    try {
      if (isAnonymous) writeWeightUnitPreference(owner, next, window.localStorage);
      else if (!saveAccountPreference(owner, "weight-unit", next)) throw Error("Nicht bestätigt");
      setUnit(next);
      setLegacyUnit(null);
      setUnitMessage("");
      setUnitStatus(isAnonymous ? "local" : getAccountPreferenceStatus(owner, "weight-unit"));
    } catch {
      setUnitMessage("Einheit konnte nicht sicher gespeichert werden.");
    }
  };

  const convertValue = Number(convertInput.replace(",", "."));
  const converted =
    Number.isFinite(convertValue) && convertValue > 0
      ? unit === "kg"
        ? `${formatDecimal(kgToLb(convertValue))} lb`
        : `${formatDecimal(lbToKg(convertValue))} kg`
      : null;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <section className={cardClass} aria-labelledby="alo-health-export-title">
        <div className="flex items-center gap-2">
          <Download aria-hidden="true" className="h-4 w-4 text-primary" />
          <h3 id="alo-health-export-title" className={labelClass}>
            Datenexport (CSV)
          </h3>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Exportiere deine erfassten Gesundheitswerte als CSV – direkt aus diesem Browser.
        </p>
        <button
          type="button"
          onClick={runExport}
          className="mt-3 min-h-11 w-full rounded-xl border border-border bg-secondary/50 px-3 text-xs font-semibold"
        >
          CSV exportieren
        </button>
        {exportMsg && (
          <p role="status" className="mt-2 text-xs text-muted-foreground">
            {exportMsg}
          </p>
        )}
      </section>

      <section className={cardClass} aria-labelledby="alo-health-bmi-title">
        <div className="flex items-center gap-2">
          <Ruler aria-hidden="true" className="h-4 w-4 text-primary" />
          <h3 id="alo-health-bmi-title" className={labelClass}>
            BMI (lokal)
          </h3>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Körpergröße bleibt auf diesem Gerät, getrennt für jedes Konto. Alte Gerätewerte ohne
          Kontozuordnung werden nicht angezeigt. Bitte gib deine eigene Größe ein, wenn sie fehlt.
        </p>
        <div className="mt-3 flex gap-2">
          <label className="sr-only" htmlFor="alo-health-height-input">
            Körpergröße in Zentimetern
          </label>
          <input
            id="alo-health-height-input"
            type="number"
            min={80}
            max={250}
            inputMode="numeric"
            value={heightInput}
            onChange={(e) => setHeightInput(e.target.value)}
            placeholder="Größe in cm"
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-background/60 px-3 text-sm"
          />
          <button
            type="button"
            onClick={saveHeight}
            className="min-h-11 rounded-xl border border-border bg-secondary/50 px-3 text-xs font-semibold"
          >
            Speichern
          </button>
        </div>
        {bmi != null && bmiCat ? (
          <p className="mt-3 text-sm">
            <strong className="tabular-nums">{formatDecimal(bmi)}</strong>{" "}
            <span className="text-xs text-muted-foreground">
              · {bmiCat.label} · letztes Gewicht {formatWeight(latestWeight ?? 0, unit)}
            </span>
          </p>
        ) : (
          <p className="mt-3 text-xs text-muted-foreground">
            {latestWeight == null
              ? "BMI erscheint, sobald ein Gewicht erfasst ist."
              : "Ergänze deine Körpergröße für den BMI."}
          </p>
        )}
        {heightMsg && (
          <p role="status" className="mt-2 text-xs text-muted-foreground">
            {heightMsg}
          </p>
        )}
        <p className="mt-2 text-[10px] text-muted-foreground">
          BMI ist eine grobe Einordnung und keine medizinische Einschätzung.
        </p>
      </section>

      <section className={cardClass} aria-labelledby="alo-health-milestones-title">
        <div className="flex items-center gap-2">
          <Trophy aria-hidden="true" className="h-4 w-4 text-primary" />
          <h3 id="alo-health-milestones-title" className={labelClass}>
            Meilensteine
          </h3>
        </div>
        <ul className="mt-3 space-y-1.5">
          {milestones.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-2 text-xs">
              <span
                className={m.achieved ? "font-medium text-foreground" : "text-muted-foreground"}
              >
                {m.achieved ? "✅" : "⬜"} {m.label}
              </span>
              {m.achievedOn && (
                <span className="shrink-0 tabular-nums text-[10px] text-muted-foreground">
                  {new Date(m.achievedOn).toLocaleDateString("de-DE")}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className={cardClass} aria-labelledby="alo-health-units-title">
        <div className="flex items-center gap-2">
          <Scale aria-hidden="true" className="h-4 w-4 text-primary" />
          <h3 id="alo-health-units-title" className={labelClass}>
            kg / lb
          </h3>
        </div>
        <div className="mt-3 flex gap-2" role="group" aria-label="Gewichtseinheit">
          {(["kg", "lb"] as const).map((u) => (
            <button
              key={u}
              type="button"
              aria-pressed={unit === u}
              onClick={() => changeUnit(u)}
              className={`min-h-11 flex-1 rounded-xl border px-3 text-xs font-semibold ${
                unit === u ? "border-primary bg-primary/15" : "border-border bg-secondary/40"
              }`}
            >
              {u === "kg" ? "Kilogramm" : "Pfund (lb)"}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
          {unitMessage ||
            (unitStatus === "synced"
              ? "Einheit im Konto gespeichert"
              : unitStatus === "pending"
                ? "Warten auf Kontoabgleich"
                : unitStatus === "conflict"
                  ? "Konto und Gerät unterscheiden sich. Wähle eine Einheit oder die Kontoeinstellung."
                  : "Einheit bisher auf diesem Gerät bestätigt")}
        </p>
        {legacyUnit && (
          <button
            type="button"
            className="mt-2 min-h-11 rounded-xl border border-border px-3 text-xs"
            onClick={() => changeUnit(legacyUnit)}
          >
            Bisherige Geräteeinheit übernehmen
          </button>
        )}
        {owner && !isAnonymous && unitStatus === "conflict" && (
          <button
            type="button"
            className="mt-2 min-h-11 rounded-xl border border-border px-3 text-xs"
            onClick={() => {
              if (getAloOwner() === owner && getAloOwnerEpoch() === epoch)
                resolveWeightUnitConflict(owner, false);
            }}
          >
            Kontoeinheit übernehmen
          </button>
        )}
        {latestWeight != null && (
          <p className="mt-2 text-xs text-muted-foreground">
            Letztes Gewicht: {formatWeight(latestWeight, unit)}
          </p>
        )}
        <div className="mt-2 flex gap-2">
          <label className="sr-only" htmlFor="alo-health-convert-input">
            Wert umrechnen
          </label>
          <input
            id="alo-health-convert-input"
            type="number"
            min={0}
            step="0.1"
            inputMode="decimal"
            value={convertInput}
            onChange={(e) => setConvertInput(e.target.value)}
            placeholder={`Wert in ${unit} umrechnen`}
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-background/60 px-3 text-sm"
          />
        </div>
        {converted && (
          <p role="status" className="mt-2 text-xs text-muted-foreground">
            = {converted}
          </p>
        )}
      </section>

      <section className={`${cardClass} sm:col-span-2`} aria-labelledby="alo-health-sleep-title">
        <div className="flex items-center gap-2">
          <Moon aria-hidden="true" className="h-4 w-4 text-primary" />
          <h3 id="alo-health-sleep-title" className={labelClass}>
            Schlaf-Insights
          </h3>
        </div>
        <p className="mt-2 text-sm">{sleep.message}</p>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Nächte erfasst</dt>
            <dd className="mt-0.5 text-base font-semibold tabular-nums">{sleep.nights}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Ø Dauer</dt>
            <dd className="mt-0.5 text-base font-semibold tabular-nums">
              {sleep.averageHours != null ? `${formatDecimal(sleep.averageHours)} h` : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Längste Nacht</dt>
            <dd className="mt-0.5 text-base font-semibold tabular-nums">
              {sleep.bestNight ? `${formatDecimal(sleep.bestNight.hours)} h` : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Regelmäßigkeit</dt>
            <dd className="mt-0.5 text-base font-semibold">{sleep.consistency}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
