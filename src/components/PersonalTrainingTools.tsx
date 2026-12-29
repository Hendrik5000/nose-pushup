import { PersonalWeeklyChallenges } from "./PersonalWeeklyChallenges";
import { useEffect, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  parseActiveRoutine,
  activeRoutineKey,
  storeActiveRoutine,
  printableRoutine,
  routineDraftKey,
  routineDraft,
  addPersonalExercise,
  removePersonalExercise,
  readPersonalTraining,
  savePersonalRoutine,
  removePersonalRoutine,
  STANDARD_TRAINING_MOVES,
  TRAINING_MUSCLES,
  routineStep,
  compareCompletedTrainingWeeks,
  personalTrainingSuggestion,
  type PersonalTraining,
  type PersonalRoutine,
  type RoutineMove,
  type TrainingMuscle,
  type ExerciseUnit,
  type TrainingHistoryRow,
} from "@/lib/alo-personal-training";
import { historyExercise } from "@/lib/workout-history";
const field = "mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-2 text-sm";
const primary = "min-h-11 rounded-xl bg-primary px-4 text-sm text-primary-foreground";
const neutral = "min-h-11 rounded-xl border border-border px-3 text-xs";
const unitLabel = (unit: ExerciseUnit | "sessions") =>
  unit === "reps" ? "Wdh." : unit === "seconds" ? "Sek." : "Einheiten";

