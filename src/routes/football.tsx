import "@/studio-details.css";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, RefreshCw, Star, Trophy } from "lucide-react";
import { AloHomeLink } from "@/components/AloHomeLink";
import { StandaloneAppShell } from "@/components/StandaloneAppShell";
import {
  FOOTBALL_OPENLIGADB_COMPETITIONS,
  currentFootballSeason,
  footballApiUrl,
  footballCompetitionById,
  footballCompetitionMatchPath,
  footballCompetitionTablePath,
  FOOTBALL_FETCH_TIMEOUT_MS,
  footballMatchProgress,
  footballScoreSummary,
  footballTableZone,
  footballTableZoneLabel,
  formatFootballScorer,
  formatKickOff,
  isClickableFootballMatch,
  parseFootballMatches,
  parseFootballTable,
  type FootballCompetition,
  type FootballMatch,
  type FootballMatchScorer,
  type FootballTableZone,
  type FootballTableRow,
} from "@/lib/football";
import { isFavoriteTeam } from "@/lib/football-favorites";
import { useAccountFootballFavorites } from "@/hooks/useAccountFootballFavorites";

export const Route = createFileRoute("/football")({
  ssr: false,
  head: () => ({
    links: [
      { rel: "preconnect", href: "https://api.openligadb.de" },
      { rel: "dns-prefetch", href: "https://api.openligadb.de" },
    ],
    meta: [
      { title: "Alo Fußball" },
      {
        name: "description",
        content:
          "Bundesliga, 2. Bundesliga, 3. Liga, DFB-Pokal, Champions League, Europa League, Conference League, Premier League und die deutsche Nationalmannschaft — mit Ergebnissen, Ansetzungen, Tabellen und Lieblingsteams.",
      },
    ],
  }),
  component: FootballPage,
});

const FIRST_MATCHDAY = 1;
/** Auto-Refresh nur solange der Tab sichtbar ist — OpenLigaDB hat kein Live-Tracking. */
const FOOTBALL_REFRESH_INTERVAL_MS = 60_000;

const PROGRESS_PILL: Record<string, { label: string; className: string; title: string }> = {
  finished: {
    label: "Beendet",
    className: "bg-emerald-500/15 text-emerald-300",
    title: "Von OpenLigaDB als beendet gemeldet.",
  },
  running: {
    label: "Läuft",
    className: "bg-amber-500/15 text-amber-300",
    title: "Von der Quelle als laufend gemeldet.",
  },
  open: {
    label: "Offen",
    className: "bg-muted text-muted-foreground",
    title: "Anstoßzeit verstrichen; Status nicht bestätigt. OpenLigaDB meldet kein Live-Tracking.",
  },
  postponed: {
    label: "Verschoben",
    className: "bg-muted text-muted-foreground",
    title: "Von der Quelle als verschoben gemeldet.",
  },
  cancelled: {
    label: "Abgesagt",
    className: "bg-muted text-muted-foreground",
    title: "Von der Quelle als abgesagt gemeldet.",
  },
  suspended: {
    label: "Unterbrochen",
    className: "bg-muted text-muted-foreground",
    title: "Von der Quelle als unterbrochen gemeldet.",
  },
  scheduled: {
    label: "Angesetzt",
    className: "bg-primary/10 text-primary",
    title: "Termin geplant oder noch offen.",
  },
};

type CompetitionDatasetMatches = {
  label: string;
  shortcut: string;
  season: number;
  matches: FootballMatch[];
};

function matchDetailHref(
  dataset: CompetitionDatasetMatches | undefined,
  match: FootballMatch,
): string | undefined {
  if (!dataset) return undefined;
  // Unvollständige Spiele (fehlende ID/Teams) bekommen bewusst keinen Link —
  // sonst entstehen tote URLs wie /match/undefined.
  if (!isClickableFootballMatch(match)) return undefined;
  return `/match/${match.id}?comp=${dataset.shortcut}&season=${dataset.season}`;
}

