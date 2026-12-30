import { useEffect, useMemo, useState } from "react";
import { LineField } from "@/components/alo/AloLineField";
import { getMood, getWaterMl, getWorkoutNotes } from "@/lib/extra-features";
import { MIRA_HEALTH_EVENT } from "@/lib/mira-doing";
import { readLocal, writeLocal, removeLocal, hasLegacyPrivateHealthData } from "@/lib/local-store";
import {
  buildWeeklyReview,
  clearSleepQuality,
  dateKeyOffset,
  formatSleepEntryLine,
  formatWeeklyReviewLines,
  QUALITY_LABELS,
  setSleepLogEntry,
  type LogStore,
} from "@/lib/sleep-log";
import {
  addHabit,
  EVERY_HABIT_DAY,
  HABIT_WEEKDAYS,
  habitIsPlannedOn,
  habitWeekdaysOn,
  setHabitWeekdays,
  formatHabitLine,
  habitHeatmap,
  normalizeHabitStore,
  removeHabit,
  toggleHabitDay,
  type HabitStore,
  type HabitWeekday,
} from "@/lib/habits";
import {
  addRepTest,
  clearWeightGoal,
  formatRepTestLine,
  formatWeightGoalLine,
  removeRepTest,
  setWeightGoal,
  type RepTest,
  type WeightGoal,
} from "@/lib/personal-tests";
import { SleepWeekChart } from "./SleepWeekChart";
import { SleepRecoveryOverview } from "./SleepRecoveryOverview";
import { buildMarkdownExport } from "@/lib/alo-markdown-export";

const SLEEP_KEY = "sleep-log";
const HABITS_KEY = "habits";
const WEIGHT_GOAL_KEY = "weight-goal";
const REP_TESTS_KEY = "rep-tests";

function todayKey(): string {
  return dateKeyOffset(0);
}

function download(filename: string, content: string, mime = "text/markdown") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Alo 1.212/1.213/1.214/1.216/1.217/1.230/1.231:
 * Lokales Personal-Panel — Schlaf-Log, Wochenrückblick, Gewohnheiten,
 * Gewichtsziel, Push-Up-Tests. Alles gerätelokal, nichts wird geschätzt.
 */
