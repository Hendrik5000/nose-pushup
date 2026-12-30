import { useEffect, useState } from "react";
import { MIRA_HEALTH_EVENT } from "@/lib/mira-doing";
import {
  WATER_GOAL_ML,
  addWaterMl,
  getWaterMl,
  hasLegacyHealthLog,
  parseWaterAmount,
  setWaterMl,
  undoWaterMl,
} from "@/lib/extra-features";
import { useGoalMoment } from "@/hooks/useGoalMoment";
import { CountUp } from "@/components/alo/CountUp";
import { WaterGlass } from "@/components/health/WaterGlass";
import { formatDecimal } from "@/lib/format-number";

const liters = (value: number) => formatDecimal(value / 1000, 2);

export function WaterTracker() {
  const [ml, setMl] = useState(() => getWaterMl());
  const [lastAdded, setLastAdded] = useState(0);
  const [customAmount, setCustomAmount] = useState("");
  const [status, setStatus] = useState("");
  const pct = Math.min(1, ml / WATER_GOAL_ML);
  const remaining = Math.max(0, WATER_GOAL_ML - ml);

  // Mira can note something while this page is open.
  useEffect(() => {
    const refresh = () => {
      setMl(getWaterMl());
      setLastAdded(0);
    };
    window.addEventListener(MIRA_HEALTH_EVENT, refresh);
    return () => window.removeEventListener(MIRA_HEALTH_EVENT, refresh);
  }, []);

  useGoalMoment("water", ml >= WATER_GOAL_ML, "Trinkziel erreicht!");

  const bump = (amount: number) => {
    const expected = getWaterMl() + amount;
    const saved = addWaterMl(amount);
    setMl(saved);
    if (saved !== expected) {
      setStatus("Wassermenge konnte nicht gespeichert werden.");
      return false;
    }
    setLastAdded(amount);
    setStatus(`${amount} ml hinzugefügt.`);
    return true;
  };

  const addCustom = () => {
    const amount = parseWaterAmount(customAmount);
    if (amount === null) {
      setStatus("Gib eine ganze Menge von 10 bis 2.000 ml ein.");
      return;
    }
    if (bump(amount)) setCustomAmount("");
  };

  const undoLast = () => {
    if (lastAdded <= 0) return;
    const expected = Math.max(0, getWaterMl() - lastAdded);
    const saved = undoWaterMl(lastAdded);
    setMl(saved);
    if (saved !== expected) {
      setStatus("Rückgängig konnte nicht gespeichert werden.");
      return;
    }
    setStatus(`${lastAdded} ml rückgängig gemacht.`);
    setLastAdded(0);
  };

  return (
    <section className="mt-4 rounded-3xl border border-border bg-card/60 p-4 backdrop-blur">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs text-muted-foreground">Wasser</div>
          <div className="mt-1 text-xl font-semibold tabular-nums">
            <CountUp value={ml} text={liters} /> / {formatDecimal(WATER_GOAL_ML / 1000)} L
          </div>
        </div>
        <WaterGlass share={pct} />
      </div>
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-secondary">
        <div
          data-fill
          className="h-full rounded-full bg-sky-400 transition-all"
          style={{ width: `${pct * 100}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
        {remaining > 0
          ? `${remaining.toLocaleString("de-DE")} ml bis zum Tagesziel`
          : "Tagesziel erreicht"}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {[250, 500, 750].map((amount) => (
          <button
            key={amount}
            type="button"
            onClick={() => bump(amount)}
            className="min-h-11 flex-1 rounded-xl border border-border bg-secondary/50 px-3 text-xs font-semibold"
          >
            +{amount} ml
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="alo-water-custom-amount">
          Eigene Wassermenge in Millilitern
        </label>
        <input
          id="alo-water-custom-amount"
          type="number"
          min={10}
          max={2000}
          step={10}
          inputMode="numeric"
          value={customAmount}
          onChange={(event) => setCustomAmount(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") addCustom();
          }}
          placeholder="Eigene ml"
          className="min-h-11 min-w-0 grow basis-32 rounded-xl border border-border bg-background/60 px-3 text-sm"
        />
        <button
          type="button"
          onClick={addCustom}
          className="min-h-11 rounded-xl border border-border bg-secondary/50 px-3 text-xs font-semibold"
        >
          Hinzufügen
        </button>
        <button
          type="button"
          onClick={undoLast}
          disabled={lastAdded === 0}
          className="min-h-11 rounded-xl border border-border px-3 text-xs text-muted-foreground disabled:opacity-50"
        >
          Rückgängig
        </button>
        <button
          type="button"
          onClick={() => {
            const saved = setWaterMl(0);
            setMl(saved);
            if (saved !== 0) {
              setStatus("Tageswert konnte nicht zurückgesetzt werden.");
              return;
            }
            setLastAdded(0);
            setStatus("Tageswert zurückgesetzt.");
          }}
          className="min-h-11 rounded-xl border border-border px-3 text-xs text-muted-foreground"
        >
          Reset
        </button>
      </div>
      {hasLegacyHealthLog("water") && (
        <p className="mt-2 text-xs text-muted-foreground">
          Ältere geräteweite Einträge bleiben unverändert und werden diesem Konto nicht automatisch
          zugeordnet.
        </p>
      )}
      {status && (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          {status}
        </p>
      )}
    </section>
  );
}