function MatchScorers({ match }: { match: FootballMatch }) {
  const scorers = match.scorers ?? [];
  if (!match.finished || scorers.length === 0) return null;
  const timed = scorers.filter((scorer) => scorer.minute !== null);
  const homeScorers = timed.filter((scorer) => scorer.team === "home");
  const awayScorers = timed.filter((scorer) => scorer.team === "away");
  const unknownTeam = timed.filter((scorer) => scorer.team === "unknown");
  const unknownTime = scorers.filter((scorer) => scorer.minute === null);
  const column = (entries: FootballMatchScorer[], align: "right" | "left", includeTime = true) => (
    <div className={align === "right" ? "text-right" : "text-left"}>
      {entries.map((scorer, index) => (
        <p key={`${scorer.name}-${scorer.minute ?? "x"}-${index}`} className="break-words">
          {formatFootballScorer(scorer, includeTime)}
        </p>
      ))}
    </div>
  );
  // Einklappbar: Auf schmalen Displays dominieren die Torschützen sonst die Karte.
  return (
    <details className="mt-2 rounded-lg bg-muted/40 px-2.5 py-1.5">
      <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        Torschützen ({scorers.length})
      </summary>
      <div className="mt-1.5 grid grid-cols-2 gap-2 text-xs leading-4 text-muted-foreground">
        <div className="min-w-0">
          <p className="text-right font-medium">Heim</p>
          {column(homeScorers, "right")}
        </div>
        <div className="min-w-0">
          <p className="font-medium">Auswärts</p>
          {column(awayScorers, "left")}
        </div>
      </div>
      {unknownTeam.length > 0 && (
        <div className="mt-2 text-xs">
          <p>Weitere Tore</p>
          {column(unknownTeam, "left")}
        </div>
      )}
      {unknownTime.length > 0 && (
        <div className="mt-2 text-xs">
          <p>Zeit nicht verfügbar</p>
          {column(unknownTime, "left", false)}
        </div>
      )}
    </details>
  );
}

function FavoriteTeamButton({
  team,
  favorites,
  onToggleFavorite,
}: {
  team: string;
  favorites: string[];
  onToggleFavorite: (team: string) => void;
}) {
  const active = isFavoriteTeam(favorites, team);
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={
        active ? `${team} aus Lieblingsteams entfernen` : `${team} als Lieblingsteam merken`
      }
      onClick={() => onToggleFavorite(team)}
      className="shrink-0 rounded-full p-1 text-muted-foreground transition hover:text-amber-400"
    >
      <Star
        className={`h-4 w-4 ${active ? "fill-amber-400 text-amber-400" : ""}`}
        aria-hidden="true"
      />
    </button>
  );
}

