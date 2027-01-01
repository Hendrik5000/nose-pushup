import { LoadPlace } from "@/components/alo/LoadProblem";
import { SharedRanking } from "@/components/friends/SharedRanking";
import "@/alo-rank-compact.css";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { MyPlace, Standings } from "@/components/compete/Standings";
import type { Unit } from "@/lib/standings";
import { pageKeeper, recallPage } from "@/lib/page-memory";
import { AloHomeLink } from "@/components/AloHomeLink";

export const Route = createFileRoute("/_authenticated/leaderboard")({
  head: () => ({
    meta: [{ title: "Bestenliste — Alo" }],
  }),
  component: LeaderboardPage,
});

type PublicProfile = {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  level: number | null;
  xp: number | null;
  current_streak: number | null;
  longest_streak: number | null;
  best_count: number | null;
  battle_wins: number | null;
};

type Scope = "global" | "friends";
type Metric = "xp" | "best_count" | "current_streak" | "battle_wins";

const METRIC_LABEL: Record<Metric, string> = {
  xp: "XP",
  best_count: "Bestwert",
  current_streak: "Serie",
  battle_wins: "Siege",
};

const METRIC_UNIT: Record<Metric, Unit> = {
  xp: ["XP", "XP"],
  best_count: ["Wiederholung", "Wdh."],
  current_streak: ["Tag", "Tage"],
  battle_wins: ["Sieg", "Siege"],
};

function LeaderboardPage() {
  const [shared, setShared] = useState(false);
  const [scope, setScope] = useState<Scope>("global");
  const [metric, setMetric] = useState<Metric>("xp");
  const { user } = Route.useRouteContext();
  const [userId, setUserId] = useState<string | null | undefined>(user.id);
  const [authError, setAuthError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    rows: PublicProfile[];
    error: boolean;
  } | null>(null);
  /** My own numbers stay beside the choice while another ranking loads. */
  const [mine, setMine] = useState<PublicProfile | null>(null);
  const requestKey = `${userId ?? ""}:${scope}:${metric}:${retry}`;
  const memorySlot = `leaderboard:${userId ?? ""}:${scope}:${metric}`;

  useEffect(() => {
    let current = true;
    setAuthError(false);
    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!current) return;
        if (error) {
          setAuthError(true);
          setUserId(null);
        } else {
          setUserId(data.session?.user.id ?? null);
        }
      })
      .catch(() => {
        if (current) {
          setAuthError(true);
          setUserId(null);
        }
      });
    return () => {
      current = false;
    };
  }, [retry]);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    const keep = pageKeeper(memorySlot);
    const load = async () => {
      try {
        let ids: string[] | null = null;
        if (scope === "friends") {
          const { data: fs, error } = await supabase
            .from("friendships" as never)
            .select("requester_id, addressee_id, status")
            .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
            .eq("status", "accepted");
          if (error) throw error;
          const friendIds = (
            (fs ?? []) as unknown as Array<{
              requester_id: string;
              addressee_id: string;
            }>
          ).map((f) => (f.requester_id === userId ? f.addressee_id : f.requester_id));
          ids = [...friendIds, userId];
        }
        let query = supabase
          .from("public_profiles" as never)
          .select(
            "id, display_name, avatar_url, level, xp, current_streak, longest_streak, best_count, battle_wins",
          )
          .order(metric, { ascending: false, nullsFirst: false })
          .limit(50);
        if (ids) query = query.in("id", ids);
        const { data, error } = await query;
        if (error) throw error;
        const rows = (data ?? []) as unknown as PublicProfile[];
        keep(rows);
        if (!current) return;
        setResult({ key: requestKey, rows, error: false });
        setMine((before) => rows.find(({ id }) => id === userId) ?? before);
      } catch {
        if (current) setResult({ key: requestKey, rows: [], error: true });
      }
    };
    void load();
    return () => {
      current = false;
    };
  }, [userId, scope, metric, requestKey, memorySlot]);

  const selected = result?.key === requestKey ? result : null;
  const remembered = selected || !userId ? null : recallPage<PublicProfile[]>(memorySlot);
  const rows = selected?.rows ?? remembered ?? [];
  const loading = userId === undefined || (userId !== null && !selected && !remembered);
  const own = rows.find(({ id }) => id === userId) ?? (mine?.id === userId ? mine : null);
  const unit = METRIC_UNIT[metric];
  const people = rows.map((row) => ({
    id: row.id,
    name: row.display_name || "Ohne Namen",
    avatar: row.avatar_url,
    detail: `Level ${row.level ?? 1}`,
    value: row[metric],
  }));
  const standings = (
    <>
      <MyPlace people={people} me={userId} unit={unit} href="#social-my-rank" />
      <section
        data-studio-detail="rankings"
        className="alo-rank-results"
        aria-label="Platzierungen"
        aria-busy={loading}
      >
        {loading && <LoadPlace>Rangliste wird geladen…</LoadPlace>}
        {(authError || selected?.error) && (
          <p role="status">
            Rangliste nicht verfügbar.{" "}
            <button
              type="button"
              onClick={() => {
                setUserId(undefined);
                setRetry(retry + 1);
              }}
            >
              Erneut versuchen
            </button>
          </p>
        )}
        {!loading && !authError && userId === null && <p>Öffne Alo als Gast oder melde dich an.</p>}
        {!loading && selected && !selected.error && rows.length === 0 && (
          <p>Noch keine Einträge.</p>
        )}
        {rows.length > 0 && (
          <Standings
            key={`${scope}:${metric}`}
            people={people}
            me={userId}
            unit={unit}
            ownRowId="social-my-rank"
          />
        )}
      </section>
    </>
  );
  return (
    <main className="alo-leaderboard-page alo-rank-compact" aria-labelledby="alo-rank-title">
      <header className="alo-rank-header">
        <AloHomeLink iconOnly />
        <h1 id="alo-rank-title">Rangliste</h1>
      </header>
      <section className="alo-rank-filters" aria-label="Rangliste filtern">
        <div className="alo-rank-scope" role="group" aria-label="Teilnehmende">
          <Tab
            active={scope === "global"}
            onClick={() => {
              setScope("global");
              setShared(false);
            }}
          >
            Global
          </Tab>
          <Tab active={scope === "friends"} onClick={() => setScope("friends")}>
            Freunde
          </Tab>
        </div>
        {scope === "friends" && (
          <button
            type="button"
            className="min-h-11 rounded-xl bg-muted p-2"
            aria-pressed={shared}
            onClick={() => setShared(!shared)}
          >
            {shared ? "Gesamtwertung anzeigen" : "Training nach Zeitraum"}
          </button>
        )}
        {!shared && (
          <div className="alo-rank-metrics" role="group" aria-label="Wertung">
            {(Object.keys(METRIC_LABEL) as Metric[]).map((m) => (
              <Tab key={m} active={metric === m} onClick={() => setMetric(m)}>
                {METRIC_LABEL[m]}
                {own && <small>{own[m]?.toLocaleString("de-DE") ?? "–"}</small>}
              </Tab>
            ))}
          </div>
        )}
      </section>
      {shared && userId ? <SharedRanking owner={userId} key={userId} /> : standings}
    </main>
  );
}

function Tab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}>
      {children}
    </button>
  );
}
