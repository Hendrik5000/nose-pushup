import { saveAloStartPage } from "@/lib/alo-start-page";
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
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

export function Gta6Home({ progress, mutate, onReset, storage }: Gta6HomeProps) {
  const navigate = useNavigate();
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

  const restoreClassicHome = () => {
    try {
      if (!saveAloStartPage(storage, "dashboard")) {
        throw new Error("Lokaler Speicher ist nicht verfügbar");
      }
      void navigate({ to: "/" });
    } catch {
      setStatus("Die Startseite konnte im Browser nicht gespeichert werden.");
    }
  };

  return (
    <div className="space-y-4">
      <section aria-label="Übersicht" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          { label: "Geld", value: formatGta6Money(progress.money) },
          { label: "Story", value: `${progress.storyPercent} %` },
          { label: "Offene Missionen", value: String(openMissions) },
          { label: "Garage", value: String(progress.garage.length) },
          { label: "Sammlungen", value: `${found}/${progress.collectibles.length}` },
          { label: "Markierungen", value: String(progress.markers.length) },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
            <p className="mt-1 text-xl font-semibold">{stat.value}</p>
          </div>
        ))}
      </section>

      <div className="h-2 overflow-hidden rounded-full bg-muted" role="presentation">
        <div
          className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 to-cyan-400"
          style={{ width: `${progress.storyPercent}%` }}
        />
      </div>

      <section aria-label="Verpassbare Inhalte" className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Verpassbares im Blick
        </h2>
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
      </section>

      <section aria-label="Geld buchen" className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Geld buchen
        </h2>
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
            className="min-h-11 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500"
          >
            + Einnahme
          </button>
          <button
            type="button"
            onClick={() => bookMoney(-1)}
            className="min-h-11 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-500"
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
      </section>

      <p aria-live="polite" className="text-sm text-muted-foreground">
        {status}
      </p>

      <section
        aria-label="Spielstand verwalten"
        className="rounded-2xl border border-border bg-card p-4"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Spielstand
        </h2>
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
          <button
            type="button"
            onClick={restoreClassicHome}
            className="min-h-11 rounded-xl border border-border px-4 text-sm font-medium"
          >
            Klassische Startseite wiederherstellen
          </button>
        </div>
        <Gta6Import storage={storage} progress={progress} mutate={mutate} />
      </section>
    </div>
  );
}
