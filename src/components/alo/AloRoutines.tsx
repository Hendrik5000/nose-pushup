import { useState } from "react";
import { LineField } from "@/components/alo/AloLineField";
import {
  MAX_ROUTINES,
  MAX_ROUTINE_STEPS,
  ROUTINE_APPS,
  readRoutines,
  runDueRoutines,
  saveRoutines,
  undoLastRun,
  type Routine,
  type RoutineApp,
  type RoutineStep,
} from "@/lib/alo-routines";
import { getAloOwner, localDay } from "@/lib/alo-store";

const DAYS = [
  [1, "Mo", "Montag"],
  [2, "Di", "Dienstag"],
  [3, "Mi", "Mittwoch"],
  [4, "Do", "Donnerstag"],
  [5, "Fr", "Freitag"],
  [6, "Sa", "Samstag"],
  [0, "So", "Sonntag"],
] as const;
const daysText = (days: number[]) =>
  days.length === 7
    ? "Jeden Tag"
    : DAYS.filter(([day]) => days.includes(day))
        .map(([, short]) => short)
        .join(", ");
const when = (iso: string) =>
  new Date(iso).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });

function load(owner: string): { routines: Routine[]; broken: boolean } {
  try {
    return { routines: readRoutines(owner), broken: false };
  } catch {
    return { routines: [], broken: true };
  }
}

function Steps({ steps }: { steps: RoutineStep[] }) {
  return (
    <ol className="list-decimal space-y-1 pl-5 text-sm">
      {steps.map((step, index) => (
        <li key={index} className="break-words">
          <strong>{ROUTINE_APPS[step.app].app}</strong>: {ROUTINE_APPS[step.app].does} „
          {step.text.trim()}“
        </li>
      ))}
    </ol>
  );
}

