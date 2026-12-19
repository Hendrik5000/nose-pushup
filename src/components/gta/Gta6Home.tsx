import { useState, type CSSProperties } from "react";
import { Car, ChevronRight, MapPin, Wallet } from "lucide-react";
import "./gta-overview.css";
import { activeGta6MissableWarnings } from "@/lib/gta6-checklists";
import { formatGta6Date, formatGta6Money } from "@/lib/gta6-catalog";
import {
  addGta6Money,
  GTA6_PROGRESS_STORAGE_KEY,
  type Gta6Progress,
  type Gta6Storage,
} from "@/lib/gta6-progress";
import type { Gta6Mutate } from "./gta6-sections";
import { Gta6Import } from "./Gta6Import";

type Gta6HomeProps = {
  progress: Gta6Progress;
  mutate: Gta6Mutate;
  onReset: () => void;
  storage: Gta6Storage | null;
};

function OverviewRing({
  label,
  value,
  ratio,
  sub,
}: {
  label: string;
  value: string;
  ratio: number | null;
  sub?: string;
}) {
  const progress = ratio === null ? null : Math.max(0, Math.min(1, ratio));
  const style = { "--gta-ring-gap": 100 - (progress ?? 0) * 100 } as CSSProperties;
  return (
    <div className="gta-overview-ring" data-ratio={progress ?? "unavailable"}>
      <div className="gta-overview-dial" style={style}>
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <circle className="gta-overview-track" cx="32" cy="32" r="27" />
          {progress !== null && progress > 0 && (
            <circle className="gta-overview-value" cx="32" cy="32" r="27" pathLength="100" />
          )}
        </svg>
        <strong>{value}</strong>
      </div>
      <span>{label}</span>
      {sub && <small>{sub}</small>}
    </div>
  );
}

export function Gta6Home({ progress, mutate, onReset, storage }: Gta6HomeProps) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState("");

  const openMissions = progress.missions.filter((mission) => !mission.done).length;
  const found = progress.collectibles.filter((entry) => entry.found).length;
  const warnings = activeGta6MissableWarnings(progress);

  const bookMoney = (sign: 1 | -1) => {
    const value = Number(amount.replace(",", "."));
    if (!Number.isFinite(value) || value === 0) {
      setStatus("Bitte einen Betrag eingeben.");
      return;
    }
    mutate((draft) => addGta6Money(draft, sign * Math.abs(value), reason));
    setStatus(
      `${sign > 0 ? "Einnahme" : "Ausgabe"} von ${formatGta6Money(Math.abs(value))} gebucht.`,
    );
    setAmount("");
    setReason("");
  };

  const exportProgress = async () => {
    const payload = JSON.stringify(progress, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      setStatus("Spielstand als JSON kopiert.");
    } catch {
      setStatus("Kopieren nicht möglich – Zwischenablage blockiert?");
    }
  };

  return (
    <div className="gta-overview">
      <section aria-label="Spiel-Fortschritt" className="gta-overview-dials">
        <OverviewRing
          label="Story"
          value={`${progress.storyPercent}%`}
          ratio={progress.storyPercent / 100}
        />
        <OverviewRing
          label="Missionen"
          value={
            progress.missions.length
              ? `${progress.missions.length - openMissions}/${progress.missions.length}`
              : "—"
          }
          ratio={
            progress.missions.length
              ? (progress.missions.length - openMissions) / progress.missions.length
              : null
          }
          sub={progress.missions.length ? `${openMissions} offen` : "Keine Einträge"}
        />
        <OverviewRing
          label="Sammlungen"
          value={progress.collectibles.length ? `${found}/${progress.collectibles.length}` : "—"}
          ratio={progress.collectibles.length ? found / progress.collectibles.length : null}
          sub={progress.collectibles.length ? undefined : "Keine Einträge"}
        />
      </section>
      <section aria-label="Geld, Garage und Markierungen" className="gta-overview-counts">
        <div>
          <Wallet size={16} aria-hidden="true" />
          <div>
            <small>Geld</small>
            <strong>{formatGta6Money(progress.money)}</strong>
          </div>
        </div>
        <div>
          <Car size={16} aria-hidden="true" />
          <div>
            <small>Garage</small>
            <strong>{progress.garage.length}</strong>
          </div>
        </div>
        <div>
          <MapPin size={16} aria-hidden="true" />
          <div>
            <small>Markierungen</small>
            <strong>{progress.markers.length}</strong>
          </div>
        </div>
      </section>

      <details className="gta-home-fold">
        <summary>
          Verpassbare Inhalte <span>{warnings.length}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </summary>
        <div className="space-y-2">
          {warnings.map((warning) => (
            <div
              key={warning.id}
              role="note"
              className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
            >
              <p className="font-semibold">{warning.title}</p>
              <p className="mt-1 text-muted-foreground">{warning.detail}</p>
            </div>
          ))}
          {warnings.length === 0 && (
            <p className="text-sm text-muted-foreground">Keine Hinweise für deinen Spielstand.</p>
          )}
        </div>
      </details>

      <details className="gta-home-fold">
        <summary>
          Geld buchen <ChevronRight size={16} aria-hidden="true" />
        </summary>
        <div className="gta-home-fold-panel">
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="gta6-money-amount">
              Betrag in Dollar
            </label>
            <input
              id="gta6-money-amount"
              className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm sm:w-40"
              inputMode="decimal"
              placeholder="Betrag $"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
            <label className="sr-only" htmlFor="gta6-money-reason">
              Grund
            </label>
            <input
              id="gta6-money-reason"
              className="min-h-11 w-full flex-1 rounded-xl border border-border bg-background px-3 text-sm"
              placeholder="Grund (z. B. Mission, Shop)"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <button
              type="button"
              onClick={() => bookMoney(1)}
              className="min-h-11 rounded-xl bg-secondary px-4 text-sm font-semibold"
            >
              + Einnahme
            </button>
            <button
              type="button"
              onClick={() => bookMoney(-1)}
              className="min-h-11 rounded-xl bg-secondary px-4 text-sm font-semibold"
            >
              − Ausgabe
            </button>
          </div>
          {progress.moneyLog.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
              {progress.moneyLog.slice(0, 5).map((entry, index) => (
                <li key={`${entry.date}-${index}`}>
                  {formatGta6Date(entry.date)} · {entry.reason} ·{" "}
                  <span className={entry.amount >= 0 ? "text-emerald-500" : "text-rose-500"}>
                    {formatGta6Money(entry.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>

      <p aria-live="polite" className="gta-home-feedback">
        {status}
      </p>

      <details className="gta-home-fold">
        <summary>
          Spielstand verwalten <ChevronRight size={16} aria-hidden="true" />
        </summary>
        <div className="gta-home-fold-panel">
          <p className="mt-1 text-xs text-muted-foreground">
            Letzte Änderung: {formatGta6Date(progress.updatedAt)}. Lokaler Speicher-Key:{" "}
            <code>{GTA6_PROGRESS_STORAGE_KEY}</code>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportProgress}
              className="min-h-11 rounded-xl border border-border px-4 text-sm font-medium"
            >
              Als JSON kopieren
            </button>
            <button
              type="button"
              onClick={onReset}
              className="min-h-11 rounded-xl border border-rose-500/50 px-4 text-sm font-medium text-rose-500"
            >
              Spielstand zurücksetzen
            </button>
          </div>
          <Gta6Import storage={storage} progress={progress} mutate={mutate} />
        </div>
      </details>
    </div>
  );
}
