import "@/components/sports/alo-sports.css";
import { useEffect, useState } from "react";
import { Link, createFileRoute, useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { MatchStatistics } from "@/components/sports/MatchStatistics";
import { MiraMatchCard } from "@/components/sports/SportsMira";
import {
  FavoriteStar,
  SportsForm,
  SportsMatchCard,
  SportsSources,
  TeamBadge,
} from "@/components/sports/SportsParts";
import { StandingsTable } from "@/components/sports/StandingsTable";
import { StandaloneAppShell } from "@/components/StandaloneAppShell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAccountFootballFavorites } from "@/hooks/useAccountFootballFavorites";
import {
  footballScoreSummary,
  formatFootballScorer,
  formatFootballScorerTime,
  formatKickOff,
  type FootballMatch,
} from "@/lib/football";
import type { MatchStatisticsSnapshot } from "@/lib/football-match-statistics";
import { matchBriefingSnapshotKey, type MatchBriefingSource } from "@/lib/mira-sports-briefing";
import { sportsCompetition, type SportsCompetition, type SportsMatch } from "@/lib/sports-catalog";
import {
  sportsDayKey,
  sportsDayLabel,
  sportsKickoffTime,
  sportsMatchState,
  sportsMeetings,
  sportsTeamForm,
} from "@/lib/sports-days";
import {
  loadSportsDbMatch,
  loadSportsMatches,
  useSportsAutoRefresh,
  useSportsMatches,
  useSportsTable,
} from "@/lib/sports-store";

export const Route = createFileRoute("/match/$matchId")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { comp?: string; season?: number } => {
    const season =
      typeof search.season === "number" || typeof search.season === "string"
        ? Number(search.season)
        : NaN;
    return {
      // Named even when they are nothing, or the router would hand on what stands in the address.
      comp: typeof search.comp === "string" ? search.comp : undefined,
      season: Number.isInteger(season) && season > 1900 && season < 3000 ? season : undefined,
    };
  },
  head: () => ({
    links: [
      { rel: "preconnect", href: "https://api.openligadb.de" },
      { rel: "dns-prefetch", href: "https://api.openligadb.de" },
    ],
    meta: [
      { title: "Alo Sports — Spieldetails" },
      {
        name: "description",
        content: "Ergebnis, Torschützen, Statistik und Tabelle zu einem Fußballspiel.",
      },
    ],
  }),
  component: MatchPage,
});

function MatchPage() {
  const { matchId } = Route.useParams();
  const { comp, season } = Route.useSearch();
  const competition = sportsCompetition(comp);
  const router = useRouter();
  const canGoBack = useCanGoBack();
  return (
    <StandaloneAppShell>
      <main
        data-alo-menu-surface="true"
        aria-labelledby="match-title"
        className="alo-sports min-h-[100dvh]"
      >
        <AppPageHeader
          titleId="match-title"
          title={competition?.name ?? "Spieldetails"}
          back={
            canGoBack ? (
              <button
                type="button"
                className="alo-page-header-button"
                aria-label="Zurück"
                onClick={() => router.history.back()}
              >
                <ArrowLeft aria-hidden="true" />
              </button>
            ) : (
              <Link
                to="/sports"
                className="alo-page-header-button"
                aria-label="Zurück zu Alo Sports"
              >
                <ArrowLeft aria-hidden="true" />
              </Link>
            )
          }
        />
        <div className="alo-sports-content alo-sports-single">
          {competition ? (
            <MatchLoader
              key={`${competition.id}:${season}:${matchId}`}
              competition={competition}
              dataset={comp!}
              season={season}
              matchId={matchId}
            />
          ) : (
            <MatchMissing text="Dem Link fehlt der Wettbewerb. Öffne das Spiel noch einmal aus der Spielliste." />
          )}
        </div>
      </main>
    </StandaloneAppShell>
  );
}

function MatchMissing({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div className="alo-sports-empty">
      <h2>{onRetry ? "Das Spiel ist gerade nicht erreichbar" : "Spiel nicht gefunden"}</h2>
      <p role="alert">{text}</p>
      <p>
        {onRetry && (
          <button type="button" className="alo-sports-button" onClick={onRetry}>
            Erneut versuchen
          </button>
        )}
        <Link to="/sports" className="alo-sports-button">
          Alle Spiele
        </Link>
      </p>
    </div>
  );
}

