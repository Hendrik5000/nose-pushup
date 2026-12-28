export type FootballTableRow = {
  position: number;
  name: string;
  matches: number;
  won: number;
  draw: number;
  lost: number;
  goals: number;
  opponentGoals: number;
  points: number;
  icon?: string | null;
  short?: string | null;
};

export type FootballMatch = {
  id: number | string;
  sportsDbEventId?: string;
  home: string;
  away: string;
  kickOffUtc: string | null;
  finished: boolean;
  homeGoals: number | null;
  awayGoals: number | null;
  groupName: string;
  groupOrder: number;
  status?: string | null;
  venue?: string | null;
  round?: string | null;
  homeIcon?: string | null;
  awayIcon?: string | null;
  /** Kurzname der Quelle für schmale Zeilen, zum Beispiel „Dortmund“. */
  homeShort?: string | null;
  awayShort?: string | null;
  halfTime?: { home: number; away: number } | null;
  scorers?: FootballMatchScorer[];
};

export type FootballMatchScorer = {
  name: string;
  minute: number | null;
  /** Explicit stoppage time, never inferred from a plain minute. */
  addedMinute?: number;
  own: boolean | null;
  overtime: boolean;
  team: "home" | "away" | "unknown";
  /** Laufender Spielstand NACH diesem Tor (aus goal.scoreTeam1/scoreTeam2). */
  scoreHome: number | null;
  scoreAway: number | null;
};

/**
 * Ehrlichkeits-Guard: Nur Spiele mit echter ID und beiden Teams dürfen als
 * klickbare Karte mit Detail-Link erscheinen. Unvollständige Datensätze
 * („Termin offen“ ohne Teams, fehlende matchID) erzeugen sonst Links wie
 * `/match/undefined` — die zeigen wir bewusst NICHT an.
 */
export function isClickableFootballMatch(match: FootballMatch | null | undefined): boolean {
  if (!match) return false;
  if (match.id === undefined || match.id === null) return false;
  if (typeof match.id === "string" && match.id.trim().length === 0) return false;
  return match.home.trim().length > 0 && match.away.trim().length > 0;
}

/**
 * Netzwerk-Bremse gegen den „Ladehang“: Ein Fetch, das auf Mobilfunk nie
 * antwortet, hat weder `.then` noch `.catch` ausgelöst — der Ladezustand blieb
 * für immer stehen. Diese Obergrenze löst nach Ablauf ein ehrliches
 * „nicht erreichbar“ aus.
 */
export const FOOTBALL_FETCH_TIMEOUT_MS = 12_000;

export function formatFootballScorerTime(scorer: FootballMatchScorer): string {
  if (scorer.minute === null) return "Zeit nicht verfügbar";
  return scorer.addedMinute !== undefined
    ? `${scorer.minute}+${scorer.addedMinute}'`
    : `${scorer.minute}'`;
}

export function formatFootballScorer(scorer: FootballMatchScorer, includeTime = true): string {
  const minute = includeTime ? ` ${formatFootballScorerTime(scorer)}.` : "";
  const tags = [
    scorer.own === true ? "Eigentor" : scorer.own === null ? "Torart nicht gemeldet" : null,
    scorer.overtime ? "n. V." : null,
    scorer.team === "unknown" ? "Team nicht gemeldet" : null,
  ]
    .filter((tag): tag is string => tag !== null)
    .join(", ");
  return `${scorer.name}${minute}${tags ? ` (${tags})` : ""}`;
}

function reportedNonnegativeInteger(value: unknown): number | null {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value.trim())
        ? Number(value)
        : NaN;
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

function reportedGoalMinute(value: unknown): Pick<FootballMatchScorer, "minute" | "addedMinute"> {
  if (typeof value === "string") {
    const added = /^(\d+)\+(\d+)$/.exec(value.trim());
    if (added) {
      const minute = reportedNonnegativeInteger(added[1]);
      const addedMinute = reportedNonnegativeInteger(added[2]);
      if (minute !== null && addedMinute !== null) return { minute, addedMinute };
    }
  }
  return { minute: reportedNonnegativeInteger(value) };
}

