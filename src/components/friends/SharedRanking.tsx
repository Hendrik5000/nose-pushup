import { FriendActivityComparison } from "@/components/social/FriendActivityComparison";
import { LoadPlace } from "@/components/alo/LoadProblem";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { localDateKey } from "@/lib/training-dates";
import { periodRows, type Activity } from "@/lib/shared-period";

export function SharedRanking({ owner }: { owner: string }) {
  const [days, setDays] = useState(7);
  const [metric, setMetric] = useState<"sessions" | "total_reps">("total_reps");
  const [revision, retry] = useState(0);
  const [data, setData] = useState<{
    key: string;
    activity: Activity[];
    failed: boolean;
  }>();
  const now = new Date();
  const to = localDateKey(now);
  now.setDate(now.getDate() - days + 1);
  const from = localDateKey(now);
  const key = JSON.stringify([owner, from, to, revision]);
  useEffect(() => {
    let current = true;
    async function load() {
      const { data: session } = await supabase.auth.getSession();
      if (session.session?.user.id !== owner || !current) throw Error();
      const { data: activity, error } = await supabase
        .from("daily_stats")
        .select("user_id, day, total_reps, sessions")
        .eq("user_id", owner)
        .gte("day", from)
        .lte("day", to);
      if (error || !activity) throw Error();
      const { data: latest } = await supabase.auth.getSession();
      if (current && latest.session?.user.id === owner)
        setData({ key, activity: activity.filter((row) => row.user_id === owner), failed: false });
    }
    void load().catch(() => {
      if (current) setData({ key, activity: [], failed: true });
    });
    return () => {
      current = false;
    };
  }, [key, owner, from, to]);
  const rows =
    data?.key === key
      ? periodRows([{ id: owner, displayName: "Du" }], data.activity, metric, from, to)
      : [];
  return (
    <section
      className="my-3 rounded-2xl bg-card p-3 text-sm"
      aria-label="Eigenes Training nach Zeitraum"
    >
      <div className="flex flex-wrap gap-2 [&>select]:min-h-11 [&>select]:rounded-xl [&>select]:bg-muted [&>select]:p-2">
        <select
          aria-label="Zeitraum"
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
        >
          <option value={1}>Heute</option>
          <option value={7}>7 Tage</option>
          <option value={30}>30 Tage</option>
        </select>
        <select
          aria-label="Disziplin"
          value={metric}
          onChange={(event) =>
            setMetric(event.target.value === "sessions" ? "sessions" : "total_reps")
          }
        >
          <option value="total_reps">Wiederholungen</option>
          <option value="sessions">Einheiten</option>
        </select>
      </div>
      <p className="my-2 text-xs">
        Deine eigenen Tageswerte. Ein Vergleich mit Freunden benötigt eine ausdrückliche
        Aktivitätsfreigabe. Kein Einfluss auf XP oder Wettbewerbe.
      </p>
      {data?.key !== key ? (
        <LoadPlace>Training wird geladen …</LoadPlace>
      ) : data.failed ? (
        <button type="button" onClick={() => retry((n) => n + 1)}>
          Laden fehlgeschlagen · Erneut versuchen
        </button>
      ) : rows.length ? (
        <ol>
          {rows.map(({ person, value }) => (
            <li className="flex justify-between gap-2 border-b py-3" key={person.id}>
              <span className="truncate">{person.displayName}</span>
              <strong>{value.toLocaleString("de-DE")}</strong>
            </li>
          ))}
        </ol>
      ) : (
        <p>Keine eigenen Werte in diesem Zeitraum.</p>
      )}
      <FriendActivityComparison owner={owner} />
    </section>
  );
}
