import { useEffect, useState } from "react";
import { LoadPlace, LoadProblem } from "@/components/alo/LoadProblem";
import { supabase } from "@/integrations/supabase/client";
import { calendarDate } from "@/lib/alo-calendar";
import { feedbackSuccess } from "@/lib/feedback";
import { formatPlain } from "@/lib/format-number";
import { readLocal } from "@/lib/local-store";
import type { LogStore } from "@/lib/sleep-log";
import { localDateKey } from "@/lib/training-dates";
import { sleepAndTraining, type SleepTrainingDay } from "@/lib/training-tools";
import { historyExercise, loadWorkoutHistory } from "@/lib/workout-history";
import { Choice, NumberField, RemoveButton, shortDate, Trend, type ToolProps } from "./ToolKit";
import { useAloList } from "./use-alo-list";

const PARTS = [
  ["Bauch", 80],
  ["Brust", 95],
  ["Hüfte", 95],
  ["Oberarm", 30],
  ["Oberschenkel", 55],
  ["Wade", 37],
  ["Schultern", 110],
] as const;
type Part = (typeof PARTS)[number][0];
const cm = (value: number) => `${formatPlain(value, 1)} cm`;

export function BodyTool({ userId }: ToolProps) {
  const list = useAloList("body", userId);
  const [part, setPart] = useState<Part>("Bauch");
  const [typed, setTyped] = useState<number | null>(null);
  const rows = list.rows
    .filter((row) => row.part === part)
    .sort((a, b) => a.date.localeCompare(b.date));
  const last = rows.at(-1);
  const value = typed ?? last?.cm ?? PARTS.find(([name]) => name === part)![1];
  return (
    <>
      <Choice
        label="Stelle"
        value={part}
        options={PARTS.map(([name]) => [name, name] as const)}
        onChange={(next) => {
          setPart(next);
          setTyped(null);
        }}
      />
      <NumberField
        label="Umfang"
        unit="cm"
        value={value}
        onChange={setTyped}
        step={0.5}
        min={5}
        max={300}
      />
      <button
        type="button"
        className="tool-main"
        onClick={() => {
          const date = calendarDate();
          const today = rows.find((row) => row.date === date);
          const saved = today
            ? list.change(today.id, { cm: value })
            : list.add({ part, cm: value, date });
          if (saved) feedbackSuccess();
        }}
      >
        {rows.some((row) => row.date === calendarDate())
          ? "Heutigen Wert ändern"
          : "Für heute merken"}
      </button>
      {list.error && <p role="alert">{list.error}</p>}
      <Trend
        label={part}
        format={cm}
        points={rows.map((row) => ({ date: row.date, value: row.cm }))}
      />
      {rows.length > 0 && (
        <ul className="tool-rows">
          {[...rows].reverse().map((row, index, all) => {
            const change = all[index + 1] && Math.round((row.cm - all[index + 1].cm) * 10) / 10;
            return (
              <li key={row.id}>
                <span>
                  <strong>{cm(row.cm)}</strong>
                  <small>
                    {shortDate(row.date, true)}
                    {change ? `, ${change > 0 ? "+" : "−"}${cm(Math.abs(change))}` : ""}
                  </small>
                </span>
                <RemoveButton
                  label={`${part} vom ${shortDate(row.date)}`}
                  onClick={() => list.remove([row.id], "Wert")}
                />
              </li>
            );
          })}
        </ul>
      )}
      <p className="tool-note">
        Miss immer an derselben Stelle und zur gleichen Tageszeit. Die Werte bleiben auf diesem
        Gerät.
      </p>
    </>
  );
}