function compareScorers(a: FootballMatchScorer, b: FootballMatchScorer): number {
  if (a.minute === null) return b.minute === null ? 0 : 1;
  if (b.minute === null) return -1;
  return a.minute - b.minute || (a.addedMinute ?? 0) - (b.addedMinute ?? 0);
}

export type FootballCompetition = {
  id: string;
  label: string;
  shortLabel: string;
  /** OpenLigaDB-Datensätze; "auto" = laufende Saison nach currentFootballSeason(). */
  datasets: { shortcut: string; season: "auto" | number; label: string }[];
  hasTable: boolean;
  /** Max. lineare Spieltag-Nummer für die Runden-Navigation; null = keine linearen Spieltage. */
  maxMatchday: number | null;
  note: string;
};

/**
 * Wettbewerbe mit verifizierten OpenLigaDB-Datensätzen (Quality-Index 100, Saison 2026/2027
 * bzw. 2026/2025 für die Nationalmannschaft). Keine erfundenen Ligen: alles andere
 * (La Liga, Serie A, Ligue 1) hat keine keyless OpenLigaDB-Quelle mit QI 100 und bleibt
 * deshalb bewusst außen vor — siehe FOOTBALL_LEAGUES (nur globale Suche/Navigation).
 */
export const FOOTBALL_OPENLIGADB_COMPETITIONS: FootballCompetition[] = [
  {
    id: "bl1",
    label: "Bundesliga",
    shortLabel: "BL1",
    datasets: [{ shortcut: "bl1", season: "auto", label: "Bundesliga" }],
    hasTable: true,
    maxMatchday: 34,
    note: "Spieltage und Tabelle live von OpenLigaDB.",
  },
  {
    id: "bl2",
    label: "2. Bundesliga",
    shortLabel: "BL2",
    datasets: [{ shortcut: "bl2", season: "auto", label: "2. Bundesliga" }],
    hasTable: true,
    maxMatchday: 34,
    note: "Spieltage und Tabelle live von OpenLigaDB.",
  },
  {
    id: "bl3",
    label: "3. Liga",
    shortLabel: "BL3",
    datasets: [{ shortcut: "bl3", season: "auto", label: "3. Liga" }],
    hasTable: true,
    maxMatchday: 38,
    note: "Spieltage und Tabelle live von OpenLigaDB.",
  },
  {
    id: "dfb",
    label: "DFB-Pokal",
    shortLabel: "Pokal",
    datasets: [{ shortcut: "dfb", season: "auto", label: "DFB-Pokal" }],
    hasTable: false,
    maxMatchday: null,
    note: "K.o.-Wettbewerb — Runden statt Spieltage, daher keine Tabelle.",
  },
  {
    id: "ucl",
    label: "Champions League",
    shortLabel: "UCL",
    datasets: [{ shortcut: "ucl", season: "auto", label: "Champions League" }],
    hasTable: true,
    maxMatchday: 8,
    note: "Ligaphase-Gesamttabelle und Spieltage live von OpenLigaDB.",
  },
  {
    id: "uel",
    label: "Europa League",
    shortLabel: "UEL",
    datasets: [{ shortcut: "uel2026", season: "auto", label: "Europa League" }],
    hasTable: true,
    maxMatchday: 8,
    note: "Ligaphase-Gesamttabelle und Spieltage live von OpenLigaDB.",
  },
  {
    id: "uecl",
    label: "Conference League",
    shortLabel: "UECL",
    datasets: [{ shortcut: "uecl2026", season: "auto", label: "Conference League" }],
    hasTable: true,
    maxMatchday: 8,
    note: "Ligaphase-Gesamttabelle und Spieltage live von OpenLigaDB.",
  },
  {
    id: "pl",
    label: "Premier League",
    shortLabel: "PL",
    datasets: [{ shortcut: "pl", season: "auto", label: "Premier League" }],
    hasTable: true,
    maxMatchday: 38,
    note: "Spieltage und Tabelle live von OpenLigaDB (Community-Datensatz).",
  },
  {
    id: "nationalelf",
    label: "Nationalmannschaft",
    shortLabel: "DFB",
    datasets: [
      { shortcut: "DFBN", season: 2026, label: "DFB-Nationalspiele" },
      { shortcut: "dfb-wm26", season: 2025, label: "WM 2026" },
      { shortcut: "nla", season: 2026, label: "Nations League" },
    ],
    hasTable: false,
    maxMatchday: null,
    note: "Länderspiele der deutschen Nationalmannschaft — aktuell (DFBN), WM 2026 (dfb-wm26) und die Nations League (nla; zeigt alle Begegnungen der Liga, nicht nur deutsche Spiele). Community-Datensätze von OpenLigaDB.",
  },
];

