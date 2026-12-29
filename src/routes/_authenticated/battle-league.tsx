import { LoadPlace } from "@/components/alo/LoadProblem";
import "@/alo-rank-compact.css";
import "@/alo-battle-league-compact.css";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { rowsOrThrow, usePageData } from "@/lib/page-data";
import { AloHomeLink } from "@/components/AloHomeLink";
import { ChevronLeft, Swords, Trophy } from "lucide-react";

export const Route = createFileRoute("/_authenticated/battle-league")({
  head: () => ({
    meta: [
      { title: "Wettkampfliga — Alo" },
      { name: "description", content: "Elo-Rangliste, Rivalen und deine Battle-Bilanz." },
    ],
  }),
  component: BattleLeaguePage,
});

type RatedProfile = {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  battle_rating: number | null;
  battle_wins: number | null;
  battle_losses: number | null;
};

type BattleRow = {
  id: string;
  host_id: string;
  guest_id: string | null;
  winner_id: string | null;
  is_bot: boolean;
  status: string;
  created_at: string;
};

type Rival = {
  id: string;
  name: string;
  avatar_url: string | null;
  wins: number;
  losses: number;
};

type LeagueData = {
  leaders: RatedProfile[];
  battles: BattleRow[];
  names: Map<string, { name: string; avatar: string | null }>;
};

const NO_LEAGUE: LeagueData = { leaders: [], battles: [], names: new Map() };

async function readLeague(userId: string): Promise<LeagueData> {
  const [leaders, played] = await Promise.all([
    supabase
      .from("public_profiles" as never)
      .select("id, display_name, avatar_url, battle_rating, battle_wins, battle_losses")
      .order("battle_rating", { ascending: false })
      .limit(50)
      .then(rowsOrThrow),
    supabase
      .from("battles")
      .select("id, host_id, guest_id, winner_id, is_bot, status, created_at")
      .or(`host_id.eq.${userId},guest_id.eq.${userId}`)
      .eq("status", "finished")
      .order("created_at", { ascending: false })
      .limit(50)
      .then(rowsOrThrow),
  ]);
  const ranked = (leaders ?? []) as unknown as RatedProfile[];
  const battles = ((played ?? []) as BattleRow[]).filter((b) => !b.is_bot && b.guest_id);
  const names: LeagueData["names"] = new Map();
  const know = (p: Pick<RatedProfile, "id" | "display_name" | "avatar_url">) =>
    names.set(p.id, { name: p.display_name ?? "Unbekannt", avatar: p.avatar_url });
  ranked.forEach(know);
  // Most opponents stand in the ranking already; only the others are asked for.
  const missing = [
    ...new Set(battles.map((b) => (b.host_id === userId ? b.guest_id! : b.host_id))),
  ].filter((id) => !names.has(id));
  if (missing.length) {
    const { data: others } = await supabase
      .from("public_profiles" as never)
      .select("id, display_name, avatar_url")
      .in("id", missing);
    ((others ?? []) as unknown as RatedProfile[]).forEach(know);
  }
  return { leaders: ranked, battles, names };
}