export function PersonalTrainingTools(props: {
  userId: string;
  rows: readonly TrainingHistoryRow[];
  focusExerciseId: string;
  focusGoal: number;
}) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (getAloOwner() !== props.userId) return null;
  return <AccountTrainingTools key={props.userId + ":" + epoch} {...props} epoch={epoch} />;
}
function AccountTrainingTools({
  userId,
  epoch,
  rows,
  focusExerciseId,
  focusGoal,
}: {
  userId: string;
  epoch: number;
  rows: readonly TrainingHistoryRow[];
  focusExerciseId: string;
  focusGoal: number;
}) {
  const [data, setData] = useState<PersonalTraining>({ exercises: [], routines: [] });
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("");
  const [exerciseName, setExerciseName] = useState("");
  const [exerciseUnit, setExerciseUnit] = useState<ExerciseUnit>("reps");
  const [muscle, setMuscle] = useState<TrainingMuscle>("Sonstiges");
  const [planName, setPlanName] = useState("");
  const [rounds, setRounds] = useState(2);
  const [rest, setRest] = useState(60);
  const [selected, setSelected] = useState("pushup");
  const [target, setTarget] = useState(5);
  const [moves, setMoves] = useState<RoutineMove[]>([]);
  const [editing, setEditing] = useState<PersonalRoutine | undefined>();
  const [remove, setRemove] = useState<string | null>(null);
  const [run, setRun] = useState<{
    routine: PersonalRoutine;
    completed: number;
    pauseEnd: number | null;
  } | null>(null);
  const [restoreVersion, restoreDraft] = useState(0);
  useEffect(() => {
    if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
    try {
      const prior = parseActiveRoutine(window.localStorage.getItem(activeRoutineKey(userId)));
      if (prior) {
        setRun(prior);
        setClock(Date.now());
      }
    } catch {
      setStatus("Trainingsstand konnte nicht geladen werden. Lokale Daten bleiben erhalten.");
    }
  }, [userId, epoch]);
  function changeRun(next: typeof run) {
    try {
      storeActiveRoutine(userId, epoch, run, next);
      setRun(next);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Trainingsstand nicht gespeichert.");
    }
  }
  const [hydrated, setHydrated] = useState(false);
  const [draftError, setDraftError] = useState(false);
  useEffect(() => {
    if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
    try {
      const raw = window.localStorage.getItem(routineDraftKey(userId));
      if (raw) {
        const draft = routineDraft(JSON.parse(raw));
        if (!draft) throw Error();
        setPlanName(draft.planName);
        setRounds(draft.rounds);
        setTarget(draft.target);
        setRest(draft.rest);
        setSelected(draft.selected);
        setMoves(draft.moves);
        setStatus("Lokaler Planentwurf wiederhergestellt.");
      }
    } catch {
      setDraftError(true);
    }
    setHydrated(true);
  }, [epoch, userId, restoreVersion]);
  useEffect(() => {
    if (
      !hydrated ||
      editing ||
      draftError ||
      getAloOwner() !== userId ||
      getAloOwnerEpoch() !== epoch
    )
      return;
    const draft = routineDraft({ planName, rounds, rest, target, selected, moves });
    if (!draft) return;
    try {
      const key = routineDraftKey(userId);
      if (
        !planName &&
        !moves.length &&
        rounds === 2 &&
        rest === 60 &&
        target === 5 &&
        selected === "pushup"
      )
        window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, JSON.stringify(draft));
    } catch {
      setDraftError(true);
    }
  }, [
    hydrated,
    editing,
    draftError,
    epoch,
    userId,
    planName,
    rounds,
    rest,
    target,
    selected,
    moves,
  ]);
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    const refresh = () => {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
      try {
        setData(readPersonalTraining(userId, epoch));
        setReady(true);
      } catch {
        setReady(false);
        setStatus("Eigene Trainingsdaten nicht lesbar.");
      }
    };
    refresh();
    window.addEventListener("alo-personal-training-changed", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("alo-personal-training-changed", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [userId, epoch]);
  useEffect(() => {
    if (!run?.pauseEnd) return;
    const tick = () => setClock(Date.now());
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [run?.pauseEnd]);
  const available = [...STANDARD_TRAINING_MOVES, ...data.exercises];
  const focus = historyExercise(focusExerciseId);
  const comparison = compareCompletedTrainingWeeks(rows, focusExerciseId, focus.unit);
  const suggestion = personalTrainingSuggestion(rows, focusExerciseId, focus.unit, focusGoal);
  const activeStep = run ? routineStep(run.routine, run.completed) : null;
  const pauseRemaining = run?.pauseEnd ? Math.max(0, Math.ceil((run.pauseEnd - clock) / 1000)) : 0;
  const reset = () => {
    // Leaving the editor for an existing routine must preserve the separate new draft.
    if (editing) {
      setHydrated(false);
      restoreDraft((previous) => previous + 1);
    }
    setEditing(undefined);
    setMoves([]);
    setPlanName("");
    setTarget(5);
    setSelected("pushup");
    setRounds(2);
    setRest(60);
  };
  const action = (fn: () => unknown, message: string) => {
    try {
      fn();
      setStatus(message);
      return true;
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Nicht gespeichert.");
      return false;
    }
  };
  return (
    <div className="space-y-3">
      <PersonalWeeklyChallenges userId={userId} epoch={epoch} />
      <details className="alo-fold">
        <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">
          Wöchentliche Belastung · {focus.name}
        </summary>
        <p className="text-xs text-muted-foreground">
          Vergleich der zwei zuletzt vollständig abgelaufenen Kalenderwochen aus bereits geladenen
          Einträgen. Keine medizinische Belastungs- oder Erholungsschätzung.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {(
            [
              ["Letzte Woche", comparison.current],
              ["Woche davor", comparison.previous],
            ] as const
          ).map(([label, week]) => (
            <div key={label} className="min-w-0">
              <p className="text-xs font-medium">{label}</p>
              <p className="text-xs text-muted-foreground">
                {week.start}–{week.end}
              </p>
              <p className="mt-1 text-lg font-semibold">
                {week.total === null
                  ? "—"
                  : week.total.toLocaleString("de-DE") + " " + unitLabel(comparison.unit)}
              </p>
              <p className="text-xs text-muted-foreground">
                {week.sessions ? week.sessions + " erfasste Einheiten" : "Keine Einträge"}
              </p>
            </div>
          ))}
        </div>
        {comparison.current.total !== null && comparison.previous.total !== null && (
          <p className="mt-2 text-xs">
            Differenz: {comparison.current.total - comparison.previous.total > 0 ? "+" : ""}
            {comparison.current.total - comparison.previous.total} {unitLabel(comparison.unit)}
          </p>
        )}
      </details>
      <details className="alo-fold">
        <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">
          Persönlicher Trainingsvorschlag
        </summary>
        {!suggestion ? (
          <p className="text-xs text-muted-foreground">
            Mindestens zwei gültige positive Einträge derselben Fokusübung und ein Ziel sind nötig.
            Keine persönliche Schätzung ohne Daten.
          </p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              Fokus {focus.name} · Ziel {suggestion.goal} {unitLabel(suggestion.unit)} · letzte{" "}
              {suggestion.recentCounts.length} Werte: {suggestion.recentCounts.join(", ")}.
            </p>
            <p className="mt-2 text-sm">
              {suggestion.goalReachedInRecent
                ? "Dein Ziel wurde in einem jüngeren Eintrag erreicht. Eine Pause oder lockere Bewegung ist eine Option."
                : `Optionaler kurzer Technikblock: ${suggestion.suggestion} ${unitLabel(suggestion.unit)}, unter oder auf dem niedrigsten jüngeren Wert. Kein Leistungstest.`}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Passe den Vorschlag an dein Befinden an; bei Schmerzen oder Unwohlsein nicht
              trainieren. Nichts wird automatisch protokolliert oder gewertet.
            </p>
            {suggestion.suggestion !== null &&
              ready &&
              available.some((e) => e.id === focusExerciseId) && (
                <button
                  type="button"
                  className={neutral}
                  onClick={() => {
                    const exercise = available.find((e) => e.id === focusExerciseId)!;
                    setMoves([
                      {
                        exerciseId: exercise.id,
                        name: exercise.name,
                        unit: exercise.unit,
                        target: suggestion.suggestion!,
                      },
                    ]);
                    setPlanName("Optionaler Technikblock");
                    setRounds(1);
                    setEditing(undefined);
                    setStatus(
                      "Vorschlag im lokalen Planentwurf. Du entscheidest über das Speichern.",
                    );
                  }}
                >
                  Als Planentwurf übernehmen
                </button>
              )}
          </>
        )}
      </details>
      <details className="alo-fold">
        <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">
          Eigene Übungen
        </summary>
        <p className="text-xs text-muted-foreground">
          Nur lokal für dein Konto, keine automatische Messung, keine offiziellen Ranglistenpunkte.
        </p>
        {ready && (
          <>
            <form
              className="mt-2 space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (
                  action(
                    () =>
                      addPersonalExercise(userId, epoch, {
                        name: exerciseName,
                        unit: exerciseUnit,
                        muscle,
                      }),
                    "Übung gespeichert.",
                  )
                )
                  setExerciseName("");
              }}
            >
              <label className="block text-xs">
                Name
                <input
                  required
                  maxLength={80}
                  className={field}
                  value={exerciseName}
                  onChange={(e) => setExerciseName(e.target.value)}
                />
              </label>
              <label className="block text-xs">
                Einheit
                <select
                  className={field}
                  value={exerciseUnit}
                  onChange={(e) => setExerciseUnit(e.target.value as ExerciseUnit)}
                >
                  <option value="reps">Wiederholungen</option>
                  <option value="seconds">Sekunden</option>
                </select>
              </label>
              <label className="block text-xs">
                Muskelgruppe
                <select
                  className={field}
                  value={muscle}
                  onChange={(e) => setMuscle(e.target.value as TrainingMuscle)}
                >
                  {TRAINING_MUSCLES.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <button type="submit" className={primary}>
                Übung speichern
              </button>
            </form>
            <ul className="mt-3 divide-y divide-border">
              {data.exercises.map((ex) => (
                <li className="py-2" key={ex.id}>
                  <p className="break-words text-sm">
                    {ex.name} · {unitLabel(ex.unit)} · {ex.muscle}
                  </p>
                  {remove === ex.id ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="min-h-11 text-xs text-destructive"
                        onClick={() => {
                          action(
                            () => removePersonalExercise(userId, epoch, ex.id),
                            "Übung entfernt. Vorhandene Plan-Snapshots bleiben.",
                          );
                          setRemove(null);
                        }}
                      >
                        Entfernen bestätigen
                      </button>
                      <button
                        type="button"
                        className="min-h-11 text-xs"
                        onClick={() => setRemove(null)}
                      >
                        Abbrechen
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="min-h-11 text-xs text-muted-foreground"
                      onClick={() => setRemove(ex.id)}
                    >
                      Entfernen
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </details>
      <details className="alo-fold" open={moves.length > 0 || undefined}>
        <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">
          Eigene Trainingspläne &amp; Supersätze
        </summary>
        {draftError ? (
          <p role="status">Lokaler Entwurf nicht verfügbar.</p>
        ) : (
          !editing && (
            <p className="text-xs">
              Neue Planentwürfe bleiben auf diesem Gerät gespeichert.{" "}
              <button
                type="button"
                className={neutral}
                onClick={() => {
                  if (window.confirm("Neuen Planentwurf verwerfen?")) reset();
                }}
              >
                Entwurf verwerfen
              </button>
            </p>
          )
        )}
        <p className="text-xs text-muted-foreground">
          Mehrere Übungen nacheinander bilden eine Serie. Du bestimmst Wiederholungen, Zeit, Runden
          und Ruhepause; kein automatischer Workout- oder XP-Eintrag.
        </p>
        {ready && (
          <>
            <div className="mt-2 space-y-2">
              <label className="block text-xs">
                Planname
                <input
                  maxLength={80}
                  className={field}
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                />
              </label>
              <label className="block text-xs">
                Übung
                <select
                  className={field}
                  value={selected}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  {available.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({unitLabel(ex.unit)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs">
                Wiederholungen / Sekunden
                <input
                  type="number"
                  min={1}
                  max={300}
                  step={1}
                  value={target}
                  className={field}
                  onChange={(e) => setTarget(e.target.valueAsNumber)}
                />
              </label>
              <button
                type="button"
                className={neutral}
                disabled={moves.length >= 6}
                onClick={() => {
                  const exercise = available.find((ex) => ex.id === selected);
                  if (
                    !exercise ||
                    !Number.isInteger(target) ||
                    target < 1 ||
                    target > (exercise.unit === "seconds" ? 300 : 100)
                  ) {
                    setStatus("Ungültige Eingabe.");
                    return;
                  }
                  setMoves((prev) => [
                    ...prev,
                    { exerciseId: exercise.id, name: exercise.name, unit: exercise.unit, target },
                  ]);
                }}
              >
                Übung hinzufügen
              </button>
              <ol className="divide-y divide-border">
                {moves.map((move, i) => (
                  <li className="flex items-center justify-between gap-2 py-2 text-sm" key={i}>
                    <span className="break-words">
                      {i + 1}. {move.name} · {move.target} {unitLabel(move.unit)}
                    </span>
                    <button
                      type="button"
                      className="min-h-11 text-xs"
                      onClick={() => setMoves((prev) => prev.filter((_, index) => index !== i))}
                    >
                      Entfernen
                    </button>
                  </li>
                ))}
              </ol>
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-xs">
                  Runden
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={rounds}
                    className={field}
                    onChange={(e) => setRounds(e.target.valueAsNumber)}
                  />
                </label>
                <label className="block text-xs">
                  Pause danach (Sek.)
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={rest}
                    className={field}
                    onChange={(e) => setRest(e.target.valueAsNumber)}
                  />
                </label>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={primary}
                  disabled={!planName.trim() || !moves.length}
                  onClick={() => {
                    try {
                      savePersonalRoutine(
                        userId,
                        epoch,
                        { name: planName, moves, rounds, restSeconds: rest },
                        editing,
                      );
                      reset();
                      setStatus("Plan gespeichert.");
                    } catch (e) {
                      setStatus(e instanceof Error ? e.message : "Nicht gespeichert.");
                    }
                  }}
                >
                  {editing ? "Änderungen speichern" : "Plan speichern"}
                </button>
                {editing && (
                  <button type="button" className={neutral} onClick={reset}>
                    Abbrechen
                  </button>
                )}
              </div>
            </div>
            <ul className="mt-3 divide-y divide-border">
              {data.routines.map((plan) => (
                <li className="py-2" key={plan.id}>
                  <p className="break-words text-sm font-medium">
                    {plan.name} · {plan.moves.length > 1 ? "Supersatz" : "Einzelübung"} ·{" "}
                    {plan.rounds} Runden
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {plan.moves.map((m) => m.name).join(" → ")} · {plan.restSeconds}s Pause
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={neutral}
                      disabled={!!run}
                      onClick={() => {
                        changeRun({ routine: plan, completed: 0, pauseEnd: null });
                        setClock(Date.now());
                      }}
                    >
                      Plan öffnen
                    </button>
                    <button
                      className={neutral}
                      type="button"
                      onClick={() => {
                        if (
                          getAloOwner() !== userId ||
                          getAloOwnerEpoch() !== epoch ||
                          !confirm(
                            "Plan als persönliche Offline-Datei speichern? Jeder mit der Datei kann die Übungen sehen.",
                          )
                        )
                          return;
                        const a = document.createElement("a");
                        const url = URL.createObjectURL(
                          new Blob([printableRoutine(plan)], { type: "text/html;charset=utf-8" }),
                        );
                        a.href = url;
                        a.download = "Alo-Training.html";
                        a.click();
                        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
                      }}
                    >
                      Offline-Kopie
                    </button>
                    <button
                      type="button"
                      className={neutral}
                      onClick={() => {
                        setEditing(plan);
                        setPlanName(plan.name);
                        setMoves(plan.moves.slice());
                        setRounds(plan.rounds);
                        setRest(plan.restSeconds);
                      }}
                    >
                      Bearbeiten
                    </button>
                    {remove === plan.id ? (
                      <>
                        <button
                          type="button"
                          className="min-h-11 text-xs text-destructive"
                          onClick={() => {
                            action(
                              () => removePersonalRoutine(userId, epoch, plan.id),
                              "Plan entfernt.",
                            );
                            setRemove(null);
                          }}
                        >
                          Entfernen bestätigen
                        </button>
                        <button
                          type="button"
                          className="min-h-11 text-xs"
                          onClick={() => setRemove(null)}
                        >
                          Abbrechen
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="min-h-11 text-xs text-muted-foreground"
                        onClick={() => setRemove(plan.id)}
                      >
                        Entfernen
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </details>
      {run && (
        <section
          className="space-y-2 rounded-xl border border-border p-3"
          aria-label="Lokaler Trainingsplan"
        >
          <h3 className="text-sm font-semibold">{run.routine.name}</h3>
          {activeStep ? (
            <>
              <p className="text-xs">
                Runde {activeStep.round}/{run.routine.rounds} · {run.completed}/{activeStep.total}{" "}
                Schritte selbst bestätigt
              </p>
              {pauseRemaining > 0 ? (
                <p className="text-lg tabular-nums" role="status">
                  Pause · {pauseRemaining} s
                </p>
              ) : (
                <>
                  <p className="text-base font-semibold">
                    {activeStep.move.name}: {activeStep.move.target}{" "}
                    {unitLabel(activeStep.move.unit)}
                  </p>
                  <button
                    type="button"
                    className={primary}
                    onClick={() => {
                      const end =
                        activeStep.restAfter && run.routine.restSeconds > 0
                          ? Date.now() + run.routine.restSeconds * 1000
                          : null;
                      changeRun({ ...run, completed: run.completed + 1, pauseEnd: end });
                      setClock(Date.now());
                    }}
                  >
                    Schritt selbst bestätigen
                  </button>
                </>
              )}
            </>
          ) : (
            <p className="text-sm">
              Plan beendet. Keine automatische Aufzeichnung oder Punktevergabe.
            </p>
          )}
          <button
            type="button"
            className={neutral}
            onClick={() => {
              if (
                !activeStep ||
                window.confirm("Aktiven Plan schließen und diesen Zwischenstand verwerfen?")
              )
                changeRun(null);
            }}
          >
            Plan schließen
          </button>
        </section>
      )}
      {status && (
        <p role="status" className="text-xs">
          {status}
        </p>
      )}
    </div>
  );
}