/** Recurring entries the person defines; every one can be paused, checked and taken back. */
export function AloRoutines({ userId }: { userId: string }) {
  const [{ routines, broken }, setState] = useState(() => load(userId));
  const [name, setName] = useState("");
  const [days, setDays] = useState<number[]>(DAYS.map(([day]) => day));
  const [steps, setSteps] = useState<RoutineStep[]>([{ app: "task", text: "" }]);
  const [review, setReview] = useState(false);
  const [status, setStatus] = useState("");

  const act = (work: () => string) => {
    if (getAloOwner() !== userId) return;
    try {
      setStatus(work());
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Nicht gespeichert.");
    }
    setState(load(userId));
  };
  const setStep = (index: number, change: Partial<RoutineStep>) =>
    setSteps(steps.map((step, at) => (at === index ? { ...step, ...change } : step)));
  const ready = !!name.trim() && days.length > 0 && steps.every((step) => step.text.trim());
  const activate = () =>
    act(() => {
      const routine: Routine = {
        id: crypto.randomUUID(),
        name: name.trim(),
        days,
        steps: steps.map((step) => ({ ...step, text: step.text.trim() })),
        enabled: true,
        runs: [],
      };
      saveRoutines(userId, [...readRoutines(userId), routine]);
      const ran = runDueRoutines(userId);
      setName("");
      setSteps([{ app: "task", text: "" }]);
      setReview(false);
      return ran.includes(routine.name)
        ? "Automation aktiv und für heute ausgeführt."
        : "Automation aktiv.";
    });

  if (broken)
    return (
      <p role="alert" className="text-sm">
        Gespeicherte Automationen konnten nicht gelesen werden. Es wird nichts ausgeführt oder
        überschrieben.
      </p>
    );
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Legt an festen Tagen Aufgaben oder Notizen für dich an – einmal am Tag, sobald Alo auf
        diesem Gerät geöffnet ist. Es wird nichts gesendet oder gelöscht.
      </p>
      {routines.map((routine) => {
        const last = routine.runs[0];
        return (
          <article key={routine.id} className="alo-card space-y-2" aria-label={routine.name}>
            <h4 className="break-words font-semibold">{routine.name}</h4>
            <p className="text-xs text-muted-foreground">
              {daysText(routine.days)} · {routine.enabled ? "Aktiv" : "Pausiert"}
            </p>
            <Steps steps={routine.steps} />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="alo-btn"
                onClick={() =>
                  act(() => {
                    saveRoutines(
                      userId,
                      readRoutines(userId).map((one) =>
                        one.id === routine.id ? { ...one, enabled: !routine.enabled } : one,
                      ),
                    );
                    if (!routine.enabled) runDueRoutines(userId);
                    return routine.enabled ? "Automation pausiert." : "Automation aktiv.";
                  })
                }
              >
                {routine.enabled ? "Pausieren" : "Fortsetzen"}
              </button>
              {last && last.created.length > 0 && !last.undone && (
                <button
                  type="button"
                  className="alo-btn"
                  onClick={() =>
                    act(() => {
                      const kept = undoLastRun(userId, routine.id);
                      return kept
                        ? `Zurückgenommen. ${kept} inzwischen geänderte Einträge bleiben erhalten.`
                        : "Letzte Ausführung zurückgenommen.";
                    })
                  }
                >
                  Letzte Ausführung zurücknehmen
                </button>
              )}
              <button
                type="button"
                className="alo-btn"
                onClick={() =>
                  act(() => {
                    saveRoutines(
                      userId,
                      readRoutines(userId).filter((one) => one.id !== routine.id),
                    );
                    return "Automation gelöscht. Bereits angelegte Einträge bleiben.";
                  })
                }
              >
                Löschen
              </button>
            </div>
            <details>
              <summary>Verlauf ({routine.runs.length})</summary>
              {routine.runs.length === 0 ? (
                <p className="text-xs text-muted-foreground">Noch nicht ausgeführt.</p>
              ) : (
                <ul className="space-y-1 text-xs text-muted-foreground">
                  {routine.runs.map((run) => (
                    <li key={run.at}>
                      {when(run.at)} ·{" "}
                      {run.undone
                        ? "zurückgenommen"
                        : run.ok
                          ? `${run.created.length} angelegt`
                          : "nicht gespeichert, wird erneut versucht"}
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </article>
        );
      })}
      {routines.length < MAX_ROUTINES && !review && (
        <section className="alo-card space-y-3" aria-label="Neue Automation">
          <h4 className="font-semibold">Neue Automation</h4>
          <input
            aria-label="Name der Automation"
            placeholder="Name, z. B. Wochenstart"
            value={name}
            maxLength={60}
            onChange={(event) => setName(event.target.value)}
          />
          <div role="group" aria-label="Wochentage" className="flex flex-wrap gap-1">
            {DAYS.map(([day, short, long]) => (
              <button
                key={day}
                type="button"
                aria-label={long}
                aria-pressed={days.includes(day)}
                className={`min-h-11 min-w-11 rounded-full px-2 text-sm ${days.includes(day) ? "bg-foreground text-background" : "bg-muted text-muted-foreground"}`}
                onClick={() =>
                  setDays(days.includes(day) ? days.filter((one) => one !== day) : [...days, day])
                }
              >
                {short}
              </button>
            ))}
          </div>
          {steps.map((step, index) => (
            <div key={index} className="space-y-2">
              <select
                aria-label={`Schritt ${index + 1}: Aktion`}
                value={step.app}
                onChange={(event) => setStep(index, { app: event.target.value as RoutineApp })}
              >
                {Object.entries(ROUTINE_APPS).map(([app, { does }]) => (
                  <option key={app} value={app}>
                    {does}
                  </option>
                ))}
              </select>
              <LineField
                aria-label={`Schritt ${index + 1}: Text`}
                placeholder="Was soll angelegt werden?"
                value={step.text}
                maxLength={200}
                onChange={(event) => setStep(index, { text: event.target.value })}
              />
              {steps.length > 1 && (
                <button
                  type="button"
                  className="alo-btn"
                  onClick={() => setSteps(steps.filter((_, at) => at !== index))}
                >
                  Schritt {index + 1} entfernen
                </button>
              )}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            {steps.length < MAX_ROUTINE_STEPS && (
              <button
                type="button"
                className="alo-btn"
                onClick={() => setSteps([...steps, { app: "task", text: "" }])}
              >
                Weiterer Schritt
              </button>
            )}
            <button
              type="button"
              className="alo-btn-primary"
              disabled={!ready}
              onClick={() => setReview(true)}
            >
              Schritte prüfen
            </button>
          </div>
        </section>
      )}
      {review && (
        <section className="alo-card space-y-3" aria-label="Automation prüfen">
          <h4 className="break-words font-semibold">„{name.trim()}“ prüfen</h4>
          <p className="text-sm">
            {daysText(days)}
            {days.includes(new Date().getDay())
              ? `, zum ersten Mal sofort (${localDay().split("-").reverse().join(".")})`
              : ""}
            :
          </p>
          <Steps steps={steps} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="alo-btn-primary" onClick={activate}>
              Automation aktivieren
            </button>
            <button type="button" className="alo-btn" onClick={() => setReview(false)}>
              Zurück
            </button>
          </div>
        </section>
      )}
      <p role="status" className="text-xs text-muted-foreground">
        {status}
      </p>
    </div>
  );
}
