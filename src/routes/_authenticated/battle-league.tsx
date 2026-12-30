import { LoadPlace } from "@/components/alo/LoadProblem";
import "@/alo-rank-compact.css";
import "@/alo-battle-league-compact.css";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { rowsOrThrow, usePageData } from "@/lib/page-data";
import { BattleMark } from "@/components/compete/BattleParts";
import { battleResult } from "@/lib/battle-result";
import { PersonAvatar } from "@/components/compete/PersonAvatar";
import { MyPlace, Standings } from "@/components/compete/Standings";
import { unitFor, type Unit } from "@/lib/standings";
import { AloHomeLink } from "@/components/AloHomeLink";
import { ChevronLeft, Swords } from "lucide-react";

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

const ELO: Unit = ["Elo", "Elo"];
const NO_LEAGUE: LeagueData = { leaders: [], battles: [], names: new Map() };

async function readLeague(userId: string): Promise<LeagueData> {
  const [leaders, played] = await Promise.all([
    supabase
      .from("public_profiles" as never)
      .select("id, display_name, avatar_url, battle_rating, battle_wins, battle_losses")
      .order("battle_rating", { ascending: false, nullsFirst: false })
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

  const people = leaders.map((one) => ({
    id: one.id,
    name: one.display_name || "Ohne Namen",
    avatar: one.avatar_url,
    detail: `${one.battle_wins ?? 0}\u00a0Siege · ${one.battle_losses ?? 0}\u00a0Niederlagen`,
    value: one.battle_rating,
  }));
  const listed = leaders.some((one) => one.id === userId);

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
        <AloHomeLink iconOnly />
      </header>

      <section id="battle-ranking" aria-label="Deine Platzierung">
        <MyPlace people={people} me={userId} unit={ELO} />
        {!loading && !loadError && !listed && (
          <p className="alo-battle-league-unlisted">Du bist noch nicht unter den ersten 50.</p>
        )}
      </section>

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
          <Standings people={people.slice(0, 20)} me={userId} unit={ELO} />
        )}
      </section>

      {!loading && !loadError && rivals.length > 0 && (
        <details id="social-rivals" className="alo-fold alo-battle-league-extras">
          <summary>
            Deine Rivalen <span>{rivals.length}</span>
          </summary>
          <ul data-rise>
            {rivals.map((r) => {
              const nemesis = r.wins >= 5;
              return (
                <li key={r.id} className="flex items-center gap-3">
                  <PersonAvatar id={r.id} name={r.name} picture={r.avatar_url} />
                  <div className="min-w-0 flex-1">
                    <div className="break-words text-sm font-semibold">
                      {r.name} {nemesis && <span title="Nemesis">😈</span>}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {r.wins} {unitFor(r.wins, ["Sieg", "Siege"])} · {r.losses}{" "}
                      {unitFor(r.losses, ["Niederlage", "Niederlagen"])}
                    </div>
                  </div>
                  <Link
                    to="/battle"
                    aria-label={`Revanche gegen ${r.name}`}
                    className="grid size-11 place-items-center rounded-full border border-border"
                  >
                    <Swords className="size-4" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {!loading && !loadError && last10.length > 0 && (
        <details id="social-rounds" className="alo-fold alo-battle-league-extras">
          <summary>
            Letzte {last10.length} Kämpfe{" "}
            <span>{last10.filter((b) => b.winner_id === userId).length} gewonnen</span>
          </summary>
          <ul data-rise className="battle-marks">
            {last10.map((b) => (
              <BattleMark
                key={b.id}
                result={battleResult(b, userId)}
                day={new Date(b.created_at).toLocaleDateString("de-DE")}
              />
            ))}
          </ul>
        </details>
      )}
    </main>
  );
}