function MatchLoader({
  competition,
  dataset,
  season,
  matchId,
}: {
  competition: SportsCompetition;
  dataset: string;
  season?: number;
  matchId: string;
}) {
  // Alte Links zeigen auf frühere Spielzeiten; die laufende Saison teilt sich ihren Spielplan.
  const current = competition.datasets.find((entry) => entry.shortcut === dataset)?.season;
  const planId =
    season && current && season !== current ? `${competition.id}@${season}` : competition.id;
  const plan = useSportsMatches([planId]).get(planId)!;
  useSportsAutoRefresh([planId]);
  const listed = plan.value.find(
    (match) =>
      String(match.id) === matchId &&
      (match.dataset === dataset || competition.source === "TheSportsDB"),
  );

  // TheSportsDB führt in der Ligaliste nur die nächsten und letzten Spiele.
  const [single, setSingle] = useState<SportsMatch | null | undefined>(undefined);
  const lookup = competition.source === "TheSportsDB" && plan.state !== "loading" && !listed;
  useEffect(() => {
    if (!lookup) return;
    let active = true;
    void loadSportsDbMatch(matchId, competition).then((match) => {
      if (active) setSingle(match ?? null);
    });
    return () => {
      active = false;
    };
  }, [lookup, matchId, competition]);

  const match = listed ?? single;
  if (match)
    return (
      <MatchDetails
        match={match}
        matches={plan.value}
        competition={competition}
        tableId={planId}
        confirmedAt={plan.confirmedAt}
        partial={plan.partial}
      />
    );
  if (plan.state === "loading" || (lookup && single === undefined))
    return (
      <div className="alo-sports-loading">
        <span aria-hidden="true" />
        <p role="status">Spieldetails werden geladen …</p>
      </div>
    );
  return plan.state === "failed" || plan.partial ? (
    <MatchMissing
      text="Prüfe deine Verbindung und versuche es noch einmal."
      onRetry={() => void loadSportsMatches(planId, true)}
    />
  ) : (
    <MatchMissing
      text={`${competition.source} führt dieses Spiel nicht unter ${competition.name}.`}
    />
  );
}

function MatchDetails({
  match,
  matches,
  competition,
  tableId,
  confirmedAt,
  partial,
}: {
  match: SportsMatch;
  matches: SportsMatch[];
  competition: SportsCompetition;
  tableId: string;
  confirmedAt: number | null;
  partial: boolean;
}) {
  const { favorites, userId, epoch, toggleFavorite, favoriteMessage } =
    useAccountFootballFavorites();
  const table = useSportsTable(competition.hasTable ? tableId : undefined);
  const [statistics, setStatistics] = useState<MatchStatisticsSnapshot>();
  const today = sportsDayKey(new Date())!;
  const meetings = sportsMeetings(matches, match);
  const form = (["home", "away"] as const).map((side) => ({
    side,
    team: match[side],
    entries: sportsTeamForm(matches, match[side], match),
  }));
  const source: MatchBriefingSource = { source: competition.source, confirmedAt, partial };
  // Auch in Pokal und Länderspielen: Eine Tabelle, in der die Teams fehlen, hilft hier nicht.
  const inTable = table.value.some((row) => row.name === match.home || row.name === match.away);

  return (
    <>
      {favoriteMessage && (
        <p role="status" className="alo-sports-note">
          {favoriteMessage}
        </p>
      )}
      <Scoreboard match={match} favorites={favorites} onToggleFavorite={toggleFavorite} />
      <Tabs defaultValue="fakten">
        <TabsList className="alo-sports-tabs" aria-label="Spieldetails">
          <TabsTrigger value="fakten">Fakten</TabsTrigger>
          <TabsTrigger value="statistik">Statistik</TabsTrigger>
          {inTable && <TabsTrigger value="tabelle">Tabelle</TabsTrigger>}
        </TabsList>
        <TabsContent value="fakten" className="alo-sports-tab">
          <Events match={match} />
          <MatchInfo match={match} competition={competition} />
          {competition.source === "OpenLigaDB" && form.some((team) => team.entries.length > 0) && (
            <section className="alo-sports-card alo-sports-formcard" aria-labelledby="form-title">
              <header>
                <h2 id="form-title">
                  <span>
                    <span>Form</span>
                    <small>Letzte Spiele in diesem Wettbewerb</small>
                  </span>
                </h2>
              </header>
              <div>
                {form.map(({ side, team, entries }) => (
                  <p key={side} data-side={side}>
                    <span className="sr-only">{team}: </span>
                    <SportsForm entries={entries} />
                  </p>
                ))}
              </div>
            </section>
          )}
          {meetings.length > 0 && (
            <SportsMatchCard
              title="Direkter Vergleich"
              meta={competition.source === "OpenLigaDB" ? "Diese Saison" : "Geladene Spiele"}
              matches={meetings}
              day={today}
              collapsible={false}
            />
          )}
          <MiraMatchCard
            key={matchBriefingSnapshotKey(`${competition.id}:${epoch}`, match, source, statistics)}
            account={{ userId, epoch }}
            competitionName={competition.name}
            match={match}
            source={source}
            statistics={statistics}
          />
        </TabsContent>
        <TabsContent value="statistik" className="alo-sports-tab">
          <MatchStatistics match={match} snapshot={statistics} onLoaded={setStatistics} />
        </TabsContent>
        {inTable && (
          <TabsContent value="tabelle" className="alo-sports-tab">
            <StandingsTable
              competition={competition}
              rows={table.value}
              matches={matches}
              favorites={favorites}
              onToggleFavorite={toggleFavorite}
              highlight={[match.home, match.away]}
            />
          </TabsContent>
        )}
      </Tabs>
      <SportsSources>
        {competition.source === "OpenLigaDB" && (
          <p>Aufstellungen, Ballbesitz und Schüsse gibt es bei OpenLigaDB nicht.</p>
        )}
      </SportsSources>
    </>
  );
}