export function SleepFitTool({ userId }: ToolProps) {
  const [attempt, setAttempt] = useState(0);
  const [days, setDays] = useState<SleepTrainingDay[] | "failed" | null>(null);
  useEffect(() => {
    let cancelled = false;
    setDays(null);
    loadDays(userId, () => cancelled).then(
      (found) => !cancelled && found && setDays(found),
      () => !cancelled && setDays("failed"),
    );
    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);
  if (!days) return <LoadPlace count={3}>Schlaf und Training werden verglichen…</LoadPlace>;
  if (days === "failed")
    return (
      <LoadProblem onRetry={() => setAttempt((count) => count + 1)}>
        Deine Werte konnten nicht geladen werden.
      </LoadProblem>
    );
  const result = sleepAndTraining(days);
  if (!result.ready)
    return (
      <>
        <p className="tool-line">
          Noch zu wenige Tage. Ein Vergleich braucht je {result.least} Trainingstage nach langen und
          nach kurzen Nächten.
        </p>
        <ul className="tool-steps">
          <li>
            <strong>
              {Math.min(result.long, result.least)}/{result.least}
            </strong>
            <span>ab 7 Std.</span>
          </li>
          <li>
            <strong>
              {Math.min(result.short, result.least)}/{result.least}
            </strong>
            <span>unter 7 Std.</span>
          </li>
        </ul>
      </>
    );
  const most = Math.max(result.long.reps, result.short.reps);
  const gap = result.short.reps ? Math.round((result.long.reps / result.short.reps - 1) * 100) : 0;
  return (
    <>
      <p className="tool-line">
        {Math.abs(gap) < 5
          ? "Bei dir macht die Länge der Nacht bisher kaum einen Unterschied."
          : `Nach mindestens 7 Stunden Schlaf schaffst du im Schnitt ${Math.abs(gap)} % ${gap > 0 ? "mehr" : "weniger"} Wiederholungen.`}
      </p>
      <dl className="tool-compare">
        {(
          [
            ["Ab 7 Stunden Schlaf", result.long],
            ["Unter 7 Stunden", result.short],
          ] as const
        ).map(([name, side]) => (
          <div key={name}>
            <dt>
              {name} <small>{side.days} Trainingstage</small>
            </dt>
            <dd>
              <span className="tool-compare-track" aria-hidden="true">
                <i style={{ inlineSize: `${(side.reps / most) * 100}%` }} />
              </span>
              <span className="tool-compare-result">
                <strong>{side.reps}</strong> <small>Wdh. am Tag</small>
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="tool-note">
        Letzte 90 Tage. Verglichen werden nur Tage, an denen Schlaf und Training eingetragen sind.
        Das zeigt, was zusammen vorkommt, nicht was die Ursache ist.
      </p>
    </>
  );
}
async function loadDays(userId: string, cancelled: () => boolean) {
  const since = new Date(Date.now() - 90 * 86_400_000);
  const [workouts, nights] = await Promise.all([
    loadWorkoutHistory(
      (from, to) =>
        supabase
          .from("workouts")
          .select("id, created_at, exercise_id, count")
          .eq("user_id", userId)
          .gte("created_at", since.toISOString())
          .order("created_at")
          .order("id")
          .range(from, to),
      cancelled,
    ),
    supabase
      .from("health_entries")
      .select("day, sleep_min")
      .eq("user_id", userId)
      .gte("day", localDateKey(since)),
  ]);
  if (!workouts || cancelled()) return null;
  if (nights.error) throw nights.error;
  const sleep = new Map<string, number>();
  for (const [date, entry] of Object.entries(readLocal<LogStore>("sleep-log", {}) ?? {}))
    if (entry?.hours) sleep.set(date, entry.hours);
  for (const { day, sleep_min } of nights.data ?? []) if (sleep_min) sleep.set(day, sleep_min / 60);
  const reps = new Map<string, number>();
  for (const row of workouts) {
    if (historyExercise(row.exercise_id).unit !== "reps") continue;
    const day = localDateKey(new Date(row.created_at));
    reps.set(day, (reps.get(day) ?? 0) + row.count);
  }
  return [...reps].map(([date, count]) => ({
    date,
    reps: count,
    sleepHours: sleep.get(date) ?? null,
  }));
}
