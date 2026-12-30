import { useEffect, useState, type CSSProperties } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FOOD_LOG_EVENT, foodWeek, readFoodLog } from "@/lib/food-log";
import { readLocal } from "@/lib/local-store";
import { MIRA_HEALTH_EVENT } from "@/lib/mira-doing";
import { dateKeyOffset, type LogStore } from "@/lib/sleep-log";
import { localDateKey } from "@/lib/training-dates";
import { weekBloom } from "@/lib/week-bloom";
import "./week-bloom.css";

const DAYS = Array.from({ length: 7 }, (_, index) => index);
const readOwn = () => ({
  food: foodWeek(readFoodLog()).filter(({ sum }) => sum).length,
  sleep: readLocal<LogStore>("sleep-log", {}) ?? {},
});

/** On how many of the last seven days somebody trained; null while nobody can say. */
function useTrainingDays(userId: string) {
  const [days, setDays] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - 6);
    void supabase
      .from("workouts")
      .select("created_at")
      .eq("user_id", userId)
      .gte("created_at", start.toISOString())
      .order("created_at", { ascending: false })
      .limit(500)
      .then(({ data, error }) => {
        if (!active) return;
        setDays(
          error
            ? null
            : new Set((data ?? []).map((row) => localDateKey(new Date(row.created_at)))).size,
        );
      });
    return () => {
      active = false;
    };
  }, [userId]);
  return days;
}

/** The last seven days as a flower. A petal opens with what was really done or written down. */
export function WeekBloom({
  userId,
  days,
}: {
  userId: string;
  /** What is stored in the account for these days. */
  days: readonly { day: string; steps: number; sleep_min: number }[];
}) {
  const training = useTrainingDays(userId);
  const [own, setOwn] = useState(readOwn);
  useEffect(() => {
    const refresh = () => setOwn(readOwn());
    const events = [FOOD_LOG_EVENT, MIRA_HEALTH_EVENT, "focus"];
    events.forEach((name) => window.addEventListener(name, refresh));
    return () => events.forEach((name) => window.removeEventListener(name, refresh));
  }, []);
  const stored = new Map(days.map((row) => [row.day, row]));
  const dates = DAYS.map((back) => dateKeyOffset(back));
  const petals = weekBloom({
    food: own.food,
    training: training ?? 0,
    steps: dates.map((date) => stored.get(date)?.steps || null),
    stepsGoal: 8000,
    sleep: dates.map((date) => {
      const minutes = stored.get(date)?.sleep_min;
      return own.sleep[date]?.hours ?? (minutes ? minutes / 60 : null);
    }),
    rest: training ? 7 - training : 0,
  });
  return (
    <section className="week-bloom" aria-labelledby="week-bloom-title">
      <h2 id="week-bloom-title">Deine Woche</h2>
      <svg viewBox="-60 -60 120 120" aria-hidden="true">
        {petals.map(({ id, open }, index) => (
          <g key={id} data-petal={id} transform={`rotate(${index * 72})`}>
            <path className="week-bloom-bud" d="M0-8C-24-18-22-52 0-56 22-52 24-18 0-8Z" />
            {open !== null && (
              <path
                className="week-bloom-petal"
                style={{ "--open": 0.35 + 0.65 * open, "--at": index } as CSSProperties}
                d="M0-8C-24-18-22-52 0-56 22-52 24-18 0-8Z"
              />
            )}
          </g>
        ))}
        <circle r="11" />
      </svg>
      <ul>
        {petals.map(({ id, label, text }) => (
          <li key={id} data-petal={id}>
            <strong>{label}</strong>
            <span>{training === null && (id === "training" || id === "rest") ? "—" : text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