function Scoreboard({
  match,
  favorites,
  onToggleFavorite,
}: {
  match: SportsMatch;
  favorites: string[];
  onToggleFavorite: (team: string) => void;
}) {
  const state = sportsMatchState(match);
  const score = footballScoreSummary(match);
  const today = sportsDayKey(new Date())!;
  const day = sportsDayKey(match.kickOffUtc);
  const played = state.tone === "live" || state.tone === "done";
  const scorers = match.scorers ?? [];
  return (
    <section className="alo-sports-card alo-sports-scoreboard" aria-labelledby="scoreboard-title">
      <h2 id="scoreboard-title" className="sr-only">
        {match.home} gegen {match.away}
      </h2>
      <div className="alo-sports-scoreboard-teams">
        {(["home", "away"] as const).map((side) => (
          <div key={side} data-side={side}>
            <TeamBadge
              team={match[side]}
              icon={side === "home" ? match.homeIcon : match.awayIcon}
              size={48}
            />
            <p>{match[side]}</p>
            <FavoriteStar team={match[side]} favorites={favorites} onToggle={onToggleFavorite} />
          </div>
        ))}
        <div data-side="middle">
          {played ? (
            <strong>{score.score}</strong>
          ) : (
            <strong>
              <time dateTime={match.kickOffUtc ?? undefined}>
                {sportsKickoffTime(match.kickOffUtc) ?? "offen"}
              </time>
            </strong>
          )}
          <p data-tone={state.tone} title={state.hint}>
            {state.tone === "planned"
              ? day
                ? sportsDayLabel(day, today)
                : "Termin offen"
              : state.long}
          </p>
          {score.missing && <p>Spielstand nicht gemeldet</p>}
          {state.hint && <p>Status nicht bestätigt</p>}
        </div>
      </div>
      {scorers.length > 0 && (
        <div className="alo-sports-scorers">
          {(["home", "away"] as const).map((side) => (
            <ul key={side} data-side={side} aria-label={`Tore ${match[side]}`}>
              {scorers
                .filter((scorer) => scorer.team === side)
                .map((scorer, index) => (
                  <li key={index}>
                    {scorer.name}
                    {scorer.minute !== null && ` ${formatFootballScorerTime(scorer)}`}
                  </li>
                ))}
            </ul>
          ))}
        </div>
      )}
    </section>
  );
}

function Events({ match }: { match: SportsMatch }) {
  const scorers = match.scorers ?? [];
  if (scorers.length === 0)
    return match.finished && (match.homeGoals ?? 0) + (match.awayGoals ?? 0) > 0 ? (
      <p className="alo-sports-note">Für dieses Spiel sind keine Torschützen gemeldet.</p>
    ) : null;
  return (
    <section className="alo-sports-card alo-sports-events" aria-labelledby="events-title">
      <header>
        <h2 id="events-title">
          <span>
            <span>Tore</span>
          </span>
        </h2>
      </header>
      <ol>
        {scorers.map((scorer, index) => (
          <li key={index} data-side={scorer.team}>
            <span>
              {scorer.minute === null ? (
                <span title="Zeit nicht verfügbar">–</span>
              ) : (
                formatFootballScorerTime(scorer)
              )}
            </span>
            <span>
              {formatFootballScorer(scorer, false)}
              {scorer.scoreHome !== null && scorer.scoreAway !== null && (
                <b>
                  {scorer.scoreHome} : {scorer.scoreAway}
                </b>
              )}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function MatchInfo({
  match,
  competition,
}: {
  match: FootballMatch;
  competition: SportsCompetition;
}) {
  const facts: [string, string | null | undefined][] = [
    ["Anstoß", formatKickOff(match.kickOffUtc, undefined, true)],
    [
      "Spieltag",
      match.groupOrder > 0 ? match.groupName : match.round ? `${match.round}. Runde` : null,
    ],
    ["Halbzeit", match.halfTime && `${match.halfTime.home} : ${match.halfTime.away}`],
    ["Stadion", match.venue],
    ["Quelle", competition.source],
  ];
  return (
    <section className="alo-sports-card alo-sports-facts" aria-label="Zum Spiel">
      <dl>
        {facts.map(
          ([label, value]) =>
            value && (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
    </section>
  );
}
