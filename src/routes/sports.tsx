import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Activity, ArrowUpRight, CircleDot, Flame, Sparkles, Star, Trophy, X } from "lucide-react";
import { AloHomeLink } from "@/components/AloHomeLink";
import { StandaloneAppShell } from "@/components/StandaloneAppShell";
import {
  FOOTBALL_FETCH_TIMEOUT_MS,
  FOOTBALL_LEAGUES,
  NATIONAL_TEAM_ID,
  currentFootballSeason,
  footballApiUrl,
  footballMatchesPath,
  footballTablePath,
  footballTableZone,
  footballTableZoneLabel,
  formatKickOff,
  isClickableFootballMatch,
  isLiveStatus,
  matchStatusLabel,
  nationalApiUrl,
  parseFootballMatches,
  parseFootballTable,
  parseNationalEvents,
  parseSportsDbTable,
  sportsDbLeagueEventsPath,
  sportsDbLeagueResultsPath,
  sportsDbSeason,
  sportsDbTablePath,
  type FootballLeague,
  type FootballMatch,
  type FootballTableRow,
  type FootballTableZone,
} from "@/lib/football";
import { loadFavoriteTeams, toggleFavoriteTeam } from "@/lib/favorite-teams";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { classifyTask, loadProviders, selectProvider, toPayload } from "@/lib/ai-providers";
import { superAiChat } from "@/lib/super-ai.functions";
import { recordMiraUsage } from "@/lib/mira-usage";
import {
  MIRA_SPORTS_BRIEFING_SYSTEM,
  buildSportsBriefingContext,
  buildSportsBriefingPrompt,
  cleanSportsBriefingText,
} from "@/lib/mira-sports-briefing";

export const Route = createFileRoute("/sports")({
  ssr: false,
  head: () => ({
    links: [
      { rel: "preconnect", href: "https://api.openligadb.de" },
      { rel: "preconnect", href: "https://www.thesportsdb.com" },
      { rel: "dns-prefetch", href: "https://api.openligadb.de" },
      { rel: "dns-prefetch", href: "https://www.thesportsdb.com" },
    ],
    meta: [
      { title: "Alo Sports" },
      {
        name: "description",
        content: "Spieltag, Tabelle und persönliche Sportstatistiken.",
      },
    ],
  }),
  component: SportsPage,
});

function latestMatchday(matches: FootballMatch[]): number {
  const open = matches.find((match) => !match.finished);
  if (open) return open.groupOrder;
  return matches.reduce((max, match) => Math.max(max, match.groupOrder), 0);
}

function nextMatches(matches: FootballMatch[], matchday: number, limit = 3): FootballMatch[] {
  const now = Date.now();
  const upcoming = matches.filter((match) => match.groupOrder === matchday && !match.finished);
  const pool = upcoming.length > 0 ? upcoming : matches.filter((match) => !match.finished);
  return pool
    .filter((match) => !match.kickOffUtc || new Date(match.kickOffUtc).getTime() >= now)
    .slice(0, limit);
}

function lastFinishedMatch(matches: FootballMatch[], matchday: number): FootballMatch | null {
  const finished = matches.filter((match) => match.groupOrder === matchday && match.finished);
  if (finished.length === 0) return null;
  return finished[finished.length - 1];
}

function isLiveMatch(match: FootballMatch): boolean {
  return !match.finished && isLiveStatus(match.status);
}

function TeamStarButton({
  team,
  favorites,
  onToggleFavorite,
}: {
  team: string;
  favorites: string[];
  onToggleFavorite: (team: string) => void;
}) {
  const active = favorites.includes(team);
  return (
    <button
      type="button"
      onClick={() => onToggleFavorite(team)}
      aria-pressed={active}
      aria-label={
        active ? `${team} aus Lieblingsteams entfernen` : `${team} als Lieblingsteam merken`
      }
      className="shrink-0 rounded-full p-1 text-muted-foreground transition hover:text-amber-400"
    >
      <Star
        className={`h-4 w-4 ${active ? "fill-amber-400 text-amber-400" : ""}`}
        aria-hidden="true"
      />
    </button>
  );
}

const ZONE_TEXT_STYLES: Record<string, string> = {
  cl: "text-emerald-400",
  el: "text-sky-400",
  ko: "text-violet-400",
  relegation: "text-amber-400",
  down: "text-red-400",
};