export function footballCompetitionById(id: string): FootballCompetition | null {
  return FOOTBALL_OPENLIGADB_COMPETITIONS.find((entry) => entry.id === id) ?? null;
}

export type FootballTableZone = "cl" | "el" | "ko" | "relegation" | "down" | null;

/**
 * Übliche Wettbewerbszonen als Orientierung (Standardregeln des Wettbewerbs).
 * Kein offizieller Daten-Claim — nur die Farbe zur Tabellenposition.
 */
export function footballTableZone(competitionId: string, position: number): FootballTableZone {
  switch (competitionId) {
    case "bl1":
      if (position <= 4) return "cl";
      if (position === 5) return "el";
      if (position === 16) return "relegation";
      if (position >= 17) return "down";
      return null;
    case "bl2":
      if (position <= 2) return "cl";
      if (position === 3 || position === 16) return "relegation";
      if (position >= 17) return "down";
      return null;
    case "bl3":
      if (position <= 2) return "cl";
      if (position >= 19) return "down";
      return null;
    case "ucl":
      if (position <= 8) return "cl";
      return null;
    case "uel":
    case "uecl":
      // Ligaphase: Top 8 steigen direkt in die K.o.-Runde auf (9-24 in die Playoffs).
      if (position <= 8) return "ko";
      return null;
    case "pl":
      if (position <= 4) return "cl";
      if (position === 5) return "el";
      if (position >= 18) return "down";
      return null;
    default:
      return null;
  }
}

export function footballTableZoneLabel(zone: FootballTableZone): string {
  switch (zone) {
    case "cl":
      return "Champions-League-Platz / Aufstiegsplatz";
    case "el":
      return "Europa-League-Platz";
    case "ko":
      return "Direkt für die K.o.-Runde (Top 8 der Ligaphase)";
    case "relegation":
      return "Relegationsplatz";
    case "down":
      return "Abstiegsplatz";
    default:
      return "";
  }
}

export function footballDatasetShortcuts(competition: FootballCompetition): string {
  return competition.datasets.map((dataset) => dataset.shortcut).join(",");
}

const OPENLIGADB_BASE = "https://api.openligadb.de";
const SPORTSDB_BASE = "https://www.thesportsdb.com/api/v1/json/123";

export const NATIONAL_TEAM_ID = "133907";

export function footballApiUrl(path: string): string {
  return `${OPENLIGADB_BASE}/${path.replace(/^\/+/, "")}`;
}

export function nationalApiUrl(path: string): string {
  return `${SPORTSDB_BASE}/${path.replace(/^\/+/, "")}`;
}

export function currentFootballSeason(now = new Date()): number {
  return now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
}

export type FootballLeague = {
  id: string;
  name: string;
  hasTable: boolean;
  source: "openligadb" | "sportsdb";
  sportsDbId?: string;
};

export const FOOTBALL_LEAGUES: FootballLeague[] = [
  { id: "bl1", name: "Bundesliga", hasTable: true, source: "openligadb" },
  { id: "bl2", name: "2. Bundesliga", hasTable: true, source: "openligadb" },
  { id: "bl3", name: "3. Liga", hasTable: true, source: "openligadb" },
  {
    id: "premier",
    name: "Premier League",
    hasTable: true,
    source: "sportsdb",
    sportsDbId: "4328",
  },
  { id: "laliga", name: "La Liga", hasTable: true, source: "sportsdb", sportsDbId: "4335" },
  { id: "seriea", name: "Serie A", hasTable: true, source: "sportsdb", sportsDbId: "4332" },
  { id: "ligue1", name: "Ligue 1", hasTable: true, source: "sportsdb", sportsDbId: "4334" },
  { id: "deutschland", name: "Nationalmannschaft", hasTable: false, source: "sportsdb" },
];

