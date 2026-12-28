import { useCallback, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { callSocial, type FeedEntry } from "@/lib/social";
import { historyExercise } from "@/lib/workout-history";
import { BUTTON, FIELD, SocialState, useSocial } from "./parts";

type Training = { id: string; exercise_id: string; count: number; created_at: string };
type Audience = "private" | "friends" | "club";
type Loaded = { feed: FeedEntry[]; own: Training[] };

const PAGE = 30;
const AUDIENCE: Record<Audience, string> = {
  private: "Nur ich",
  friends: "Freunde",
  club: "Mein Club",
};
const when = (iso: string) =>
  new Date(iso).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });
const amount = ({ exercise_id, count, duration_ms }: FeedEntry) =>
  historyExercise(exercise_id).unit === "seconds"
    ? `${Math.round(duration_ms / 1000)} Sekunden`
    : `${count} Wiederholungen`;

/** Newest first, nothing is ranked. Trainings are private until they are shared one by one. */
export function ActivityFeed({ userId }: { userId: string }) {
  const load = useCallback(async (): Promise<Loaded> => {
    const [feed, own] = await Promise.all([
      callSocial<FeedEntry[]>("activity_feed"),
      supabase
        .from("workouts")
        .select("id, exercise_id, count, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(5),
    ]);
    if (own.error) throw own.error;
    return { feed, own: own.data as Training[] };
  }, [userId]);
  const { data, failed, status, busy, reload, act } = useSocial<Loaded>(load);
  const [older, setOlder] = useState<FeedEntry[]>([]);
  const [end, setEnd] = useState(false);
  if (!data) return <SocialState failed={failed} onRetry={() => void reload()} />;
  const entries = [...data.feed, ...older];
  const setAudience = (id: string, audience: Audience) => {
    setOlder([]);
    setEnd(false);
    void act(
      () => callSocial("share_activity", { p_workout: id, p_audience: audience }),
      audience === "private" ? "Nicht mehr geteilt." : `Sichtbar für: ${AUDIENCE[audience]}.`,
    );
  };
  const audienceSelect = (id: string, label: string, value: Audience) => (
    <select
      className={`${FIELD} max-w-40`}
      aria-label={`Sichtbarkeit: ${label}`}
      value={value}
      disabled={busy}
      onChange={(event) => setAudience(id, event.target.value as Audience)}
    >
      {(Object.keys(AUDIENCE) as Audience[]).map((key) => (
        <option key={key} value={key}>
          {AUDIENCE[key]}
        </option>
      ))}
    </select>
  );
  return (
    <section
      className="mt-4 space-y-3 rounded-3xl border border-border bg-card/60 p-5"
      aria-labelledby="activity-feed-title"
    >
      <h2 id="activity-feed-title" className="text-sm font-medium text-muted-foreground">
        Aktivitäten
      </h2>
      {entries.length === 0 && (
        <p className="text-sm">Noch nichts geteilt. Unten wählst du, wer ein Training sieht.</p>
      )}
      <ul className="divide-y divide-border">
        {entries.map((entry) => {
          const title = `${historyExercise(entry.exercise_id).name}, ${amount(entry)}`;
          return (
            <li key={entry.workout_id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 break-words text-sm">
                <strong>{entry.own ? "Du" : entry.name}</strong>: {title}
                <small className="block text-muted-foreground">{when(entry.done_at)}</small>
              </span>
              {entry.own && audienceSelect(entry.workout_id, title, entry.audience)}
            </li>
          );
        })}
      </ul>
      {data.feed.length === PAGE && !end && (
        <button
          type="button"
          className={BUTTON}
          disabled={busy}
          onClick={() =>
            void callSocial<FeedEntry[]>("activity_feed", { p_before: entries.at(-1)?.done_at })
              .then((page) => {
                setOlder([...older, ...page]);
                setEnd(page.length < PAGE);
              })
              .catch(() => undefined)
          }
        >
          Ältere anzeigen
        </button>
      )}
      {data.own.length > 0 && (
        <details>
          <summary className="min-h-11 content-center text-sm font-medium">
            Eigene Trainings teilen
          </summary>
          <ul className="space-y-2">
            {data.own.map((one) => {
              const title = `${historyExercise(one.exercise_id).name}, ${when(one.created_at)}`;
              const shared = entries.find((entry) => entry.workout_id === one.id);
              return (
                <li key={one.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 break-words">{title}</span>
                  {audienceSelect(one.id, title, shared?.audience ?? "private")}
                </li>
              );
            })}
          </ul>
        </details>
      )}
      <p role="status" className="text-sm">
        {status}
      </p>
    </section>
  );
}
