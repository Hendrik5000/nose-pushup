import { useState } from "react";
import { useDeviceList } from "./useDeviceList";
import { drills, nextStep, reorder, validStep, type PlanStep } from "@/lib/alo-milestones";
import { SmartRestTimer } from "@/components/SmartRestTimer";
export function LivePlan({ owner }: { owner: string }) {
  const { items, save, error, ready, reload } = useDeviceList(owner, "alo-live-plan", validStep);
  const [active, setActive] = useState<{ index: number; set: number } | null>(null);
  const [pause, setPause] = useState(false);
  const [done, setDone] = useState(false);
  const current = active && items[active.index];
  return (
    <details className="my-3 rounded-xl bg-muted/50 p-3 text-sm">
      <summary className="cursor-pointer py-2">Mein Trainingsplan · {items.length} Übungen</summary>
      <p className="mb-2 text-xs">
        Auf diesem Gerät. Die Liveansicht führt durch deine Vorgaben. Sie schreibt keine Ergebnisse
        oder XP.
      </p>
      {error && (
        <p role="alert">
          {error}
          <button
            type="button"
            onClick={() => {
              setActive(null);
              setPause(false);
              reload();
            }}
          >
            Neu laden
          </button>
        </p>
      )}
      {active && current ? (
        <section className="grid gap-3" aria-label="Live-Training">
          <h3 role="status">
            {pause ? "Als Nächstes" : "Jetzt"} · {drills[current.drill]} · Satz {active.set}/
            {current.sets} · {current.target}{" "}
            {current.drill === "plank" ? "Sekunden" : "Wiederholungen"}
          </h3>
          {pause ? (
            <SmartRestTimer
              exerciseId={current.drill}
              onDone={() => setPause(false)}
              onSkip={() => setPause(false)}
            />
          ) : (
            <button
              className="min-h-11 rounded-xl bg-primary text-primary-foreground"
              type="button"
              onClick={() => {
                const next = nextStep(items, active.index, active.set);
                setActive(next);
                setPause(!!next);
                setDone(!next);
              }}
            >
              Satz beendet
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setActive(null);
              setPause(false);
            }}
          >
            Liveansicht schließen
          </button>
        </section>
      ) : (
        <>
          {done && <p role="status">Plan durchlaufen</p>}
          {items.map((step, i) => (
            <form
              key={step.id}
              className="my-3 grid gap-2 rounded-xl border p-2"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                const replacement = {
                  ...step,
                  drill: form.get("drill"),
                  sets: Number(form.get("sets")),
                  target: Number(form.get("target")),
                };
                if (validStep(replacement))
                  save(items.map((old, j) => (j === i ? replacement : old)));
              }}
            >
              <label>
                Übung {i + 1}{" "}
                <select
                  className="min-h-11 rounded-lg bg-background p-2"
                  name="drill"
                  defaultValue={step.drill}
                >
                  {Object.entries(drills).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["sets", "Sätze", 20],
                    ["target", "Wdh. oder Plank-Sekunden", 999],
                  ] as const
                ).map(([name, label, max]) => (
                  <label key={name}>
                    {label}{" "}
                    <input
                      className="min-h-11 w-16 rounded-lg bg-background p-1"
                      name={name}
                      type="number"
                      min={1}
                      max={max}
                      required
                      defaultValue={step[name]}
                    />
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap gap-3 [&>button]:min-h-11">
                <button type="submit">Speichern</button>
                <button type="button" disabled={!i} onClick={() => save(reorder(items, i, -1))}>
                  Hoch
                </button>
                <button
                  type="button"
                  disabled={i === items.length - 1}
                  onClick={() => save(reorder(items, i, 1))}
                >
                  Runter
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("Übung aus dem Plan entfernen?"))
                      save(items.filter((_, j) => i !== j));
                  }}
                >
                  Entfernen
                </button>
              </div>
            </form>
          ))}
          <div className="flex flex-wrap gap-3">
            <button
              className="min-h-11"
              type="button"
              disabled={!ready || items.length >= 30}
              onClick={() =>
                save([...items, { id: crypto.randomUUID(), drill: "pushup", target: 10, sets: 3 }])
              }
            >
              + Übung
            </button>
            <button
              type="button"
              className="min-h-11 rounded-xl bg-primary px-3 text-primary-foreground"
              disabled={!items.length}
              onClick={() => {
                setDone(false);
                setActive({ index: 0, set: 1 });
              }}
            >
              Gespeicherten Plan starten
            </button>
          </div>
        </>
      )}
    </details>
  );
}