export function footballMatchesPath(leagueId: string, season: number): string {
  return leagueId === "deutschland"
    ? "getmatchdata/deutschland"
    : `getmatchdata/${leagueId}/${season}`;
}

export function footballCompetitionMatchPath(shortcut: string, season: number): string {
  return `getmatchdata/${shortcut}/${season}`;
}

export function footballCompetitionTablePath(shortcut: string, season: number): string {
  return `getbltable/${shortcut}/${season}`;
}

export function footballTablePath(leagueId: string, season: number): string {
  return `getbltable/${leagueId}/${season}`;
}

export function sportsDbSeason(now = new Date()): string {
  const year = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return `${year}-${year + 1}`;
}

export function sportsDbLeagueEventsPath(sportsDbId: string): string {
  return `eventsnextleague.php?id=${sportsDbId}`;
}

export function sportsDbLeagueResultsPath(sportsDbId: string): string {
  return `eventspastleague.php?id=${sportsDbId}`;
}

export function sportsDbTablePath(sportsDbId: string, season: string): string {
  return `lookuptable.php?l=${sportsDbId}&s=${season}`;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function numberOf(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function numericOf(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

/** Ältere Einträge der Quellen beginnen mit http; angezeigt wird immer nur die sichere Adresse. */
function httpsUrl(value: unknown): string | null {
  const url = typeof value === "string" ? value.trim().replace(/^http:\/\//i, "https://") : "";
  return url.startsWith("https://") ? url : null;
}

function reportedName(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function goalsOf(entry: Record<string, unknown>): { home: number; away: number } | null {
  const results = Array.isArray(entry.matchResults) ? entry.matchResults : [];
  if (results.length === 0) return null;
  const chosen =
    results.find((candidate) => asRecord(candidate).resultTypeID === 2) ??
    results.filter((candidate) => asRecord(candidate).resultTypeID !== 1).at(-1);
  const result = asRecord(chosen);
  const home = reportedNonnegativeInteger(result.pointsTeam1);
  const away = reportedNonnegativeInteger(result.pointsTeam2);
  if (home === null || away === null) return null;
  return { home, away };
}

export function parseFootballTable(value: unknown): FootballTableRow[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((raw) => {
      const entry = asRecord(raw);
      return {
        position: 0,
        name: typeof entry.teamName === "string" ? entry.teamName : "",
        matches: numberOf(entry.matches),
        won: numberOf(entry.won),
        draw: numberOf(entry.draw),
        lost: numberOf(entry.lost),
        goals: numberOf(entry.goals),
        opponentGoals: numberOf(entry.opponentGoals),
        points: numberOf(entry.points),
        icon: httpsUrl(entry.teamIconUrl),
        short: reportedName(entry.shortName),
      };
    })
    .filter((row) => row.name.trim().length > 0)
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.goals - b.opponentGoals - (a.goals - a.opponentGoals) ||
        b.goals - a.goals ||
        a.name.localeCompare(b.name),
    )
    .map((row, index) => ({ ...row, position: index + 1 }));
}

export function parseFootballMatches(value: unknown): FootballMatch[] {
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((raw) => {
      const entry = asRecord(raw);
      const home = asRecord(entry.team1);
      const away = asRecord(entry.team2);
      const homeName = typeof home.teamName === "string" ? home.teamName : "";
      const awayName = typeof away.teamName === "string" ? away.teamName : "";
      if (!homeName || !awayName) return [];
      const group = asRecord(entry.group);
      const result = goalsOf(entry);
      const results = Array.isArray(entry.matchResults) ? entry.matchResults : [];
      const halfTimeEntry = asRecord(
        results.find((candidate) => asRecord(candidate).resultTypeID === 1),
      );
      const halfHome = reportedNonnegativeInteger(halfTimeEntry.pointsTeam1);
      const halfAway = reportedNonnegativeInteger(halfTimeEntry.pointsTeam2);
      const halfTime =
        halfHome !== null && halfAway !== null ? { home: halfHome, away: halfAway } : null;
      const scorers = Array.isArray(entry.goals)
        ? entry.goals
            .flatMap((rawGoal): FootballMatchScorer[] => {
              const goal = asRecord(rawGoal);
              const name =
                typeof goal.goalGetterName === "string" ? goal.goalGetterName.trim() : "";
              if (!name) return [];
              const scoringTeamId = reportedNonnegativeInteger(goal.scoringTeamId);
              const homeId = reportedNonnegativeInteger(home.teamId);
              const awayId = reportedNonnegativeInteger(away.teamId);
              const team =
                scoringTeamId !== null && scoringTeamId > 0 && homeId !== awayId
                  ? scoringTeamId === homeId
                    ? "home"
                    : scoringTeamId === awayId
                      ? "away"
                      : "unknown"
                  : "unknown";
              return [
                {
                  name,
                  ...reportedGoalMinute(goal.matchMinute),
                  own: typeof goal.isOwnGoal === "boolean" ? goal.isOwnGoal : null,
                  overtime: goal.isOvertime === true,
                  team,
                  scoreHome: reportedNonnegativeInteger(goal.scoreTeam1),
                  scoreAway: reportedNonnegativeInteger(goal.scoreTeam2),
                },
              ];
            })
            .sort(compareScorers)
        : [];
      const kickOffUtc =
        normalizeFootballKickoff(entry.matchDateTimeUTC, true) ??
        normalizeFootballKickoff(entry.matchDateTime);
      return [
        {
          id: typeof entry.matchID === "number" ? entry.matchID : `${homeName}-${awayName}`,
          home: homeName,
          away: awayName,
          kickOffUtc,
          finished: entry.matchIsFinished === true,
          homeGoals: result?.home ?? null,
          awayGoals: result?.away ?? null,
          groupName: typeof group.groupName === "string" ? group.groupName : "",
          groupOrder: numberOf(group.groupOrderID),
          status: null,
          venue: null,
          round: null,
          homeIcon: httpsUrl(home.teamIconUrl),
          awayIcon: httpsUrl(away.teamIconUrl),
          homeShort: reportedName(home.shortName),
          awayShort: reportedName(away.shortName),
          halfTime,
          scorers,
        },
      ];
    })
    .sort((a, b) => {
      const aTime = a.kickOffUtc ? new Date(a.kickOffUtc).getTime() : Number.MAX_SAFE_INTEGER;
      const bTime = b.kickOffUtc ? new Date(b.kickOffUtc).getTime() : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });
}

export function parseNationalEvents(value: unknown): FootballMatch[] {
  const container = asRecord(value);
  const events = Array.isArray(container.events) ? container.events : [];
  return events
    .map((raw): FootballMatch | null => {
      const entry = asRecord(raw);
      const home = typeof entry.strHomeTeam === "string" ? entry.strHomeTeam : "";
      const away = typeof entry.strAwayTeam === "string" ? entry.strAwayTeam : "";
      if (!home || !away) return null;
      const status = typeof entry.strStatus === "string" ? entry.strStatus.trim() : "";
      const timestamp =
        typeof entry.strTimestamp === "string" && entry.strTimestamp.trim().length > 0
          ? entry.strTimestamp
          : null;
      const idEvent =
        typeof entry.idEvent === "string" || typeof entry.idEvent === "number"
          ? String(entry.idEvent)
          : "";
      const sportsDbEventId = /^[1-9]\d{0,14}$/.test(idEvent) ? idEvent : undefined;
      return {
        id:
          typeof entry.idEvent === "string" || typeof entry.idEvent === "number"
            ? entry.idEvent
            : `${home}-${away}`,
        sportsDbEventId,
        home,
        away,
        kickOffUtc: normalizeFootballKickoff(timestamp, true),
        finished: FINISHED_STATUSES.has(status),
        homeGoals: reportedNonnegativeInteger(entry.intHomeScore),
        awayGoals: reportedNonnegativeInteger(entry.intAwayScore),
        groupName: typeof entry.strLeague === "string" ? entry.strLeague : "",
        groupOrder: 0,
        status: status || null,
        venue:
          typeof entry.strVenue === "string" && entry.strVenue.trim().length > 0
            ? entry.strVenue
            : null,
        round:
          typeof entry.intRound === "string" && entry.intRound.trim().length > 0
            ? entry.intRound
            : null,
        homeIcon: httpsUrl(entry.strHomeTeamBadge),
        awayIcon: httpsUrl(entry.strAwayTeamBadge),
      } satisfies FootballMatch;
    })
    .filter((match): match is FootballMatch => match !== null)
    .sort((a, b) => {
      const aTime = a.kickOffUtc ? new Date(a.kickOffUtc).getTime() : Number.MAX_SAFE_INTEGER;
      const bTime = b.kickOffUtc ? new Date(b.kickOffUtc).getTime() : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });
}

export function parseSportsDbTable(value: unknown): FootballTableRow[] {
  const container = asRecord(value);
  const table = Array.isArray(container.table) ? container.table : [];
  return table
    .map((raw) => {
      const entry = asRecord(raw);
      return {
        position: numericOf(entry.intRank),
        name: typeof entry.strTeam === "string" ? entry.strTeam : "",
        matches: numericOf(entry.intPlayed),
        won: numericOf(entry.intWin),
        draw: numericOf(entry.intDraw),
        lost: numericOf(entry.intLoss),
        goals: numericOf(entry.intGoalsFor),
        opponentGoals: numericOf(entry.intGoalsAgainst),
        points: numericOf(entry.intPoints),
        icon: httpsUrl(entry.strBadge),
      };
    })
    .filter((row) => row.name.trim().length > 0)
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
    .map((row, index) => ({ ...row, position: index + 1 }));
}

const FINISHED_STATUSES = new Set(["FT", "AET", "PEN", "Match Finished"]);
const LIVE_STATUSES = new Set(["1H", "HT", "2H", "ET", "P"]);
export function isLiveStatus(status: string | null | undefined): boolean {
  return typeof status === "string" && LIVE_STATUSES.has(status.trim());
}

export function isUnavailableMatchStatus(status: string | null | undefined): boolean {
  return (
    status === "Postponed" ||
    status === "Cancelled" ||
    status === "Canceled" ||
    status === "Suspended"
  );
}

export function matchStatusLabel(status: string | null | undefined): string {
  switch (status) {
    case "NS":
      return "Angesetzt";
    case "Time To Be Defined":
      return "Anstoßzeit offen";
    case "1H":
      return "1. Halbzeit";
    case "HT":
      return "Halbzeitpause";
    case "2H":
      return "2. Halbzeit";
    case "ET":
      return "Verlängerung";
    case "P":
      return "Elfmeterschießen";
    case "AET":
      return "Nach Verlängerung";
    case "PEN":
      return "Nach Elfmeterschießen";
    case "FT":
    case "Match Finished":
      return "Beendet";
    case "Postponed":
      return "Verschoben";
    case "Cancelled":
    case "Canceled":
      return "Abgesagt";
    case "Suspended":
      return "Unterbrochen";
    default:
      return status ? "Status nicht bestätigt" : "Status nicht verfügbar";
  }
}

/** OpenLigaDB meldet kein Live-Tracking. Eine vergangene Ansetzungszeit ist kein Live-Beleg. */
export type FootballMatchProgress =
  "finished" | "running" | "open" | "scheduled" | "postponed" | "cancelled" | "suspended";

export function footballMatchProgress(
  match: Pick<FootballMatch, "finished" | "kickOffUtc" | "status">,
  now = Date.now(),
): FootballMatchProgress {
  if (match.finished || (match.status && FINISHED_STATUSES.has(match.status))) return "finished";
  if (match.status === "Postponed") return "postponed";
  if (match.status === "Cancelled" || match.status === "Canceled") return "cancelled";
  if (match.status === "Suspended") return "suspended";
  if (isLiveStatus(match.status)) return "running";
  const kickoff = normalizeFootballKickoff(match.kickOffUtc);
  if (!kickoff) return "scheduled";
  return new Date(kickoff).getTime() <= now ? "open" : "scheduled";
}

/** Display only a confirmed final score or explicit live score, never the scheduled or half-time score. */
export function footballScoreSummary(match: FootballMatch) {
  const progress = footballMatchProgress(match);
  const home = reportedNonnegativeInteger(match.homeGoals);
  const away = reportedNonnegativeInteger(match.awayGoals);
  const known = home !== null && away !== null;
  const showScore = known && (progress === "finished" || progress === "running");
  const score = showScore ? `${home} : ${away}` : "– : –";
  const label =
    progress === "finished" ? "Endstand" : progress === "running" ? "Spielstand" : "Ergebnis offen";
  const outcome =
    progress === "finished" && home !== null && away !== null
      ? home === away
        ? "Unentschieden"
        : home > away
          ? `Sieg: ${match.home}`
          : `Sieg: ${match.away}`
      : null;
  return {
    score,
    label,
    outcome,
    missing: !known && (progress === "finished" || progress === "running"),
  };
}

export function footballTeamInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((part) => Array.from(part)[0] ?? "")
      .join("")
      .toLocaleUpperCase("de-DE") || "–"
  );
}

/** Date-only and ambiguous non-UTC source values must not turn into midnight or local guesses. */
export function normalizeFootballKickoff(value: unknown, assumeUtc = false): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  const parts =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/i.exec(
      raw,
    );
  if (!parts) return null;
  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const day = Number(parts[3]);
  const hour = Number(parts[4]);
  const minute = Number(parts[5]);
  const second = Number(parts[6]);
  if (
    year < 1900 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > new Date(Date.UTC(year, month, 0)).getUTCDate() ||
    hour > 23 ||
    minute > 59 ||
    (Number.isFinite(second) && second > 59)
  )
    return null;
  const explicit = /(?:Z|[+-]\d{2}:\d{2})$/i.test(raw);
  if (!explicit && !assumeUtc) return null;
  const timestamp = explicit ? raw : `${raw}Z`;
  return Number.isFinite(new Date(timestamp).getTime()) ? timestamp : null;
}

export function formatKickOff(
  kickOffUtc: string | null,
  timeZone?: string,
  includeZone = false,
): string {
  const value = normalizeFootballKickoff(kickOffUtc);
  if (!value) return "Termin offen";
  return new Intl.DateTimeFormat("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
    ...(includeZone ? { timeZoneName: "short" } : {}),
  }).format(new Date(value));
}

// A missing score is not a 0:0, and a scheduled fixture has not scored yet.
export function summarizeMatchdayGoals(
  matches: readonly Pick<FootballMatch, "finished" | "status" | "homeGoals" | "awayGoals">[],
  partial: boolean,
): { goals: number | null; scoredMatches: number; startedMatches: number; incomplete: boolean } {
  const started = matches.filter(
    (match) =>
      !isUnavailableMatchStatus(match.status) && (match.finished || isLiveStatus(match.status)),
  );
  let total = 0;
  let scoredMatches = 0;
  for (const match of started) {
    const { homeGoals, awayGoals } = match;
    if (
      homeGoals === null ||
      awayGoals === null ||
      !Number.isSafeInteger(homeGoals) ||
      !Number.isSafeInteger(awayGoals) ||
      homeGoals < 0 ||
      awayGoals < 0
    )
      continue;
    const result = total + homeGoals + awayGoals;
    if (!Number.isSafeInteger(result)) continue;
    total = result;
    scoredMatches++;
  }
  return {
    goals: scoredMatches ? total : null,
    scoredMatches,
    startedMatches: started.length,
    incomplete: partial || scoredMatches < started.length,
  };
}
