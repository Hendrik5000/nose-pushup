import "@/components/sports/alo-sports.css";
import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { MiraLeagueCard } from "@/components/sports/SportsMira";
import {
  CompetitionMark,
  CompetitionNav,
  SportsMatchCard,
  SportsSources,
} from "@/components/sports/SportsParts";
import { StandingsTable } from "@/components/sports/StandingsTable";
import { StandaloneAppShell } from "@/components/StandaloneAppShell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAccountFootballFavorites } from "@/hooks/useAccountFootballFavorites";
import { summarizeMatchdayGoals } from "@/lib/football";
import {
  sportsCompetition,
  sportsCompetitions,
  type SportsCompetition,
  type SportsMatch,
} from "@/lib/sports-catalog";
import {
  currentSportsRound,
  groupSportsDays,
  sportsDayKey,
  sportsDayLabel,
  sportsRounds,
} from "@/lib/sports-days";
import { sportsRefreshLabel } from "@/lib/sports-refresh-status";
import {
  loadSportsMatches,
  loadSportsTable,
  useSportsAutoRefresh,
  useSportsMatches,
  useSportsTable,
} from "@/lib/sports-store";

type FootballSearch = { liga?: string; ansicht?: "spiele" };

export const Route = createFileRoute("/football")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): FootballSearch => {
    const competition =
      typeof search.liga === "string" ? sportsCompetition(search.liga) : undefined;
    return {
      ...(competition ? { liga: competition.id } : {}),
      ...(search.ansicht === "spiele" ? { ansicht: "spiele" as const } : {}),
    };
  },
  head: () => ({
    links: [
      { rel: "preconnect", href: "https://api.openligadb.de" },
      { rel: "dns-prefetch", href: "https://api.openligadb.de" },
    ],
    meta: [
      { title: "Alo Sports — Ligen" },
      { name: "description", content: "Spieltage & Tabelle für zwölf Fußballwettbewerbe." },
    ],
  }),
  component: FootballPage,
});

function FootballPage() {
  const { liga, ansicht } = Route.useSearch();
  const navigate = useNavigate({ from: "/football" });
  const competitions = useMemo(() => sportsCompetitions(), []);
  const competition = competitions.find((entry) => entry.id === liga) ?? competitions[0];
  const plan = useSportsMatches([competition.id]).get(competition.id)!;
  const table = useSportsTable(competition.hasTable ? competition.id : undefined);
  useSportsAutoRefresh([competition.id]);
  const { favorites, userId, epoch, toggleFavorite, favoriteMessage } =
    useAccountFootballFavorites();

  const view = competition.hasTable && ansicht !== "spiele" ? "tabelle" : "spiele";
  const loading = plan.state === "loading" || (competition.hasTable && table.state === "loading");
  const partial = plan.partial || table.partial;
  const season = competition.datasets[0].season;
  const confirmed = [plan.confirmedAt, competition.hasTable ? table.confirmedAt : null].filter(
    (at) => at !== null,
  );
  const refresh = () => {
    void loadSportsMatches(competition.id, true);
    void loadSportsTable(competition.id, true);
  };

  return (
    <StandaloneAppShell>
      <main
        data-alo-menu-surface="true"
        aria-labelledby="football-title"
        className="alo-sports min-h-[100dvh]"
      >
        <AppPageHeader
          titleId="football-title"
          title={
            <span className="alo-sports-title">
              <CompetitionMark competition={competition} />
              {competition.name}
            </span>
          }
          subtitle={
            competition.datasets.length > 1
              ? competition.area
              : `${competition.area} · Saison ${season}/${String(season + 1).slice(2)}`
          }
          actions={
            <button
              type="button"
              className="alo-page-header-button"
              aria-label="Fußball-Daten aktualisieren"
              disabled={loading}
              onClick={refresh}
            >
              <RefreshCw aria-hidden="true" />
            </button>
          }
        />
        <div className="alo-sports-columns">
          <CompetitionNav competitions={competitions} current={competition.id} title="Ligen" />
          <div className="alo-sports-content" key={competition.id}>
            {favoriteMessage && (
              <p role="status" className="alo-sports-note">
                {favoriteMessage}
              </p>
            )}
            <Tabs
              value={view}
              onValueChange={(next) =>
                void navigate({
                  search: {
                    liga: competition.id,
                    ...(next === "spiele" ? { ansicht: "spiele" as const } : {}),
                  },
                  replace: true,
                })
              }
            >
              {competition.hasTable && (
                <TabsList className="alo-sports-tabs" aria-label="Spieltage & Tabelle">
                  <TabsTrigger value="tabelle">Tabelle</TabsTrigger>
                  <TabsTrigger value="spiele">Spiele</TabsTrigger>
                </TabsList>
              )}
              <TabsContent value="tabelle" className="alo-sports-tab">
                {table.state === "loading" ? (
                  <SportsLoading name={competition.name} />
                ) : table.state === "failed" ? (
                  <SportsUnavailable name={competition.name} onRetry={refresh} />
                ) : (
                  <StandingsTable
                    competition={competition}
                    rows={table.value}
                    matches={plan.value}
                    favorites={favorites}
                    onToggleFavorite={toggleFavorite}
                    highlight={favorites}
                  />
                )}
              </TabsContent>
              <TabsContent value="spiele" className="alo-sports-tab">
                {plan.state === "loading" ? (
                  <SportsLoading name={competition.name} />
                ) : plan.state === "failed" ? (
                  <SportsUnavailable name={competition.name} onRetry={refresh} />
                ) : (
                  <Matchdays
                    competition={competition}
                    matches={plan.value}
                    partial={plan.partial}
                  />
                )}
              </TabsContent>
            </Tabs>
            {!loading && plan.value.length > 0 && (
              <MiraLeagueCard
                key={`${competition.id}:${plan.confirmedAt}:${epoch}`}
                account={{ userId, epoch }}
                competitionName={competition.name}
                table={table.value}
                matches={plan.value}
              />
            )}
            <SportsSources>
              <p role="status">
                {sportsRefreshLabel(
                  confirmed.length > 0
                    ? { key: competition.id, confirmedAt: Math.min(...confirmed) }
                    : undefined,
                  !partial,
                  loading,
                )}
              </p>
            </SportsSources>
          </div>
        </div>
      </main>
    </StandaloneAppShell>
  );
}