function MatchCard({
  match,
  favorites,
  onToggleFavorite,
  detailHref,
}: {
  match: FootballMatch;
  favorites: string[];
  onToggleFavorite: (team: string) => void;
  detailHref?: string;
}) {
  const score = footballScoreSummary(match);
  const cardBody = (
    <article className="rounded-2xl border border-border/70 bg-card/70 px-4 py-3">
      {/* Teams und Spielstand zuerst — Meta-Angaben ruhig darunter. */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="flex min-w-0 items-center justify-end gap-1">
          <p className="min-w-0 break-words text-right text-sm font-semibold leading-tight">
            {match.home}
          </p>
          <FavoriteTeamButton
            team={match.home}
            favorites={favorites}
            onToggleFavorite={onToggleFavorite}
          />
        </div>
        <div className="shrink-0 text-center">
          <p className="text-[10px] text-muted-foreground">{score.label}</p>
          <p className="rounded-lg bg-muted/60 px-2.5 py-1 text-lg font-bold tabular-nums">
            {score.score}
          </p>
        </div>
        <div className="flex min-w-0 items-center gap-1">
          <FavoriteTeamButton
            team={match.away}
            favorites={favorites}
            onToggleFavorite={onToggleFavorite}
          />
          <p className="min-w-0 break-words text-left text-sm font-semibold leading-tight">
            {match.away}
          </p>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="alo-tabular" title={formatKickOff(match.kickOffUtc, undefined, true)}>
          {formatKickOff(match.kickOffUtc)}
        </span>
        <span className="flex items-center gap-2">
          {match.groupName && <span>{match.groupName}</span>}
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
              PROGRESS_PILL[footballMatchProgress(match)]?.className ?? "bg-primary/10 text-primary"
            }`}
            title={PROGRESS_PILL[footballMatchProgress(match)]?.title}
          >
            {PROGRESS_PILL[footballMatchProgress(match)]?.label ??
              (match.finished ? "Beendet" : "Angesetzt")}
          </span>
        </span>
      </div>
      {score.missing && (
        <p className="mt-2 text-center text-xs text-muted-foreground">Spielstand nicht gemeldet</p>
      )}
      {score.outcome && <p className="mt-2 text-center text-xs font-medium">{score.outcome}</p>}
      {match.halfTime && (
        <p className="mt-1 text-center text-xs text-muted-foreground">
          Halbzeit: {match.halfTime.home} : {match.halfTime.away}
        </p>
      )}
      <MatchScorers match={match} />
    </article>
  );
  if (!detailHref) return cardBody;
  return (
    <Link
      to={detailHref as never}
      aria-label={`Spieldetails: ${match.home} gegen ${match.away}`}
      className="block rounded-2xl transition hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-primary"
    >
      {cardBody}
    </Link>
  );
}

const ZONE_STYLES: Record<string, string> = {
  cl: "text-emerald-400",
  el: "text-sky-400",
  ko: "text-violet-400",
  relegation: "text-amber-400",
  down: "text-red-400",
};

function FootballTable({
  competition,
  table,
  season,
}: {
  competition: FootballCompetition;
  table: FootballTableRow[];
  season: number;
}) {
  const zones = useMemo(() => {
    const used = new Set<FootballTableZone>();
    for (const row of table) {
      const zone = footballTableZone(competition.id, row.position);
      if (zone) used.add(zone);
    }
    return [...used];
  }, [competition.id, table]);
  return (
    <section
      className="overflow-hidden rounded-2xl border border-border/70 bg-card/70"
      aria-labelledby="football-table-title"
    >
      <div className="flex items-center justify-between px-4 pt-4 sm:px-5">
        <h2 id="football-table-title" className="flex items-center gap-2 font-bold">
          <Trophy className="h-5 w-5 text-amber-400" />
          Tabelle
        </h2>
        <span className="text-xs text-muted-foreground">Saison {season}</span>
      </div>
      <div
        role="region"
        aria-labelledby="football-table-title"
        tabIndex={0}
        className="overflow-x-auto px-2 pb-3 pt-2"
      >
        <table className="w-full min-w-[480px] text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="px-2 py-2 font-semibold">
                Pos
              </th>
              <th scope="col" className="px-2 py-2 font-semibold">
                Verein
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                Sp
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                Tore
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                Pkt
              </th>
            </tr>
          </thead>
          <tbody>
            {table.map((row) => {
              const zone = footballTableZone(competition.id, row.position);
              const zoneClass = zone ? ZONE_STYLES[zone] : "text-muted-foreground";
              return (
                <tr key={row.name} className="border-t border-border/50">
                  <td className={`px-2 py-2 font-semibold tabular-nums ${zoneClass}`}>
                    {row.position}
                  </td>
                  <td className="px-2 py-2 font-medium">{row.name}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{row.matches}</td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {row.goals}:{row.opponentGoals}
                  </td>
                  <td className="px-2 py-2 text-right font-bold tabular-nums">{row.points}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {table.length === 0 && (
          <p className="px-3 pb-3 text-sm text-muted-foreground">Keine Tabellendaten verfügbar.</p>
        )}
        {zones.length > 0 && (
          <p className="px-3 pb-2 pt-1 text-xs text-muted-foreground">
            {zones
              .map((zone) => footballTableZoneLabel(zone))
              .filter(Boolean)
              .join(" · ")}{" "}
            — Farben zur Orientierung an den üblichen Wettbewerbsregeln.
          </p>
        )}
      </div>
    </section>
  );
}

function FootballPage() {
  const season = currentFootballSeason();
  const [competitionId, setCompetitionId] = useState("bl1");
  const competition = footballCompetitionById(competitionId) ?? FOOTBALL_OPENLIGADB_COMPETITIONS[0];
  const [groupOrder, setGroupOrder] = useState<number | null>(null);
  const [table, setTable] = useState<FootballTableRow[]>([]);
  const [datasetMatches, setDatasetMatches] = useState<CompetitionDatasetMatches[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { favorites, toggleFavorite, favoriteMessage } = useAccountFootballFavorites();
  const [refreshNonce, setRefreshNonce] = useState(0);

  // Auto-Refresh alle 60 s — aber NUR wenn der Tab sichtbar ist (kein Hintergrund-Polling).
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setRefreshNonce((nonce) => nonce + 1);
    }, FOOTBALL_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, []);

  const renderCard = (dataset?: CompetitionDatasetMatches) => (match: FootballMatch) => (
    <MatchCard
      match={match}
      favorites={favorites}
      onToggleFavorite={toggleFavorite}
      detailHref={matchDetailHref(dataset, match)}
    />
  );
  // Unvollständige Spiele („Termin offen“ ohne Teams/ID) erscheinen bewusst
  // nicht als Karten — ehrlich leer statt klickbar ins Leere.
  const renderClickableCards =
    (dataset?: CompetitionDatasetMatches) => (matches: FootballMatch[]) =>
      matches.filter(isClickableFootballMatch).map(renderCard(dataset));

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setTable([]);
    setDatasetMatches([]);
    const resolvedSeasons = competition.datasets.map((dataset) =>
      dataset.season === "auto" ? season : dataset.season,
    );
    // Gegen den „Ladehang“: Ein Fetch, das auf Mobilfunk nie antwortet, blockierte
    // vorher Promise.all für immer. Der Timeout löst stattdessen ein ehrliches
    // „nicht erreichbar“ aus; zusätzlich fängt das `.catch` Parse-Fehler ab.
    const fetchJson = (url: string) =>
      Promise.race([
        fetch(url)
          .then((response) => (response.ok ? response.json() : null))
          .catch(() => null),
        new Promise((resolve) => window.setTimeout(() => resolve(null), FOOTBALL_FETCH_TIMEOUT_MS)),
      ]);
    const matchRequests = competition.datasets.map((dataset, index) =>
      fetchJson(
        footballApiUrl(footballCompetitionMatchPath(dataset.shortcut, resolvedSeasons[index])),
      ),
    );
    const tableRequest =
      competition.hasTable && competition.datasets.length === 1
        ? fetchJson(
            footballApiUrl(
              footballCompetitionTablePath(competition.datasets[0].shortcut, resolvedSeasons[0]),
            ),
          )
        : Promise.resolve(null);
    void Promise.all([...matchRequests, tableRequest])
      .then((values) => {
        if (!active) return;
        const tableValue = values[values.length - 1];
        const matchValues = values.slice(0, -1);
        const parsedTable = parseFootballTable(tableValue);
        const parsedDatasets = competition.datasets.map((dataset, index) => ({
          label: dataset.label,
          shortcut: dataset.shortcut,
          season: resolvedSeasons[index],
          matches: parseFootballMatches(matchValues[index]),
        }));
        setTable(parsedTable);
        setDatasetMatches(parsedDatasets);
        const totalMatches = parsedDatasets.reduce((sum, entry) => sum + entry.matches.length, 0);
        if (parsedTable.length === 0 && totalMatches === 0) {
          setError(
            `Die ${competition.label}-Daten sind gerade nicht erreichbar. Bitte versuche es später erneut.`,
          );
        }
        setLoading(false);
      })
      .catch(() => {
        // Parse- oder Race-Fehler durfen den Ladezustand nie einfrieren.
        if (!active) return;
        setTable([]);
        setDatasetMatches([]);
        setError(
          `Die ${competition.label}-Daten konnten nicht geladen werden. Bitte versuche es spaeter erneut.`,
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [competition, season, refreshNonce]);

  const selectCompetition = (id: string) => {
    if (id === competitionId) return;
    setCompetitionId(id);
    setGroupOrder(null);
  };

  const nationalView = competition.datasets.length > 1;
  const linearMatchday = competition.maxMatchday !== null && !nationalView;
  const allMatches = datasetMatches[0]?.matches ?? [];
  const activeGroup = groupOrder ?? allMatches[0]?.groupOrder ?? null;
  const matchdayLabel =
    linearMatchday && allMatches.length > 0
      ? (allMatches.find((match) => match.groupOrder === activeGroup)?.groupName ??
        (activeGroup ? `${activeGroup}. Spieltag` : ""))
      : "";
  const stepMatchday = (delta: number) => {
    const max = competition.maxMatchday ?? FIRST_MATCHDAY;
    const base = activeGroup ?? FIRST_MATCHDAY;
    const next = Math.min(max, Math.max(FIRST_MATCHDAY, base + delta));
    if (next !== base) setGroupOrder(next);
  };
  const visibleMatches = linearMatchday
    ? allMatches.filter((match) => activeGroup === null || match.groupOrder === activeGroup)
    : allMatches;
  // Favoriten-Suche läuft über ALLE Spieltage/Runden des aktuellen Wettbewerbs.
  const favoriteMatches = useMemo(() => {
    if (favorites.length === 0) return [];
    const seen = new Set<string | number>();
    return datasetMatches
      .flatMap((dataset) => dataset.matches.map((match) => ({ match, dataset })))
      .filter(({ match }) => {
        if (seen.has(match.id)) return false;
        const relevant =
          isFavoriteTeam(favorites, match.home) || isFavoriteTeam(favorites, match.away);
        if (relevant) seen.add(match.id);
        return relevant;
      });
  }, [datasetMatches, favorites]);

  return (
    <StandaloneAppShell>
      <main
        id="alo-hauptinhalt"
        data-alo-menu-surface="true"
        aria-labelledby="football-title"
        data-studio-football=""
        className="alo-site-directory-page relative mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col px-4 pb-12 sm:px-6 lg:max-w-5xl"
      >
        {favoriteMessage && (
          <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
            {favoriteMessage}
          </p>
        )}
        <header className="flex items-start justify-between gap-4 border-b border-border/60 pb-4 pt-5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              ALO SPORTS
            </p>
            <h1
              id="football-title"
              className="mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl"
            >
              Fußball
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">{competition.note}</p>
          </div>
          <AloHomeLink className="shrink-0 border-border/70 bg-card/70 px-3" />
        </header>
        <div
          className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
          role="group"
          aria-label="Wettbewerb wählen"
        >
          {FOOTBALL_OPENLIGADB_COMPETITIONS.map((entry) => {
            const active = entry.id === competitionId;
            return (
              <button
                key={entry.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectCompetition(entry.id)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:border-primary/50"
                }`}
              >
                {entry.label}
              </button>
            );
          })}
        </div>

        {competition.hasTable && (
          <a
            href="#football-tabelle"
            className="self-start text-xs font-semibold text-primary hover:underline"
          >
            Schnell zur Tabelle
          </a>
        )}

        {favorites.length > 0 && (
          <section aria-labelledby="favorites-title" className="mt-2">
            <h2 id="favorites-title" className="flex items-center gap-2 text-lg font-bold">
              <Star className="h-5 w-5 fill-amber-400 text-amber-400" aria-hidden="true" />
              Lieblingsteams
            </h2>
            <p className="text-xs text-muted-foreground">
              Spiele deiner gemerkten Teams im aktuellen Wettbewerb — gemeinsam mit Sports, in
              deinem Konto auf diesem Gerät gespeichert.
            </p>
            {favoriteMatches.length > 0 ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {favoriteMatches
                  .filter(({ match }) => isClickableFootballMatch(match))
                  .map(({ match, dataset }) => renderCard(dataset)(match))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                Keine Spiele deiner Lieblingsteams in diesem Wettbewerb.
              </p>
            )}
          </section>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {error}
          </p>
        )}
        {loading && (
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {competition.label}-Daten werden geladen …
          </p>
        )}

        {linearMatchday && (
          <section aria-labelledby="matchday-title">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id="matchday-title" className="flex items-center gap-2 text-lg font-bold">
                <CalendarDays className="h-5 w-5 text-primary" />
                {matchdayLabel || "Spieltag"}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Fußball-Daten aktualisieren"
                  title="Daten neu von OpenLigaDB laden"
                  disabled={loading}
                  onClick={() => setRefreshNonce((nonce) => nonce + 1)}
                  className="grid h-10 w-10 place-items-center rounded-full border border-border bg-card text-foreground transition hover:border-primary/50 disabled:opacity-40"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Vorheriger Spieltag"
                  disabled={activeGroup === null || activeGroup <= FIRST_MATCHDAY}
                  onClick={() => stepMatchday(-1)}
                  className="grid h-10 w-10 place-items-center rounded-full border border-border bg-card text-foreground transition hover:border-primary/50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Nächster Spieltag"
                  disabled={activeGroup === null || activeGroup >= (competition.maxMatchday ?? 34)}
                  onClick={() => stepMatchday(1)}
                  className="grid h-10 w-10 place-items-center rounded-full border border-border bg-card text-foreground transition hover:border-primary/50 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {renderClickableCards(datasetMatches[0])(visibleMatches)}
            </div>
          </section>
        )}

        {nationalView &&
          datasetMatches.map((dataset) => (
            <section
              key={dataset.label}
              aria-labelledby={`national-${dataset.label}-title`}
              className="mt-6"
            >
              <h2
                id={`national-${dataset.label}-title`}
                className="flex items-center gap-2 text-lg font-bold"
              >
                <CalendarDays className="h-5 w-5 text-primary" />
                {dataset.label}
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {renderClickableCards(dataset)(dataset.matches)}
              </div>
              {dataset.matches.length === 0 && !loading && (
                <p className="mt-3 text-sm text-muted-foreground">
                  Keine Spiele im Datensatz — OpenLigaDB listet hier noch nichts.
                </p>
              )}
            </section>
          ))}

        {!linearMatchday && !nationalView && (
          <section aria-label="Alle Spiele">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {renderClickableCards(datasetMatches[0])(visibleMatches)}
            </div>
            {visibleMatches.length === 0 && !loading && (
              <p className="text-sm text-muted-foreground">
                Keine Spiele im Datensatz — OpenLigaDB listet hier noch nichts.
              </p>
            )}
          </section>
        )}

        {competition.hasTable ? (
          <div id="football-tabelle" className="mt-6 scroll-mt-4">
            <FootballTable competition={competition} table={table} season={season} />
          </div>
        ) : (
          <p className="mt-6 text-xs text-muted-foreground">{competition.note}</p>
        )}
      </main>
    </StandaloneAppShell>
  );
}