function BattleLeaguePage() {
  const { user } = Route.useRouteContext();
  const userId = user.id;
  const {
    data,
    failed: loadError,
    loading: reading,
    reload,
  } = usePageData(userId, () => readLeague(userId), "battle-league");
  const { leaders, battles, names } = data ?? NO_LEAGUE;
  const loading = reading && !data;

  const myRank = useMemo(() => leaders.findIndex((l) => l.id === userId) + 1, [leaders, userId]);
  const me = leaders.find((l) => l.id === userId);

  const rivals = useMemo<Rival[]>(() => {
    const map = new Map<string, { wins: number; losses: number }>();
    for (const b of battles) {
      const opp = b.host_id === userId ? b.guest_id! : b.host_id;
      const entry = map.get(opp) ?? { wins: 0, losses: 0 };
      if (b.winner_id === userId) entry.wins++;
      else if (b.winner_id) entry.losses++;
      map.set(opp, entry);
    }
    return [...map.entries()]
      .map(([id, v]) => ({
        id,
        name: names.get(id)?.name ?? "Unbekannt",
        avatar_url: names.get(id)?.avatar ?? null,
        ...v,
      }))
      .sort((a, b) => b.wins + b.losses - (a.wins + a.losses))
      .slice(0, 10);
  }, [battles, names, userId]);

  const last10 = battles.slice(0, 10);

  return (
    <main
      className="alo-battle-league-page alo-rank-compact"
      aria-labelledby="alo-battle-league-title"
    >
      <header className="alo-rank-header">
        <Link to="/battle" className="alo-battle-league-back" aria-label="Zurück zum Wettkampf">
          <ChevronLeft size={20} aria-hidden="true" />
        </Link>
        <h1 id="alo-battle-league-title">Battle-Liga</h1>
        <AloHomeLink />
      </header>

      <section
        id="battle-ranking"
        className="alo-battle-league-position"
        aria-label="Deine Platzierung"
      >
        <span>
          <strong>Dein Platz {myRank > 0 ? `#${myRank}` : "—"}</strong>
          <small>
            {loading
              ? "Wertung wird geladen…"
              : me
                ? `${me.battle_wins ?? 0} Siege · ${me.battle_losses ?? 0} Niederlagen`
                : loadError
                  ? "Gerade nicht verfügbar"
                  : "Nicht unter den ersten 50"}
          </small>
        </span>
        <strong>{me?.battle_rating != null ? `${me.battle_rating} Elo` : "—"}</strong>
      </section>

      {leaders.length > 0 && !loading && (
        <details className="alo-rank-podium">
          <summary>
            Podium <span>Elo</span>
          </summary>
          <ol data-rise>
            {leaders.slice(0, 3).map((p, i) => (
              <li key={p.id} title={p.display_name || "Ohne Namen"}>
                <Trophy size={16} aria-hidden="true" />
                <span>
                  {i + 1}. {p.display_name || "Ohne Namen"}
                  {p.id === userId && " · Du"}
                </span>
                <strong>{p.battle_rating ?? "—"}</strong>
              </li>
            ))}
          </ol>
        </details>
      )}
      <section
        id="battle-leaderboard"
        className="alo-rank-results"
        aria-labelledby="alo-battle-league-ranking"
        aria-busy={loading}
      >
        <h2 id="alo-battle-league-ranking">Rangliste</h2>
        {loading ? (
          <LoadPlace count={4}>Rangliste wird geladen…</LoadPlace>
        ) : loadError ? (
          <p role="status">
            Battle-Liga nicht verfügbar.{" "}
            <button type="button" onClick={() => void reload()}>
              Erneut versuchen
            </button>
          </p>
        ) : leaders.length === 0 ? (
          <p>Noch keine Einträge.</p>
        ) : (
          <ol data-rise>
            {leaders.slice(0, 20).map((p, i) => {
              const isMe = p.id === userId;
              return (
                <li key={p.id} data-own-row={isMe || undefined}>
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
                    <small>
                      {p.battle_wins ?? 0} Siege · {p.battle_losses ?? 0} Niederlagen
                    </small>
                  </span>
                  <span className="alo-rank-value">
                    <strong>{p.battle_rating ?? "—"}</strong>
                    <small>Elo</small>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {!loading && !loadError && rivals.length > 0 && (
        <details id="social-rivals" className="alo-rank-podium alo-battle-league-extras">
          <summary>
            Deine Rivalen <span>{rivals.length}</span>
          </summary>
          <ul data-rise className="space-y-2">
            {rivals.map((r) => {
              const nemesis = r.wins >= 5;
              return (
                <li
                  key={r.id}
                  className="flex items-center gap-3 rounded-2xl border border-border bg-card/40 px-3 py-2.5 backdrop-blur"
                >
                  <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-xs font-semibold">
                    {r.avatar_url ? (
                      <img
                        loading="lazy"
                        decoding="async"
                        src={r.avatar_url}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      r.name.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold" title={r.name}>
                      {r.name} {nemesis && <span title="Nemesis">😈</span>}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {r.wins} Siege · {r.losses} Niederlagen
                    </div>
                  </div>
                  <Link
                    to="/battle"
                    className="rounded-xl border border-primary/40 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold text-primary transition active:scale-[0.98]"
                  >
                    <>
                      <span className="classic-only">Revanche ⚔️</span>
                      <span className="sport-only flex items-center gap-1">
                        Revanche <Swords className="h-3.5 w-3.5" />
                      </span>
                    </>
                  </Link>
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {!loading && !loadError && last10.length > 0 && (
        <details id="social-rounds" className="alo-rank-podium alo-battle-league-extras">
          <summary>
            Letzte {last10.length} Kämpfe{" "}
            <span>{last10.filter((b) => b.winner_id === userId).length} gewonnen</span>
          </summary>
          <div data-rise className="flex gap-1.5">
            {last10.map((b) => {
              const won = b.winner_id === userId;
              return (
                <div
                  key={b.id}
                  title={new Date(b.created_at).toLocaleDateString("de-DE")}
                  className={`flex h-9 flex-1 items-center justify-center rounded-lg text-xs font-bold ${
                    won ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"
                  }`}
                >
                  {won ? "S" : "N"}
                </div>
              );
            })}
          </div>
        </details>
      )}
    </main>
  );
}