function SportsLoading({ name }: { name: string }) {
  return (
    <div className="alo-sports-loading">
      <span aria-hidden="true" />
      <p role="status">{name} wird geladen …</p>
    </div>
  );
}

function SportsUnavailable({ name, onRetry }: { name: string; onRetry: () => void }) {
  return (
    <div className="alo-sports-empty">
      <h2>{name} ist gerade nicht erreichbar</h2>
      <p role="alert">Prüfe deine Verbindung und versuche es noch einmal.</p>
      <p>
        <button type="button" className="alo-sports-button" onClick={onRetry}>
          Erneut versuchen
        </button>
      </p>
    </div>
  );
}

function Matchdays({
  competition,
  matches,
  partial,
}: {
  competition: SportsCompetition;
  matches: SportsMatch[];
  partial: boolean;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const today = sportsDayKey(new Date())!;
  const rounds = useMemo(() => sportsRounds(matches), [matches]);
  const found = rounds.findIndex((round) => round.key === chosen);
  const index = found >= 0 ? found : currentSportsRound(rounds);
  const round = rounds[index];
  if (!round)
    return (
      <p className="alo-sports-note">
        {competition.source} hat für {competition.name} noch keine Spiele eingetragen.
      </p>
    );
  const finished = round.matches.filter((match) => match.finished).length;
  const goals = summarizeMatchdayGoals(round.matches, partial);
  return (
    <>
      <div className="alo-sports-round">
        <button
          type="button"
          aria-label="Vorheriger Spieltag"
          disabled={index === 0}
          onClick={() => setChosen(rounds[index - 1].key)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <h2 aria-live="polite">
          {round.label}
          <small>
            {finished} von {round.matches.length} beendet
            {goals.goals !== null &&
              ` · ${goals.incomplete ? "mindestens " : ""}${goals.goals} ${goals.goals === 1 ? "Tor" : "Tore"}`}
          </small>
        </h2>
        <button
          type="button"
          aria-label="Nächster Spieltag"
          disabled={index === rounds.length - 1}
          onClick={() => setChosen(rounds[index + 1].key)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
      {groupSportsDays(round.matches).map(({ day, matches: entries }) => (
        <SportsMatchCard
          key={day ?? "offen"}
          title={day ? sportsDayLabel(day, today, true) : "Termin offen"}
          matches={entries}
          day={day ?? undefined}
          collapsible={false}
        />
      ))}
    </>
  );
}
