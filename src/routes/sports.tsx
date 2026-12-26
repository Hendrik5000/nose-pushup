import "@/alo-sports-compact.css";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Activity,
  ArrowUpRight,
  ChevronDown,
  CircleDot,
  Flame,
  Sparkles,
  Star,
  Trophy,
  X,
} from "lucide-react";
import { FootballMatchStats } from "@/components/FootballMatchStats";
import type { MatchStatisticsSnapshot } from "@/lib/football-match-statistics";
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
  formatFootballScorer,
  footballScoreSummary,
  isClickableFootballMatch,
  isLiveStatus,
  isUnavailableMatchStatus,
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
  summarizeMatchdayGoals,
  type FootballLeague,
  type FootballMatch,
  type FootballTableRow,
  type FootballTableZone,
} from "@/lib/football";
import { useAccountFootballFavorites } from "@/hooks/useAccountFootballFavorites";
import { getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { isSportsAccountCurrent } from "@/lib/account-football-favorites";
import {
  confirmedSportsRefresh,
  isSportsResponseValid,
  sportsRefreshLabel,
  type SportsRefreshStamp,
  type SportsResponseShape,
} from "@/lib/sports-refresh-status";
import { useServerFn } from "@tanstack/react-start";
import { classifyTask, loadProviders, selectProvider, toPayload } from "@/lib/ai-providers";
import { superAiChat } from "@/lib/super-ai.functions";
import { recordMiraUsage } from "@/lib/mira-usage";
import {
  MIRA_SPORTS_BRIEFING_SYSTEM,
  MIRA_MATCH_BRIEFING_SYSTEM,
  buildSportsBriefingContext,
  buildMatchBriefingPrompt,
  matchBriefingSnapshotKey,
  matchBriefingSourceLabel,
  matchBriefingStatisticsLabel,
  type MatchBriefingSource,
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
  const upcoming = matches.filter(
    (match) =>
      match.groupOrder === matchday && !match.finished && !isUnavailableMatchStatus(match.status),
  );
  const pool =
    upcoming.length > 0
      ? upcoming
      : matches.filter((match) => !match.finished && !isUnavailableMatchStatus(match.status));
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

type AskMiraAboutMatch = (
  match: FootballMatch,
  statistics?: MatchStatisticsSnapshot,
) => Promise<string>;

function MiraThinking() {
  return (
    <p role="status" className="alo-sports-mira-thinking">
      <span className="alo-sports-mira-wave" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      Mira fasst die Spieldaten zusammen …
    </p>
  );
}

function MiraMatchPanel({
  match,
  askMira,
  detailHref,
  briefingSource,
  statistics,
}: {
  match: FootballMatch;
  askMira: AskMiraAboutMatch;
  detailHref?: string;
  briefingSource?: MatchBriefingSource;
  statistics?: MatchStatisticsSnapshot;
}) {
  const statisticsLabel = matchBriefingStatisticsLabel(match, statistics);
  const [detail, setDetail] = useState<{ busy: boolean; text: string }>({
    busy: false,
    text: "",
  });
  const pending = useRef(false);
  const ask = async () => {
    if (pending.current) return;
    pending.current = true;
    setDetail({ busy: true, text: "" });
    try {
      setDetail({ busy: false, text: await askMira(match, statistics) });
    } catch {
      setDetail({
        busy: false,
        text: "Mira konnte das Spiel gerade nicht zusammenfassen. Versuch es noch einmal.",
      });
    } finally {
      pending.current = false;
    }
  };

  return (
    <>
      <div className="alo-sports-match-actions">
        <button
          type="button"
          onClick={ask}
          disabled={detail.busy}
          className="alo-sports-mira-action"
        >
          <Sparkles size={16} aria-hidden="true" /> Mira zum Spiel fragen
        </button>
        {detailHref && (
          <Link
            to={detailHref as never}
            aria-label={`Spieldetails: ${match.home} gegen ${match.away}`}
          >
            Spieldetailseite <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
      {statisticsLabel && (
        <p className="mt-1 break-words text-xs text-muted-foreground">
          {statisticsLabel} · Mira erhält diese Werte nur beim Fragen.
        </p>
      )}
      {detail.busy && <MiraThinking />}
      {detail.text && (
        <div>
          <p role="status" className="alo-sports-mira-reply">
            {detail.text}
          </p>
          {briefingSource && (
            <p className="mt-1 break-words text-xs text-muted-foreground">
              {matchBriefingSourceLabel(briefingSource)}
            </p>
          )}
        </div>
      )}
    </>
  );
}

function MatchStatsAndMira({
  match,
  detailHref,
  askMira,
  briefingScope,
  briefingSource,
}: {
  match: FootballMatch;
  detailHref?: string;
  askMira: AskMiraAboutMatch;
  briefingScope: string;
  briefingSource?: MatchBriefingSource;
}) {
  const [statistics, setStatistics] = useState<MatchStatisticsSnapshot>();
  return (
    <>
      <FootballMatchStats match={match} onLoaded={setStatistics} />
      <MiraMatchPanel
        key={matchBriefingSnapshotKey(briefingScope, match, briefingSource, statistics)}
        match={match}
        askMira={askMira}
        detailHref={detailHref}
        briefingSource={briefingSource}
        statistics={statistics}
      />
    </>
  );
}

function MatchDetails({
  match,
  detailHref,
  askMira,
  briefingScope = "",
  briefingSource,
}: {
  match: FootballMatch;
  detailHref?: string;
  askMira: AskMiraAboutMatch;
  briefingScope?: string;
  briefingSource?: MatchBriefingSource;
}) {
  return (
    <details className="alo-sports-match-details">
      <summary aria-label={`Mehr zum Spiel: ${match.home} gegen ${match.away}`}>
        Mehr zum Spiel <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="alo-sports-match-facts">
        <dl>
          <div>
            <dt>Status</dt>
            <dd>
              {match.finished
                ? "Beendet"
                : match.status
                  ? matchStatusLabel(match.status)
                  : "Noch kein Endstand"}
            </dd>
          </div>
          <div>
            <dt>Anstoß</dt>
            <dd>{formatKickOff(match.kickOffUtc, undefined, true)}</dd>
          </div>
          {(match.round || match.groupName) && (
            <div>
              <dt>Spieltag</dt>
              <dd>{match.groupName || match.round}</dd>
            </div>
          )}
          {match.venue && (
            <div>
              <dt>Stadion</dt>
              <dd>{match.venue}</dd>
            </div>
          )}
          {match.halfTime && (
            <div>
              <dt>Halbzeit</dt>
              <dd>
                {match.halfTime.home} : {match.halfTime.away}
              </dd>
            </div>
          )}
        </dl>
        {Boolean(match.scorers?.length) && (
          <div>
            <h3>Torschützen</h3>
            <ul>
              {match.scorers
                ?.filter((scorer) => scorer.minute !== null)
                .map((scorer, index) => (
                  <li key={index}>{formatFootballScorer(scorer)}</li>
                ))}
            </ul>
            {match.scorers?.some((scorer) => scorer.minute === null) && (
              <>
                <p>Zeit nicht verfügbar</p>
                <ul>
                  {match.scorers
                    .filter((scorer) => scorer.minute === null)
                    .map((scorer, index) => (
                      <li key={index}>{formatFootballScorer(scorer, false)}</li>
                    ))}
                </ul>
              </>
            )}
          </div>
        )}
        {match.finished && !match.halfTime && !match.scorers?.length && (
          <p>Die Quelle meldet für dieses Spiel keine weiteren Ergebnisdetails.</p>
        )}
        <MatchStatsAndMira
          key={matchBriefingSnapshotKey(briefingScope, match, briefingSource)}
          briefingScope={briefingScope}
          match={match}
          askMira={askMira}
          detailHref={detailHref}
          briefingSource={briefingSource}
        />
      </div>
    </details>
  );
}

function MatchRow({
  match,
  favorites,
  onToggleFavorite,
  detailHref,
  askMira,
  briefingScope,
  briefingSource,
}: {
  match: FootballMatch;
  favorites: string[];
  onToggleFavorite: (team: string) => void;
  detailHref?: string;
  askMira: AskMiraAboutMatch;
  briefingScope?: string;
  briefingSource?: MatchBriefingSource;
}) {
  const live = isLiveMatch(match);
  const showScore = match.finished || live;
  const score = footballScoreSummary(match);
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
          <div className="min-w-0 text-right">
            <p className="text-[10px] text-muted-foreground">Heim</p>
            <p className="break-words text-sm font-semibold leading-tight">{match.home}</p>
          </div>
        </div>
        <div className="shrink-0 text-center">
          <p className="text-[10px] text-muted-foreground">{score.label}</p>
          <p
            data-score={live ? "live" : showScore ? "final" : "scheduled"}
            className="rounded-md bg-muted/60 px-2 py-0.5 text-sm font-bold tabular-nums"
          >
            {showScore ? score.score : "–"}
          </p>
        </div>
        <div className="flex min-w-0 items-center gap-1">
          <div className="min-w-0">
            <p className="text-[10px] text-muted-foreground">Auswärts</p>
            <p className="break-words text-sm font-semibold leading-tight">{match.away}</p>
          </div>
          <TeamStarButton
            team={match.away}
            favorites={favorites}
            onToggleFavorite={onToggleFavorite}
          />
        </div>
      </div>
    </>
  );
  return (
    <div className={cardClass}>
      {content}
      {score.missing && (
        <p className="mt-2 text-center text-xs text-muted-foreground">Spielstand nicht gemeldet</p>
      )}
      {score.outcome && <p className="mt-2 text-center text-xs font-medium">{score.outcome}</p>}
      {!showScore && (
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {match.status ? `${matchStatusLabel(match.status)} · ` : ""}
          {formatKickOff(match.kickOffUtc, undefined, true)}
        </p>
      )}
      <MatchDetails
        match={match}
        detailHref={detailHref}
        askMira={askMira}
        briefingScope={briefingScope}
        briefingSource={briefingSource}
      />
    </div>
  );
}

function SportsPage() {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  return <SportsAccountPage key={epoch} />;
}

function SportsAccountPage() {
  const season = currentFootballSeason();
  const dbSeason = sportsDbSeason();
  const [leagueId, updateLeagueId] = useState("bl1");
  const [table, setTable] = useState<FootballTableRow[]>([]);
  const [matches, setMatches] = useState<FootballMatch[]>([]);
  const [loadingRequest, setLoading] = useState(true);
  const [dataRequest, setDataRequest] = useState("");
  const [error, setError] = useState("");
  const [partial, setPartial] = useState(false);
  const [refreshStamps, setRefreshStamps] = useState<Record<string, SportsRefreshStamp>>({});
  const currentLeagueKey = `${leagueId}:${season}:${dbSeason}`;
  const { favorites, userId, epoch, toggleFavorite, favoriteMessage } =
    useAccountFootballFavorites();
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${currentLeagueKey}:${reloadKey}`;
  const loading = loadingRequest || dataRequest !== requestKey;
  const [fazit, setFazit] = useState("");
  const [fazitBusy, setFazitBusy] = useState(false);
  const fazitGeneration = useRef(0);
  const sendMira = useServerFn(superAiChat);
  const league = FOOTBALL_LEAGUES.find((entry) => entry.id === leagueId) ?? FOOTBALL_LEAGUES[0];

  const invalidateFazit = useCallback(() => {
    fazitGeneration.current++;
    setFazit("");
    setFazitBusy(false);
  }, []);
  const refresh = useCallback(() => {
    invalidateFazit();
    setReloadKey((key) => key + 1);
  }, [invalidateFazit]);
  const setLeagueId = (id: string) => {
    if (id === leagueId) return;
    invalidateFazit();
    updateLeagueId(id);
    setReloadKey((key) => key + 1);
  };

  useEffect(() => {
    let active = true;
    invalidateFazit();
    setLoading(true);
    setError("");
    setPartial(false);
    let complete = true;
    const controllers = new Set<AbortController>();
    const activeLeague =
      FOOTBALL_LEAGUES.find((entry) => entry.id === leagueId) ?? FOOTBALL_LEAGUES[0];
    const isNational = activeLeague.id === "deutschland";
    const isSportsDbLeague = activeLeague.source === "sportsdb" && !isNational;
    // Gegen den „Ladehang“: Ein Fetch, das auf Mobilfunk nie antwortet, blockierte
    // Promise.all für immer — der Timeout löst stattdessen ein ehrliches
    // „nicht erreichbar“ aus (siehe `.catch` unten).
    const fetchJson = async (url: string, shape: SportsResponseShape = "array") => {
      const controller = new AbortController();
      controllers.add(controller);
      let timer: number | undefined;
      try {
        // Bound both the response and body, even if a transport ignores abort.
        const value: unknown = await Promise.race([
          (async () => {
            const response = await fetch(url, { signal: controller.signal });
            return response.ok ? await response.json() : null;
          })(),
          new Promise<null>((resolve) => {
            timer = window.setTimeout(() => {
              controller.abort();
              resolve(null);
            }, FOOTBALL_FETCH_TIMEOUT_MS);
          }),
        ]);
        if (!isSportsResponseValid(value, shape)) {
          complete = false;
          return null;
        }
        return value;
      } catch {
        complete = false;
        return null;
      } finally {
        if (timer !== undefined) window.clearTimeout(timer);
        controllers.delete(controller);
      }
    };
    const requests: [Promise<unknown>, Promise<FootballMatch[]>] = [
      !activeLeague.hasTable
        ? Promise.resolve(null)
        : isSportsDbLeague
          ? fetchJson(
              nationalApiUrl(sportsDbTablePath(activeLeague.sportsDbId ?? "", dbSeason)),
              "table",
            )
          : fetchJson(footballApiUrl(footballTablePath(leagueId, season))),
      isNational
        ? Promise.all([
            fetchJson(nationalApiUrl(`eventsnext.php?id=${NATIONAL_TEAM_ID}`), "events"),
            fetchJson(nationalApiUrl(`eventslast.php?id=${NATIONAL_TEAM_ID}`), "events"),
          ]).then(([nextValue, lastValue]) => [
            ...parseNationalEvents(nextValue),
            ...parseNationalEvents(lastValue),
          ])
        : isSportsDbLeague
          ? Promise.all([
              fetchJson(
                nationalApiUrl(sportsDbLeagueEventsPath(activeLeague.sportsDbId ?? "")),
                "events",
              ),
              fetchJson(
                nationalApiUrl(sportsDbLeagueResultsPath(activeLeague.sportsDbId ?? "")),
                "events",
              ),
            ]).then(([nextValue, lastValue]) => [
              ...parseNationalEvents(nextValue),
              ...parseNationalEvents(lastValue),
            ])
          : fetchJson(footballApiUrl(footballMatchesPath(leagueId, season))).then(
              parseFootballMatches,
            ),
    ];
    void Promise.all(requests)
      .then(([tableValue, matchValue]) => {
        if (!active) return;
        const parsedTable = isSportsDbLeague
          ? parseSportsDbTable(tableValue)
          : parseFootballTable(tableValue);
        const parsedMatches = matchValue;
        setTable(parsedTable);
        setMatches(parsedMatches);
        setDataRequest(requestKey);
        setPartial(!complete);
        if (complete)
          setRefreshStamps((previous) => confirmedSportsRefresh(previous, currentLeagueKey, true));
        if (parsedMatches.length === 0 && (!activeLeague.hasTable || parsedTable.length === 0)) {
          setError(
            !complete
              ? "Die Sports-Daten konnten nicht vollständig geladen werden. Bitte versuche es später erneut."
              : activeLeague.source === "openligadb"
                ? "Die geladenen OpenLigaDB-Daten enthalten aktuell keine Spiele oder Tabellenwerte."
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
        setDataRequest(requestKey);
        setPartial(true);
        setError("Die Sports-Daten konnten nicht geladen werden. Bitte versuche es später erneut.");
        setLoading(false);
      });
    return () => {
      active = false;
      for (const controller of controllers) controller.abort();
    };
  }, [season, dbSeason, leagueId, reloadKey, currentLeagueKey, requestKey, invalidateFazit]);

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
  const goalsSummary = summarizeMatchdayGoals(matchdayMatches, partial);
  const goalsCount = goalsSummary.goals ?? "–";
  const goalsLabel = goalsSummary.incomplete ? "Bekannte Tore" : "Tore";
  const goalsCoverage = `${goalsSummary.scoredMatches}/${goalsSummary.startedMatches} gestartete Spiele mit vollständigem Spielstand`;
  const favoriteMatches = matches.filter(
    (match) => favorites.includes(match.home) || favorites.includes(match.away),
  );
  // Detail-Links nur für Wettbewerbe mit OpenLigaDB-Spieldaten — TheSportsDB liefert
  // keine Torschützen oder Halbzeitstände, dafür erfinden wir nichts.
  const isDetailLeague = league.source === "openligadb" && league.id !== "deutschland";
  const detailHrefFor = (match: FootballMatch) =>
    // Unvollständige Spiele (fehlende ID/Teams) bekommen bewusst keinen Link —
    // sonst entstehen tote URLs wie /match/undefined.
    isDetailLeague &&
    typeof match.id === "number" &&
    Number.isSafeInteger(match.id) &&
    match.id > 0 &&
    isClickableFootballMatch(match)
      ? `/match/${match.id}?comp=${league.id}&season=${season}`
      : undefined;
  const highlightHref = highlight ? detailHrefFor(highlight) : undefined;
  const topFiveZones = [
    ...new Set(
      table
        .slice(0, 5)
        .map((row) => footballTableZone(league.id, row.position))
        .filter((zone): zone is FootballTableZone => zone !== null),
    ),
  ];

  const briefingSource: MatchBriefingSource = {
    source: league.source === "openligadb" ? "OpenLigaDB" : "TheSportsDB",
    confirmedAt: refreshStamps[currentLeagueKey]?.confirmedAt ?? null,
    partial,
  };

  const askMiraAboutMatch: AskMiraAboutMatch = async (match, statistics) => {
    if (!userId || !isSportsAccountCurrent(userId, epoch))
      return "Melde dich an und richte einen KI-Anbieter in Mira ein.";
    const task = classifyTask("Ein Fußballspiel aus vorliegenden Daten zusammenfassen");
    const { provider } = selectProvider(loadProviders(userId), task);
    if (!provider) return "Kein aktiver KI-Anbieter. Hinterlege einen Schlüssel in Mira.";
    try {
      const result = await sendMira({
        data: {
          messages: [
            {
              role: "user",
              content: buildMatchBriefingPrompt(league.name, match, briefingSource, statistics),
            },
          ],
          provider: toPayload(provider),
          task,
          systemExtra: MIRA_MATCH_BRIEFING_SYSTEM,
        },
      });
      if (!isSportsAccountCurrent(userId, epoch)) return "";
      recordMiraUsage({
        userId,
        provider: result.provider,
        model: result.model,
        ok: true,
      });
      return (
        cleanSportsBriefingText(result.reply) ??
        "Mira konnte aus den verfügbaren Spieldaten kein Fazit bilden."
      );
    } catch {
      if (!isSportsAccountCurrent(userId, epoch)) return "";
      recordMiraUsage({
        userId,
        provider: provider.id,
        model: provider.model,
        ok: false,
      });
      throw new Error("Match briefing failed");
    }
  };

  const askMiraFazit = async () => {
    if (fazitBusy || loading) return;
    if (!userId || !isSportsAccountCurrent(userId, epoch)) {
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
    const generation = ++fazitGeneration.current;
    const isCurrentFazit = () => generation === fazitGeneration.current;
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
      if (!isSportsAccountCurrent(userId, epoch)) return;
      recordMiraUsage({
        userId,
        provider: res.provider,
        model: res.model,
        ok: true,
      });
      if (!isCurrentFazit()) return;
      const text = cleanSportsBriefingText(res.reply);
      setFazit(text ?? "Mira konnte aus den geladenen Daten gerade kein Fazit bilden.");
    } catch {
      if (!isSportsAccountCurrent(userId, epoch)) return;
      recordMiraUsage({
        userId,
        provider: selection.provider.id,
        model: selection.provider.model,
        ok: false,
      });
      if (isCurrentFazit())
        setFazit("Mira-Fazit ist fehlgeschlagen. Bitte versuche es später erneut.");
    } finally {
      if (isSportsAccountCurrent(userId, epoch) && isCurrentFazit()) setFazitBusy(false);
    }
  };

  return (
    <StandaloneAppShell>
      <main
        id="alo-hauptinhalt"
        data-alo-menu-surface="true"
        aria-labelledby="sports-title"
        className="s3-sports alo-sports-compact alo-site-directory-page relative mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col gap-4 px-4 pb-12 sm:px-6 lg:max-w-5xl"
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
              id="sports-title"
              title={league.name}
              className="mt-0.5 break-words text-2xl font-bold tracking-tight sm:text-3xl"
            >
              {league.name}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Saison {season}/{String(season + 1).slice(2)} ·{" "}
              {league.source === "openligadb" ? "Quelle: OpenLigaDB" : "Quelle: TheSportsDB"}
            </p>
          </div>
          <AloHomeLink className="shrink-0 border-border/70 bg-card/70 px-3" />
        </header>

        <nav className="alo-sports-leagues" aria-label="Ligaauswahl" tabIndex={0}>
          {FOOTBALL_LEAGUES.map((entry: FootballLeague) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setLeagueId(entry.id)}
              aria-pressed={entry.id === league.id}
              aria-label={entry.name}
              className="alo-sports-league-chip"
            >
              {entry.id === "deutschland" ? "DFB-Team" : entry.name}
            </button>
          ))}
        </nav>

        <p role="status" className="text-xs text-muted-foreground">
          {sportsRefreshLabel(refreshStamps[currentLeagueKey], !partial, loading)}
          {!loading && partial && " · Daten teilweise nicht erreichbar"}
        </p>

        {!loading && error && (
          <div className="alo-sports-error">
            <p role="alert">{error}</p>
            <button type="button" onClick={refresh}>
              Erneut versuchen
            </button>
          </div>
        )}

        {loading && (
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {league.name}-Daten werden geladen …
          </p>
        )}

        {!loading && !error && (
          <>
            <section
              className="alo-sports-highlight overflow-hidden"
              aria-labelledby="matchday-title"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-primary">
                  <CircleDot className="h-3.5 w-3.5" /> {matchdayLabel || "Spielübersicht"}
                </p>
                <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                  {league.name}
                </span>
              </div>
              {highlight ? (
                <>
                  <h2 id="matchday-title" className="mt-3 text-xl font-bold sm:text-2xl">
                    {highlightHref ? (
                      <Link
                        to={highlightHref as never}
                        aria-label={`Spieldetails: ${highlight.home} gegen ${highlight.away}`}
                        className="alo-sports-highlight-score underline-offset-4 hover:underline"
                      >
                        <span>{highlight.home}</span>
                        <strong>
                          {highlight.homeGoals ?? "–"} : {highlight.awayGoals ?? "–"}
                        </strong>
                        <span>{highlight.away}</span>
                      </Link>
                    ) : (
                      <span className="alo-sports-highlight-score">
                        <span>{highlight.home}</span>
                        <strong>
                          {highlight.homeGoals ?? "–"} : {highlight.awayGoals ?? "–"}
                        </strong>
                        <span>{highlight.away}</span>
                      </span>
                    )}
                  </h2>
                  <p className="mt-2 text-xs uppercase tracking-wide text-muted-foreground">
                    {liveMatch
                      ? `Live · ${matchStatusLabel(liveMatch.status)}`
                      : "Beendet · Letztes Ergebnis"}
                  </p>
                  <MatchDetails
                    key={`${league.id}-${highlight.id}`}
                    match={highlight}
                    askMira={askMiraAboutMatch}
                    briefingScope={requestKey}
                    briefingSource={briefingSource}
                  />
                </>
              ) : (
                <h2 id="matchday-title" className="mt-5 text-xl font-bold sm:text-2xl">
                  Noch kein Spiel beendet
                </h2>
              )}
              <div className="alo-sports-matchday-summary mt-3 grid grid-cols-3 gap-3 text-center text-sm text-muted-foreground">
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
                  <strong className="block text-lg text-foreground">{goalsCount}</strong>
                  <span>{goalsLabel}</span>
                  <span className="block text-[10px]" title={goalsCoverage}>
                    {goalsSummary.scoredMatches}/{goalsSummary.startedMatches} mit Stand
                  </span>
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
                <div className="alo-sports-live-empty">
                  <p className="text-sm text-foreground">Kein Live-Spiel in den geladenen Daten.</p>
                  <details>
                    <summary>Datenhinweis</summary>
                    <p className="text-xs text-muted-foreground">
                      Der Status wird beim Aktualisieren neu geladen; laufende Spielminuten bietet
                      die Quelle nicht an.
                    </p>
                  </details>
                </div>
              ) : (
                <div className="space-y-2">
                  {liveMatches.map((match) => (
                    <MatchRow
                      key={`${league.id}-${match.id}`}
                      match={match}
                      favorites={favorites}
                      onToggleFavorite={toggleFavorite}
                      detailHref={detailHrefFor(match)}
                      askMira={askMiraAboutMatch}
                      briefingScope={requestKey}
                      briefingSource={briefingSource}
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
                      key={`${league.id}-${match.id}`}
                      match={match}
                      favorites={favorites}
                      onToggleFavorite={toggleFavorite}
                      detailHref={detailHrefFor(match)}
                      askMira={askMiraAboutMatch}
                      briefingScope={requestKey}
                      briefingSource={briefingSource}
                    />
                  ))}
                </div>
              )}
            </section>

            {matchdayMatches.length > 0 && (
              <details className="alo-sports-match-details alo-sports-matchday">
                <summary>
                  Alle geladenen Spiele am Spieltag ({matchdayMatches.length}){" "}
                  <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <div className="space-y-2 px-2 pb-2">
                  {matchdayMatches.map((match, index) => (
                    <MatchRow
                      key={`${league.id}-matchday-${match.id}-${index}`}
                      match={match}
                      favorites={favorites}
                      onToggleFavorite={toggleFavorite}
                      detailHref={detailHrefFor(match)}
                      askMira={askMiraAboutMatch}
                      briefingScope={requestKey}
                      briefingSource={briefingSource}
                    />
                  ))}
                </div>
              </details>
            )}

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
                      Alle Spieltage & Tabelle <ArrowUpRight className="h-3.5 w-3.5" />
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
                        {goalsLabel} {matchday > 0 ? "am Spieltag" : "in den geladenen Spielen"}
                        <span className="block">{goalsCoverage}</span>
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
                  den Stern, um ein Team zu merken. Alte geräteweite Favoriten werden keinem Konto
                  automatisch zugeordnet.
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
                        key={`favorite-${league.id}-${match.id}`}
                        match={match}
                        favorites={favorites}
                        onToggleFavorite={toggleFavorite}
                        detailHref={detailHrefFor(match)}
                        askMira={askMiraAboutMatch}
                        briefingScope={requestKey}
                        briefingSource={briefingSource}
                      />
                    ))}
                    {favoriteMatches.length > 5 && (
                      <details className="alo-sports-match-details">
                        <summary>
                          Weitere Spiele deiner Lieblingsteams ({favoriteMatches.length - 5}){" "}
                          <ChevronDown size={16} aria-hidden="true" />
                        </summary>
                        <div className="space-y-2">
                          {favoriteMatches.slice(5).map((match) => (
                            <MatchRow
                              key={`favorite-more-${league.id}-${match.id}`}
                              match={match}
                              favorites={favorites}
                              onToggleFavorite={toggleFavorite}
                              detailHref={detailHrefFor(match)}
                              askMira={askMiraAboutMatch}
                              briefingScope={requestKey}
                              briefingSource={briefingSource}
                            />
                          ))}
                        </div>
                      </details>
                    )}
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
              disabled={fazitBusy || loading || Boolean(error)}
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
          {fazitBusy && <MiraThinking />}
          {!fazitBusy && fazit && (
            <p role="status" className="alo-sports-mira-reply">
              {fazit}
            </p>
          )}
        </section>

        <details className="alo-sports-source-notes text-xs leading-relaxed text-muted-foreground">
          <summary>Quellen, Datenstand und Datenschutz</summary>
          <p>
            Diese Seite zeigt echte Fußball-Daten von OpenLigaDB und TheSportsDB. Der Live-Status
            und die Spielstände werden beim Aktualisieren neu geladen; laufende Spielminuten oder
            Zwischenstände während laufender Spiele bieten die Quellen nicht an; angezeigt werden
            Ergebnisse beendeter Spiele und die aktuellen Ansetzungen. Lieblingsteams werden für
            dein Alo-Konto auf diesem Gerät gespeichert und in Sports und Fußball gemeinsam genutzt.
            Keine Cloud-Synchronisierung. Unter „Mehr zum Spiel“ stehen die Details, die die
            jeweilige Quelle liefert. Mira erhält diese Spieldaten erst, wenn du den zugehörigen
            Button antippst, und nutzt den Anbieter, den du in Mira eingerichtet hast.
          </p>
        </details>
      </main>
    </StandaloneAppShell>
  );
}
