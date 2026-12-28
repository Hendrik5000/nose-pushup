import { SharedRanking } from "@/components/friends/SharedRanking";
import "@/alo-rank-compact.css";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { recallPage, rememberPage } from "@/lib/page-memory";
import { AloHomeLink } from "@/components/AloHomeLink";
import { Medal } from "lucide-react";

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
  current_streak: "Streak",
  battle_wins: "Wins",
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
          .order(metric, { ascending: false })
          .limit(50);
        if (ids) query = query.in("id", ids);
        const { data, error } = await query;
        if (error) throw error;
        const rows = (data ?? []) as unknown as PublicProfile[];
        rememberPage(memorySlot, rows);
        if (current) setResult({ key: requestKey, rows, error: false });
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
  const rank = rows.findIndex((row) => row.id === userId) + 1;
  return (
    <main className="alo-leaderboard-page alo-rank-compact" aria-labelledby="alo-rank-title">
      <header className="alo-rank-header">
        <AloHomeLink />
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
              </Tab>
            ))}
          </div>
        )}
      </section>
      {shared && userId ? (
        <SharedRanking owner={userId} key={userId} />
      ) : (
        <>
          {rank > 0 && (
            <a className="alo-rank-position" href="#social-my-rank">
              Dein Platz <strong>#{rank}</strong>
              <span>Zur Zeile ↓</span>
            </a>
          )}
          {rows.length > 0 && (
            <details className="alo-rank-podium">
              <summary>
                Podium <span>{METRIC_LABEL[metric]}</span>
              </summary>
              <ol>
                {rows.slice(0, 3).map((p, i) => (
                  <li key={p.id} title={p.display_name || "Ohne Namen"}>
                    <Medal size={16} aria-hidden="true" />
                    <span>
                      {i + 1}. {p.display_name || "Ohne Namen"}
                    </span>
                    <strong>{p[metric]?.toLocaleString("de-DE") ?? "—"}</strong>
                  </li>
                ))}
              </ol>
            </details>
          )}
          <section
            data-studio-detail="rankings"
            className="alo-rank-results"
            aria-label="Platzierungen"
            aria-busy={loading}
          >
            {loading && (
              <div role="status">
                <p>Rangliste wird geladen…</p>
                {[1, 2, 3].map((id) => (
                  <div
                    key={id}
                    aria-hidden="true"
                    className="my-2 h-14 rounded-xl bg-muted motion-safe:animate-pulse"
                  />
                ))}
              </div>
            )}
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
            {!loading && !authError && userId === null && (
              <p>Öffne Alo als Gast oder melde dich an.</p>
            )}
            {!loading && selected && !selected.error && rows.length === 0 && (
              <p>Noch keine Einträge.</p>
            )}
            {rows.length > 0 && (
              <ol>
                {rows.map((p, i) => {
                  const isMe = p.id === userId;
                  return (
                    <li
                      key={p.id}
                      id={isMe ? "social-my-rank" : undefined}
                      tabIndex={isMe ? -1 : undefined}
                      data-own-row={isMe || undefined}
                    >
                      <span className="alo-rank-number">{i + 1}</span>
                      <span className="alo-rank-avatar" aria-hidden="true">
                        {p.avatar_url ? (
                          <img loading="lazy" decoding="async" src={p.avatar_url} alt="" />
                        ) : (
                          (p.display_name || "?").slice(0, 1).toUpperCase()
                        )}
                      </span>
                      <span className="alo-rank-name" title={p.display_name || "Ohne Namen"}>
                        <strong>
                          {p.display_name || "Ohne Namen"}
                          {isMe && " · Du"}
                        </strong>
                        <small>Level {p.level ?? 1}</small>
                      </span>
                      <span className="alo-rank-value">
                        <strong>{p[metric]?.toLocaleString("de-DE") ?? "—"}</strong>
                        <small>{METRIC_LABEL[metric]}</small>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </>
      )}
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