function MatchRow({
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
  const live = isLiveMatch(match);
  const showScore = match.finished || live;
  const cardClass = `s3-match rounded-xl border px-3 py-2 ${
    live ? "border-emerald-400/50 bg-emerald-400/10" : "border-border/70 bg-card/70"
  }`;
  const content = (
    <>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="flex min-w-0 items-center justify-end gap-1">
          <TeamStarButton
            team={match.home}
            favorites={favorites}
            onToggleFavorite={onToggleFavorite}
          />
          <p className="min-w-0 break-words text-right text-sm font-semibold leading-tight">
            {match.home}
          </p>
        </div>
        <p
          data-score={live ? "live" : showScore ? "final" : "scheduled"}
          className="shrink-0 rounded-md bg-muted/60 px-2 py-0.5 text-sm font-bold tabular-nums"
        >
          {showScore
            ? `${match.homeGoals ?? "–"} : ${match.awayGoals ?? "–"}`
            : formatKickOff(match.kickOffUtc)}
        </p>
        <div className="flex min-w-0 items-center gap-1">
          <p className="min-w-0 break-words text-sm font-semibold leading-tight">{match.away}</p>
          <TeamStarButton
            team={match.away}
            favorites={favorites}
            onToggleFavorite={onToggleFavorite}
          />
        </div>
      </div>
      {(match.status || match.round || match.venue) && (
        <p className="mt-1 text-xs text-muted-foreground">
          {[
            match.status ? matchStatusLabel(match.status) : null,
            match.round ? `Spieltag ${match.round}` : null,
            match.venue,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
    </>
  );
  if (!detailHref) return <div className={cardClass}>{content}</div>;
  return (
    <Link
      to={detailHref as never}
      aria-label={`Spieldetails: ${match.home} gegen ${match.away}`}
      className={`block transition hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-primary ${cardClass}`}
    >
      {content}
    </Link>
  );
}

function SportsPage() {
  const season = currentFootballSeason();
  const dbSeason = sportsDbSeason();
  const [leagueId, setLeagueId] = useState("bl1");
  const [table, setTable] = useState<FootballTableRow[]>([]);
  const [matches, setMatches] = useState<FootballMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const [fazit, setFazit] = useState("");
  const [fazitBusy, setFazitBusy] = useState(false);
  const sendMira = useServerFn(superAiChat);
  const league = FOOTBALL_LEAGUES.find((entry) => entry.id === leagueId) ?? FOOTBALL_LEAGUES[0];

  useEffect(() => {
    setFavorites(loadFavoriteTeams());
  }, []);

  useEffect(() => {
    let alive = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (alive && data.user) setUserId(data.user.id);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const toggleFavorite = useCallback((team: string) => {
    setFavorites((current) => toggleFavoriteTeam(current, team));
  }, []);

  const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const activeLeague =
      FOOTBALL_LEAGUES.find((entry) => entry.id === leagueId) ?? FOOTBALL_LEAGUES[0];
    const isNational = activeLeague.id === "deutschland";
    const isSportsDbLeague = activeLeague.source === "sportsdb" && !isNational;
    // Gegen den „Ladehang“: Ein Fetch, das auf Mobilfunk nie antwortet, blockierte
    // Promise.all für immer — der Timeout löst stattdessen ein ehrliches
    // „nicht erreichbar“ aus (siehe `.catch` unten).
    const fetchJson = (url: string) =>
      Promise.race([
        fetch(url)
          .then((response) => (response.ok ? response.json() : null))
          .catch(() => null),
        new Promise((resolve) => window.setTimeout(() => resolve(null), FOOTBALL_FETCH_TIMEOUT_MS)),
      ]);
    const requests: [Promise<unknown>, Promise<unknown>] = [
      !activeLeague.hasTable
        ? Promise.resolve(null)
        : isSportsDbLeague
          ? fetchJson(nationalApiUrl(sportsDbTablePath(activeLeague.sportsDbId ?? "", dbSeason)))
          : fetchJson(footballApiUrl(footballTablePath(leagueId, season))),
      isNational
        ? Promise.all([
            fetchJson(nationalApiUrl(`eventsnext.php?id=${NATIONAL_TEAM_ID}`)),
            fetchJson(nationalApiUrl(`eventslast.php?id=${NATIONAL_TEAM_ID}`)),
          ]).then(([nextValue, lastValue]) => [
            ...parseNationalEvents(nextValue),
            ...parseNationalEvents(lastValue),
          ])
        : isSportsDbLeague
          ? Promise.all([
              fetchJson(nationalApiUrl(sportsDbLeagueEventsPath(activeLeague.sportsDbId ?? ""))),
              fetchJson(nationalApiUrl(sportsDbLeagueResultsPath(activeLeague.sportsDbId ?? ""))),
            ]).then(([nextValue, lastValue]) => [
              ...parseNationalEvents(nextValue),
              ...parseNationalEvents(lastValue),
            ])
          : fetchJson(footballApiUrl(footballMatchesPath(leagueId, season))),
    ];
    void Promise.all(requests)
      .then(([tableValue, matchValue]) => {
        if (!active) return;
        const parsedTable = isSportsDbLeague
          ? parseSportsDbTable(tableValue)
          : parseFootballTable(tableValue);
        const parsedMatches = Array.isArray(matchValue)
          ? (matchValue as FootballMatch[])
          : parseFootballMatches(matchValue);
        setTable(parsedTable);
        setMatches(parsedMatches);
        if (parsedMatches.length === 0 && (!activeLeague.hasTable || parsedTable.length === 0)) {
          setError(
            activeLeague.source === "openligadb"
              ? "Die Bundesliga-Daten sind gerade nicht erreichbar. Bitte versuche es später erneut."
              : `Für ${activeLeague.name} sind aktuell keine Spiele in TheSportsDB eingetragen.`,
          );
        }
        setLoading(false);
      })
      .catch(() => {
        // Parse- oder Race-Fehler dürfen den Ladezustand nie einfrieren.
        if (!active) return;
        setTable([]);
        setMatches([]);
        setError("Die Sports-Daten konnten nicht geladen werden. Bitte versuche es später erneut.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [season, dbSeason, leagueId, reloadKey]);

  const matchday = latestMatchday(matches);
  const matchdayLabel =
    matches.find((match) => match.groupOrder === matchday)?.groupName ||
    (matchday > 0 && league.id !== "deutschland" ? `${matchday}. Spieltag` : "");
  const liveMatches = matches.filter(isLiveMatch);
  const liveMatch = liveMatches[0] ?? null;
  const highlight = liveMatch ?? lastFinishedMatch(matches, matchday);
  const upcoming = nextMatches(matches, matchday);
  const matchdayMatches = matches.filter((match) => match.groupOrder === matchday);
  const finishedCount = matchdayMatches.filter((match) => match.finished).length;
  const goalsCount = matchdayMatches.reduce(
    (sum, match) => sum + (match.homeGoals ?? 0) + (match.awayGoals ?? 0),
    0,
  );
  const favoriteMatches = matches.filter(
    (match) => favorites.includes(match.home) || favorites.includes(match.away),
  );
  // Detail-Links nur für Wettbewerbe mit OpenLigaDB-Spieldaten — TheSportsDB liefert
  // keine Torschützen oder Halbzeitstände, dafür erfinden wir nichts.
  const isDetailLeague = league.source === "openligadb" && league.id !== "deutschland";
  const detailHrefFor = (match: FootballMatch) =>
    // Unvollständige Spiele (fehlende ID/Teams) bekommen bewusst keinen Link —
    // sonst entstehen tote URLs wie /match/undefined.
    isDetailLeague && isClickableFootballMatch(match)
      ? `/match/${match.id}?comp=${league.id}&season=${season}`
      : undefined;
  const topFiveZones = [
    ...new Set(
      table
        .slice(0, 5)
        .map((row) => footballTableZone(league.id, row.position))
        .filter((zone): zone is FootballTableZone => zone !== null),
    ),
  ];

  const askMiraFazit = async () => {
    if (fazitBusy || loading) return;
    if (!userId) {
      setFazit(
        "Für das Mira-Fazit musst du angemeldet sein und einen KI-Schlüssel in Mira hinterlegt haben.",
      );
      return;
    }
    const context = buildSportsBriefingContext({
      leagueName: league.name,
      table,
      matches,
    });
    if (!context) {
      setFazit("Es sind noch keine Spieldaten geladen. Bitte lade die Seite neu.");
      return;
    }
    const task = classifyTask("Sport-Fazit aus echten Daten zusammenfassen");
    const selection = selectProvider(loadProviders(userId), task);
    if (!selection.provider) {
      setFazit("Kein aktiver KI-Anbieter. Hinterlege einen Schlüssel in Mira.");
      return;
    }
    setFazitBusy(true);
    try {
      const res = await sendMira({
        data: {
          messages: [
            {
              role: "user" as const,
              content: buildSportsBriefingPrompt(league.name, context),
            },
          ],
          provider: toPayload(selection.provider),
          task,
          systemExtra: MIRA_SPORTS_BRIEFING_SYSTEM,
        },
      });
      recordMiraUsage({ userId, provider: res.provider, model: res.model, ok: true });
      const text = cleanSportsBriefingText(res.reply);
      setFazit(text ?? "Mira konnte aus den geladenen Daten gerade kein Fazit bilden.");
    } catch {
      recordMiraUsage({
        userId,
        provider: selection.provider.id,
        model: selection.provider.model,
        ok: false,
      });
      setFazit("Mira-Fazit ist fehlgeschlagen. Bitte versuche es später erneut.");
    } finally {
      setFazitBusy(false);
    }
  };

  return (
    <StandaloneAppShell>
      <main
        id="alo-hauptinhalt"
        data-alo-menu-surface="true"
        aria-labelledby="sports-title"
        className="s3-sports alo-site-directory-page relative mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col gap-4 px-4 pb-12 sm:px-6 lg:max-w-5xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-border/60 pb-4 pt-5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              ALO SPORTS
            </p>
            <h1
              id="sports-title"
              title={league.name}
              className="mt-0.5 truncate text-2xl font-bold tracking-tight sm:text-3xl"
            >
              {league.name}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Saison {season}/{String(season + 1).slice(2)} ·{" "}
              {league.source === "openligadb" ? "live von OpenLigaDB" : "live von TheSportsDB"}
            </p>
          </div>
          <AloHomeLink className="shrink-0 border-border/70 bg-card/70 px-3" />
        </header>

        <nav className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label="Ligaauswahl">
          {FOOTBALL_LEAGUES.map((entry: FootballLeague) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setLeagueId(entry.id)}
              aria-pressed={entry.id === league.id}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${entry.id === league.id ? "bg-primary text-primary-foreground" : "border border-border/70 bg-card/60 text-muted-foreground"}`}
            >
              {entry.name}
            </button>
          ))}
        </nav>

        {error && (
          <p
            role="alert"
            className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        {loading && (
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {league.name}-Daten werden geladen …
          </p>
        )}

        {!loading && !error && (
          <>
            <section
              className="alo-glass-card overflow-hidden rounded-3xl border border-border/70 bg-card/70 p-5 shadow-sm backdrop-blur-sm sm:p-7"
              aria-labelledby="matchday-title"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-primary">
                  <CircleDot className="h-3.5 w-3.5" /> {matchdayLabel || "Bundesliga"}
                </p>
                <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                  {league.name}
                </span>
              </div>
              {highlight ? (
                <>
                  <h2 id="matchday-title" className="mt-5 text-xl font-bold sm:text-2xl">
                    {isDetailLeague ? (
                      <Link
                        to={detailHrefFor(highlight) as never}
                        aria-label={`Spieldetails: ${highlight.home} gegen ${highlight.away}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {highlight.home}{" "}
                        <span className="text-primary">
                          {highlight.homeGoals ?? "–"} : {highlight.awayGoals ?? "–"}
                        </span>{" "}
                        {highlight.away}
                      </Link>
                    ) : (
                      <>
                        {highlight.home}{" "}
                        <span className="text-primary">
                          {highlight.homeGoals ?? "–"} : {highlight.awayGoals ?? "–"}
                        </span>{" "}
                        {highlight.away}
                      </>
                    )}
                  </h2>
                  <p className="mt-2 text-xs uppercase tracking-wide text-muted-foreground">
                    {liveMatch
                      ? `Live · ${matchStatusLabel(liveMatch.status)}`
                      : "Beendet · Letztes Ergebnis"}
                  </p>
                </>
              ) : (
                <h2 id="matchday-title" className="mt-5 text-xl font-bold sm:text-2xl">
                  Noch kein Spiel beendet
                </h2>
              )}
              <div className="mt-5 grid grid-cols-3 gap-3 text-center text-sm text-muted-foreground">
                <div>
                  <strong className="block text-lg text-foreground">
                    {matchdayMatches.length}
                  </strong>
                  Spiele
                </div>
                <div>
                  <strong className="block text-lg text-foreground">
                    {finishedCount}/{matchdayMatches.length}
                  </strong>
                  Beendet
                </div>
                <div>
                  <strong className="block text-lg text-white">{goalsCount}</strong>
                  Tore
                </div>
              </div>
            </section>

            <section aria-labelledby="live-title">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="live-title" className="text-lg font-bold">
                  Live & Aktuell
                </h2>
                <button
                  type="button"
                  onClick={refresh}
                  aria-label="Daten aktualisieren"
                  className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-xs font-semibold text-muted-foreground transition hover:text-foreground"
                >
                  <Activity className="h-3.5 w-3.5" /> Aktualisieren
                </button>
              </div>
              {liveMatches.length === 0 ? (
                <p className="rounded-2xl border border-border/70 bg-card/70 p-4 text-sm text-muted-foreground">
                  Gerade kein Live-Spiel in den geladenen Daten. Der Status wird beim Aktualisieren
                  neu geladen; laufende Spielminuten bietet die Quelle nicht an.
                </p>
              ) : (
                <div className="space-y-2">
                  {liveMatches.map((match) => (
                    <MatchRow
                      key={match.id}
                      match={match}
                      favorites={favorites}
                      onToggleFavorite={toggleFavorite}
                      detailHref={detailHrefFor(match)}
                    />
                  ))}
                </div>
              )}
            </section>

            <section aria-labelledby="upcoming-title">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="upcoming-title" className="text-lg font-bold">
                  Nächste Spiele
                </h2>
                <Activity className="h-5 w-5 text-primary" />
              </div>
              {upcoming.length === 0 ? (
                <p className="rounded-2xl border border-border/70 bg-card/70 p-4 text-sm text-muted-foreground">
                  Keine angesetzten Spiele in den geladenen Daten.
                </p>
              ) : (
                <div className="space-y-2">
                  {upcoming.map((match) => (
                    <MatchRow
                      key={match.id}
                      match={match}
                      favorites={favorites}
                      onToggleFavorite={toggleFavorite}
                      detailHref={detailHrefFor(match)}
                    />
                  ))}
                </div>
              )}
            </section>

            {league.hasTable && (
              <div className="grid gap-4 lg:grid-cols-2">
                <section
                  className="rounded-2xl border border-border/70 bg-card/70 p-5"
                  aria-labelledby="table-title"
                >
                  <div className="flex items-center justify-between">
                    <h2 id="table-title" className="font-bold">
                      Tabelle
                    </h2>
                    <Trophy className="h-5 w-5 text-amber-400" />
                  </div>
                  {table.length === 0 ? (
                    <p className="mt-4 text-sm text-muted-foreground">
                      Keine Tabellendaten verfügbar.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3 text-sm">
                      {table.slice(0, 5).map((row) => {
                        const zone = footballTableZone(league.id, row.position);
                        const zoneClass = zone ? ZONE_TEXT_STYLES[zone] : "text-muted-foreground";
                        return (
                          <div key={row.name} className="flex items-center gap-2">
                            <span className={`w-5 font-semibold tabular-nums ${zoneClass}`}>
                              {row.position}
                            </span>
                            <span className="min-w-0 flex-1 truncate font-medium" title={row.name}>
                              {row.name}
                            </span>
                            <TeamStarButton
                              team={row.name}
                              favorites={favorites}
                              onToggleFavorite={toggleFavorite}
                            />
                            <span className="text-muted-foreground">{row.matches} Sp.</span>
                            <span className="font-bold">{row.points} Pkt.</span>
                          </div>
                        );
                      })}
                      {topFiveZones.length > 0 && (
                        <p className="pt-1 text-xs text-muted-foreground">
                          {topFiveZones
                            .map((zone) => footballTableZoneLabel(zone))
                            .filter(Boolean)
                            .join(" · ")}{" "}
                          — Farben zur Orientierung an den üblichen Wettbewerbsregeln.
                        </p>
                      )}
                    </div>
                  )}
                  {league.id === "bl1" && (
                    <Link
                      to="/football"
                      className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      Gesamte Tabelle in Alo Fußball <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </section>
                <section
                  className="rounded-2xl border border-border/70 bg-card/70 p-5"
                  aria-labelledby="stats-title"
                >
                  <div className="flex items-center justify-between">
                    <h2 id="stats-title" className="font-bold">
                      Spieltag-Statistik
                    </h2>
                    <Flame className="h-5 w-5 text-orange-400" />
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-primary/10 p-3">
                      <strong className="block text-2xl">{goalsCount}</strong>
                      <span className="text-xs text-muted-foreground">
                        {matchday > 0 ? "Tore am Spieltag" : "Tore in den geladenen Spielen"}
                      </span>
                    </div>
                    <div className="rounded-xl bg-primary/10 p-3">
                      <strong className="block text-2xl">
                        {finishedCount}/{matchdayMatches.length}
                      </strong>
                      <span className="text-xs text-muted-foreground">Spiele beendet</span>
                    </div>
                  </div>
                </section>
              </div>
            )}

            <section
              aria-labelledby="favorites-title"
              className="rounded-2xl border border-border/70 bg-card/70 p-5"
            >
              <div className="flex items-center justify-between">
                <h2 id="favorites-title" className="font-bold">
                  Lieblingsteams
                </h2>
                <Star className="h-5 w-5 text-amber-400" aria-hidden="true" />
              </div>
              {favorites.length === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  Noch keine Lieblingsteams gewählt. Tippe in der Tabelle oder in einem Spiel auf
                  den Stern, um ein Team zu merken.
                </p>
              ) : (
                <>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {favorites.map((team) => (
                      <span
                        key={team}
                        className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-sm"
                      >
                        {team}
                        <button
                          type="button"
                          onClick={() => toggleFavorite(team)}
                          aria-label={`${team} aus Lieblingsteams entfernen`}
                          className="text-muted-foreground transition hover:text-destructive"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <p className="mt-4 text-sm text-muted-foreground">
                    {favoriteMatches.length > 0
                      ? `Spiele deiner Lieblingsteams in ${league.name}:`
                      : `Keine Spiele deiner Lieblingsteams in den geladenen Daten von ${league.name}.`}
                  </p>
                  <div className="mt-3 space-y-2">
                    {favoriteMatches.slice(0, 5).map((match) => (
                      <MatchRow
                        key={`favorite-${match.id}`}
                        match={match}
                        favorites={favorites}
                        onToggleFavorite={toggleFavorite}
                        detailHref={detailHrefFor(match)}
                      />
                    ))}
                  </div>
                </>
              )}
            </section>
          </>
        )}

        <section
          aria-labelledby="mira-fazit-heading"
          className="rounded-2xl border border-border/60 bg-card/60 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="mira-fazit-heading" className="text-sm font-semibold">
              Mira-Fazit
            </h2>
            <button
              type="button"
              onClick={askMiraFazit}
              disabled={fazitBusy || loading}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {fazitBusy ? "Mira denkt …" : "Fazit von Mira anfordern"}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Mira fasst nur die oben geladenen echten Daten zusammen. Keine Wett-Tipps, keine
            medizinischen Ratschläge, keine erfundenen Spiele.
          </p>
          {fazit && (
            <p className="mt-3 whitespace-pre-line rounded-xl bg-primary/10 px-3 py-2 text-sm">
              {fazit}
            </p>
          )}
        </section>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Diese Seite zeigt echte Fußball-Daten von OpenLigaDB und TheSportsDB. Der Live-Status und
          die Spielstände werden beim Aktualisieren neu geladen; laufende Spielminuten oder
          Zwischenstände während laufender Spiele bieten die Quellen nicht an; angezeigt werden
          Ergebnisse beendeter Spiele und die aktuellen Ansetzungen. Lieblingsteams werden nur lokal
          auf deinem Gerät gespeichert. Tippen auf ein Spiel öffnet die Detailansicht mit
          Torschützen und Halbzeitstand — nur für Wettbewerbe mit OpenLigaDB-Daten; für
          TheSportsDB-Ligen gibt es diese Detaildaten nicht, dafür erfinden wir nichts.
        </p>
      </main>
    </StandaloneAppShell>
  );
}