export function PersonalExtrasPanel() {
  const [today, setToday] = useState(() => todayKey());
  const [sleepLog, setSleepLog] = useState<LogStore>(() => readLocal<LogStore>(SLEEP_KEY, {}));
  const [habits, setHabits] = useState<HabitStore>(() =>
    normalizeHabitStore(readLocal(HABITS_KEY, {})),
  );
  const [weightGoal, setWeightGoalState] = useState<WeightGoal | null>(() =>
    readLocal<WeightGoal | null>(WEIGHT_GOAL_KEY, null),
  );
  const [repTests, setRepTests] = useState<RepTest[]>(() =>
    readLocal<RepTest[]>(REP_TESTS_KEY, []),
  );
  const [habitName, setHabitName] = useState("");
  const [habitDays, setHabitDays] = useState<HabitWeekday[]>([...EVERY_HABIT_DAY]);
  const [weightInput, setWeightInput] = useState("");
  const [startInput, setStartInput] = useState("");
  const [testReps, setTestReps] = useState("");
  const [testNote, setTestNote] = useState("");
  const [status, setStatus] = useState("");

  // Refresh only the local day boundary, including return from a suspended tab.
  useEffect(() => {
    const refresh = () => setToday(todayKey());
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  // What Mira notes meanwhile must not be overwritten by an older copy.
  useEffect(() => {
    const refresh = () => setSleepLog(readLocal<LogStore>(SLEEP_KEY, {}));
    window.addEventListener(MIRA_HEALTH_EVENT, refresh);
    return () => window.removeEventListener(MIRA_HEALTH_EVENT, refresh);
  }, []);

  const persistSleep = (next: LogStore) => {
    if (!writeLocal(SLEEP_KEY, next)) {
      setStatus("Schlaf konnte nicht gespeichert werden.");
      return;
    }
    setSleepLog(next);
    setStatus("");
  };
  const persistHabits = (next: HabitStore) => {
    if (!writeLocal(HABITS_KEY, next)) {
      setStatus("Gewohnheiten konnten nicht gespeichert werden.");
      return false;
    }
    setHabits(next);
    setStatus("");
    return true;
  };

  const todayEntry = sleepLog[today] ?? null;
  const sleepLine = formatSleepEntryLine(todayEntry);

  // Echte Wasser-/Stimmungsquellen aus extra-features (lokal)
  const waterByDay = useMemo(() => {
    const map: Record<string, number> = {};
    for (let i = 0; i < 7; i += 1) map[dateKeyOffset(i)] = getWaterMl(dateKeyOffset(i));
    return map;
  }, [today]);
  const moodByDay = useMemo(() => {
    const map: Record<string, number | null> = {};
    for (let i = 0; i < 7; i += 1) map[dateKeyOffset(i)] = getMood(dateKeyOffset(i));
    return map;
  }, [today]);

  const weekly = useMemo(
    () => buildWeeklyReview(sleepLog, waterByDay, moodByDay),
    [sleepLog, waterByDay, moodByDay],
  );
  const weeklyLines = formatWeeklyReviewLines(weekly);

  const latestWeight = weightInput ? Number(weightInput.replace(",", ".")) : null;
  const weightLine =
    weightGoal && latestWeight !== null && Number.isFinite(latestWeight)
      ? formatWeightGoalLine(weightGoal, latestWeight)
      : null;

  const repTestLine = formatRepTestLine(repTests);

  const onSetSleep = (hours: number | null) => {
    persistSleep(setSleepLogEntry(sleepLog, today, hours, todayEntry?.quality ?? null));
  };
  const onSetQuality = (quality: 1 | 2 | 3 | 4 | 5) => {
    if (quality === todayEntry?.quality) {
      persistSleep(clearSleepQuality(sleepLog, today));
      return;
    }
    persistSleep(setSleepLogEntry(sleepLog, today, todayEntry?.hours ?? null, quality));
  };

  const onAddHabit = () => {
    const result = addHabit(habits, habitName, new Date(), habitDays);
    if (typeof result === "string") {
      setStatus(result);
      return;
    }
    if (persistHabits(result)) {
      setHabitName("");
      setHabitDays([...EVERY_HABIT_DAY]);
    }
  };

  const onSetWeightGoal = () => {
    const latest = weightInput ? Number(weightInput.replace(",", ".")) : null;
    if (latest === null || !Number.isFinite(latest)) {
      setStatus("Bitte zuerst dein aktuelles Gewicht eintragen.");
      return;
    }
    const target = Number(startInput.replace(",", "."));
    if (!Number.isFinite(target)) {
      setStatus("Bitte ein Zielgewicht angeben.");
      return;
    }
    const direction = target < latest ? "down" : "up";
    const result = setWeightGoal(weightGoal, target, direction, latest);
    if (typeof result === "string") {
      setStatus(result);
      return;
    }
    if (!writeLocal(WEIGHT_GOAL_KEY, result)) {
      setStatus("Gewichtsziel konnte nicht gespeichert werden.");
      return;
    }
    setWeightGoalState(result);
    setStatus("");
  };

  const onAddRepTest = () => {
    const reps = Number(testReps);
    const result = addRepTest(repTests, today, reps, testNote, `t${Date.now().toString(36)}`);
    if (typeof result === "string") {
      setStatus(result);
      return;
    }
    if (!writeLocal(REP_TESTS_KEY, result)) {
      setStatus("Test konnte nicht gespeichert werden.");
      return;
    }
    setRepTests(result);
    setTestReps("");
    setTestNote("");
    setStatus("");
  };

  const onExportMarkdown = () => {
    const md = buildMarkdownExport({
      notes: getWorkoutNotes().map((n) => ({
        date: (n.updatedAt ?? n.ts).slice(0, 10),
        text: n.text,
        exerciseId: n.exerciseId,
      })),
      habits,
      sleepLog,
      repTests,
      now: new Date(),
    });
    download(`alo-daten-${today}.md`, md);
  };

  return (
    <section
      aria-label="Persönliches Log"
      className="mt-4 rounded-3xl border border-border bg-card/60 p-4"
    >
      <h3 className="text-sm font-semibold text-foreground">
        Persönliches Log (lokal auf diesem Gerät)
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">
        Diese Angaben bleiben für dein Konto auf diesem Gerät und werden nicht synchronisiert. Es
        wird nichts geschätzt.
      </p>

      {hasLegacyPrivateHealthData() && (
        <p className="mt-2 text-xs text-muted-foreground">
          Ältere geräteweite Gesundheitsdaten bleiben erhalten. Sie werden keinem Konto automatisch
          zugeordnet und erscheinen nicht im Konto-Backup.
        </p>
      )}

      {/* Alo 1.212 — Schlaf-Log */}
      <div className="mt-4">
        <p className="text-xs font-semibold text-muted-foreground">Schlaf heute</p>
        <p className="mt-1 text-sm text-foreground">
          {sleepLine ?? "Noch kein Eintrag für heute."}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {[-1, 0, 1].map((delta) => {
            const base = todayEntry?.hours ?? 8;
            const value = Math.max(0, Math.min(24, base + delta));
            return (
              <button
                key={delta}
                type="button"
                aria-label={`Schlaf ${value} Stunden eintragen`}
                onClick={() => onSetSleep(value)}
                className="rounded-xl border border-border px-3 py-1.5 text-sm text-foreground hover:bg-secondary active:scale-[0.97]"
              >
                {value} h
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Schlafqualität">
          {([1, 2, 3, 4, 5] as const).map((q) => (
            <button
              key={q}
              type="button"
              aria-label={`Schlafqualität ${q}: ${QUALITY_LABELS[q]}`}
              aria-pressed={todayEntry?.quality === q}
              onClick={() => onSetQuality(q)}
              className={`rounded-xl border px-3 py-1.5 text-sm ${
                todayEntry?.quality === q
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border text-muted-foreground hover:bg-secondary"
              } active:scale-[0.97]`}
            >
              {QUALITY_LABELS[q]}
            </button>
          ))}
        </div>
      </div>

      {/* Alo 1.213 — Wochenrückblick */}
      <div className="mt-4">
        <p className="text-xs font-semibold text-muted-foreground">
          Wochenrückblick (letzte 7 Tage)
        </p>
        <ul className="mt-1 space-y-1 text-sm text-foreground">
          {weeklyLines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <SleepWeekChart sleepLog={sleepLog} />
        <SleepRecoveryOverview sleepLog={sleepLog} />
      </div>

      {/* Alo 1.214 + 1.230 — Gewohnheiten */}
      <div className="mt-4">
        <p className="text-xs font-semibold text-muted-foreground">
          Gewohnheiten &amp; Supplements
        </p>
        {habits.habits.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">Noch keine Gewohnheit angelegt.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {habits.habits.map((habit) => {
              const dates = habits.checks[habit.id] ?? [];
              const heatmap = habitHeatmap(dates, 4);
              const plannedToday = habitIsPlannedOn(habit, today);
              const tomorrow = dateKeyOffset(-1);
              const pickedDays = habitWeekdaysOn(habit, tomorrow);
              return (
                <li key={habit.id} className="rounded-2xl border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm text-foreground">
                      {formatHabitLine(habit, habits)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`${habit.name} für heute umschalten`}
                        aria-pressed={dates.includes(today)}
                        disabled={!plannedToday && !dates.includes(today)}
                        onClick={() => persistHabits(toggleHabitDay(habits, habit.id, today))}
                        className="rounded-xl border border-border px-3 py-1 text-sm text-foreground hover:bg-secondary active:scale-[0.97]"
                      >
                        {dates.includes(today) ? "Erledigt" : plannedToday ? "Erledigt?" : "Frei"}
                      </button>
                      <button
                        type="button"
                        aria-label={`${habit.name} entfernen`}
                        onClick={() => persistHabits(removeHabit(habits, habit.id))}
                        className="rounded-xl border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-secondary active:scale-[0.97]"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1" aria-hidden="true">
                    {heatmap.map((cell) => (
                      <span
                        key={cell.dateKey}
                        title={
                          cell.dateKey +
                          (habitIsPlannedOn(habit, cell.dateKey) ? " · geplant" : " · frei")
                        }
                        className={`h-3 w-3 rounded-sm ${cell.done ? "bg-primary" : habitIsPlannedOn(habit, cell.dateKey) ? "bg-secondary" : "border border-border"}`}
                      />
                    ))}
                  </div>
                  <details className="mt-2">
                    <summary className="min-h-11 cursor-pointer py-3 text-xs font-medium text-muted-foreground">
                      {pickedDays.length === 7
                        ? "Täglich"
                        : HABIT_WEEKDAYS.filter((day) => pickedDays.includes(day.id))
                            .map((day) => day.label)
                            .join(" · ")}{" "}
                      · Plan ändern
                    </summary>
                    <div
                      className="flex flex-wrap gap-1"
                      role="group"
                      aria-label={`Wochentage für ${habit.name} ab morgen`}
                    >
                      {HABIT_WEEKDAYS.map((day) => {
                        const active = pickedDays.includes(day.id);
                        return (
                          <button
                            key={day.id}
                            type="button"
                            aria-label={day.full}
                            aria-pressed={active}
                            disabled={active && pickedDays.length === 1}
                            className={`min-h-11 min-w-10 rounded-full border px-2 text-xs font-medium ${active ? "border-foreground bg-foreground text-background" : "border-border text-foreground"} disabled:opacity-60`}
                            onClick={() => {
                              const next = active
                                ? pickedDays.filter((value) => value !== day.id)
                                : [...pickedDays, day.id];
                              const result = setHabitWeekdays(habits, habit.id, next);
                              if (typeof result === "string") setStatus(result);
                              else persistHabits(result);
                            }}
                          >
                            {day.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="pt-1 text-xs text-muted-foreground">
                      Änderungen gelten ab morgen; bisherige Haken und Pläne bleiben erhalten.
                    </p>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
        <details className="mt-2">
          <summary className="min-h-11 cursor-pointer py-3 text-xs font-medium text-muted-foreground">
            Neue Gewohnheit:{" "}
            {habitDays.length === 7
              ? "täglich"
              : HABIT_WEEKDAYS.filter((day) => habitDays.includes(day.id))
                  .map((day) => day.label)
                  .join(" · ")}
          </summary>
          <div
            className="flex flex-wrap gap-1 pb-1"
            role="group"
            aria-label="Wochentage der neuen Gewohnheit"
          >
            {HABIT_WEEKDAYS.map((day) => {
              const active = habitDays.includes(day.id);
              return (
                <button
                  key={day.id}
                  type="button"
                  aria-label={day.full}
                  aria-pressed={active}
                  disabled={active && habitDays.length === 1}
                  onClick={() =>
                    setHabitDays((days) =>
                      active ? days.filter((value) => value !== day.id) : [...days, day.id],
                    )
                  }
                  className={`min-h-11 min-w-10 rounded-full border px-2 text-xs font-medium ${active ? "border-foreground bg-foreground text-background" : "border-border text-foreground"} disabled:opacity-60`}
                >
                  {day.label}
                </button>
              );
            })}
          </div>
        </details>
        <div className="mt-2 flex gap-2">
          <input
            value={habitName}
            onChange={(e) => setHabitName(e.target.value)}
            placeholder="Neue Gewohnheit (z. B. Vitamin D)"
            aria-label="Name der neuen Gewohnheit"
            maxLength={60}
            className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
          <button
            type="button"
            onClick={onAddHabit}
            className="rounded-xl border border-border px-3 py-2 text-sm text-foreground hover:bg-secondary active:scale-[0.97]"
          >
            Hinzufügen
          </button>
        </div>
      </div>

      {/* Alo 1.216 — Gewichtsziel */}
      <div className="mt-4">
        <p className="text-xs font-semibold text-muted-foreground">Gewichtsziel</p>
        {weightGoal ? (
          <div className="mt-1">
            <p className="text-sm text-foreground">
              {latestWeight !== null && Number.isFinite(latestWeight)
                ? weightLine
                : `Ziel ${weightGoal.targetKg} kg gesetzt. Trage unten dein aktuelles Gewicht ein.`}
            </p>
            <button
              type="button"
              aria-label="Gewichtsziel löschen"
              onClick={() => {
                if (removeLocal(WEIGHT_GOAL_KEY)) {
                  setWeightGoalState(null);
                  setStatus("");
                } else setStatus("Gewichtsziel konnte nicht entfernt werden.");
              }}
              className="mt-2 rounded-xl border border-border px-3 py-1 text-xs text-muted-foreground hover:bg-secondary active:scale-[0.97]"
            >
              Ziel löschen
            </button>
          </div>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">Noch kein Ziel gesetzt.</p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            placeholder="Aktuelles Gewicht (kg)"
            aria-label="Aktuelles Gewicht in Kilogramm"
            inputMode="decimal"
            className="w-40 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
          <input
            value={startInput}
            onChange={(e) => setStartInput(e.target.value)}
            placeholder="Zielgewicht (kg)"
            aria-label="Zielgewicht in Kilogramm"
            inputMode="decimal"
            className="w-40 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
          <button
            type="button"
            onClick={onSetWeightGoal}
            className="rounded-xl border border-border px-3 py-2 text-sm text-foreground hover:bg-secondary active:scale-[0.97]"
          >
            {weightGoal ? "Ziel aktualisieren" : "Ziel setzen"}
          </button>
        </div>
      </div>

      {/* Alo 1.217 — Push-Up-Test-Protokoll */}
      <div className="mt-4">
        <p className="text-xs font-semibold text-muted-foreground">Push-Up-Test-Protokoll</p>
        <p className="alo-tabular mt-1 text-sm text-foreground">
          {repTestLine ?? "Noch kein Test eingetragen."}
        </p>
        {repTests.length > 0 && (
          <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
            {[...repTests]
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 5)
              .map((t) => (
                <li key={t.id} className="alo-tabular flex items-center justify-between gap-2">
                  <span>
                    {t.date}: {t.maxReps} Wdh.{t.note ? ` — ${t.note}` : ""}
                  </span>
                  <button
                    type="button"
                    aria-label={`Test vom ${t.date} entfernen`}
                    onClick={() => {
                      const next = removeRepTest(repTests, t.id);
                      if (writeLocal(REP_TESTS_KEY, next)) {
                        setRepTests(next);
                        setStatus("");
                      } else setStatus("Test konnte nicht entfernt werden.");
                    }}
                    className="rounded-lg border border-border px-2 py-0.5 hover:bg-secondary"
                  >
                    ×
                  </button>
                </li>
              ))}
          </ul>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            value={testReps}
            onChange={(e) => setTestReps(e.target.value)}
            placeholder="Max. Wdh. heute"
            aria-label="Maximale Wiederholungen des heutigen Tests"
            inputMode="numeric"
            className="w-36 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
          <LineField
            value={testNote}
            onChange={(e) => setTestNote(e.target.value)}
            placeholder="Notiz (optional)"
            aria-label="Notiz zum heutigen Test"
            maxLength={120}
            className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
          <button
            type="button"
            onClick={onAddRepTest}
            className="rounded-xl border border-border px-3 py-2 text-sm text-foreground hover:bg-secondary active:scale-[0.97]"
          >
            Test eintragen
          </button>
        </div>
      </div>

      {/* Alo 1.231 — Markdown-Export */}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
        <p className="text-xs text-muted-foreground">
          Alle lokalen Daten als Markdown-Datei exportieren.
        </p>
        <button
          type="button"
          aria-label="Lokale Daten als Markdown exportieren"
          onClick={onExportMarkdown}
          className="rounded-xl border border-border px-3 py-1.5 text-sm text-foreground hover:bg-secondary active:scale-[0.97]"
        >
          Export (.md)
        </button>
      </div>

      {status && (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          {status}
        </p>
      )}
    </section>
  );
}
