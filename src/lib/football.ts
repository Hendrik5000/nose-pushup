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
  halfTime?: { home: number; away: number } | null;
  scorers?: FootballMatchScorer[];
};

export type FootballMatchScorer = {
  name: string;
  minute: number | null;
  own: boolean;
  overtime: boolean;
  team: "home" | "away";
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

export function formatFootballScorer(scorer: FootballMatchScorer): string {
  const minute = scorer.minute !== null ? ` ${scorer.minute}'.` : ".";
  const tags = [scorer.own ? "Eigentor" : null, scorer.overtime ? "n. V." : null]
    .filter((tag): tag is string => tag !== null)
    .join(", ");
  return `${scorer.name}${minute}${tags ? ` (${tags})` : ""}`;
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

function goalsOf(entry: Record<string, unknown>): { home: number; away: number } | null {
  const results = Array.isArray(entry.matchResults) ? entry.matchResults : [];
  if (results.length === 0) return null;
  const chosen =
    results.find((candidate) => asRecord(candidate).resultTypeID === 2) ??
    results[results.length - 1];
  const result = asRecord(chosen);
  const home = numberOf(result.pointsTeam1);
  const away = numberOf(result.pointsTeam2);
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null;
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
      const halfTime =
        results.length > 0 &&
        typeof halfTimeEntry.pointsTeam1 === "number" &&
        typeof halfTimeEntry.pointsTeam2 === "number"
          ? { home: halfTimeEntry.pointsTeam1, away: halfTimeEntry.pointsTeam2 }
          : null;
      const iconOf = (team: Record<string, unknown>): string | null => {
        const url = team.teamIconUrl;
        return typeof url === "string" && url.startsWith("https://") ? url : null;
      };
      const scorers = Array.isArray(entry.goals)
        ? (entry.goals.flatMap((rawGoal): FootballMatchScorer[] => {
            const goal = asRecord(rawGoal);
            const name = typeof goal.goalGetterName === "string" ? goal.goalGetterName : "";
            if (!name) return [];
            const scoringTeamId = numberOf(goal.scoringTeamId);
            const homeId = numberOf(asRecord(home).teamId);
            const awayId = numberOf(asRecord(away).teamId);
            return [
              {
                name,
                minute: typeof goal.matchMinute === "number" ? goal.matchMinute : null,
                own: goal.isOwnGoal === true,
                overtime: goal.isOvertime === true,
                team:
                  scoringTeamId && scoringTeamId === awayId && awayId !== homeId ? "away" : "home",
                scoreHome:
                  typeof goal.scoreTeam1 === "number"
                    ? goal.scoreTeam1
                    : Number.isFinite(Number(goal.scoreTeam1))
                      ? Number(goal.scoreTeam1)
                      : null,
                scoreAway:
                  typeof goal.scoreTeam2 === "number"
                    ? goal.scoreTeam2
                    : Number.isFinite(Number(goal.scoreTeam2))
                      ? Number(goal.scoreTeam2)
                      : null,
              },
            ];
          }) as FootballMatchScorer[])
        : [];
      const kickOffUtc =
        typeof entry.matchDateTimeUTC === "string"
          ? entry.matchDateTimeUTC
          : typeof entry.matchDateTime === "string"
            ? entry.matchDateTime
            : null;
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
          homeIcon: iconOf(home),
          awayIcon: iconOf(away),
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

function scoreOf(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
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
      const status = typeof entry.strStatus === "string" ? entry.strStatus : "";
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
        kickOffUtc: timestamp ? `${timestamp}Z` : null,
        finished: status === "FT" || status === "Match Finished",
        homeGoals: scoreOf(entry.intHomeScore),
        awayGoals: scoreOf(entry.intAwayScore),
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
      };
    })
    .filter((row) => row.name.trim().length > 0)
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
    .map((row, index) => ({ ...row, position: index + 1 }));
}

const FINISHED_STATUSES = new Set(["FT", "AET", "PEN", "Match Finished"]);
const SCHEDULED_STATUSES = new Set([
  "NS",
  "",
  "Postponed",
  "Cancelled",
  "Canceled",
  "Time To Be Defined",
]);

export function isLiveStatus(status: string | null | undefined): boolean {
  if (!status) return false;
  return !FINISHED_STATUSES.has(status) && !SCHEDULED_STATUSES.has(status);
}

export function matchStatusLabel(status: string | null | undefined): string {
  switch (status) {
    case "NS":
      return "Angesetzt";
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
      return status || "Angesetzt";
  }
}

/**
 * Ehrlicher Laufend-Status: OpenLigaDB meldet kein Live-Tracking (nur Ansetzungszeit
 * und "beendet"-Flag). "Läuft" wird deshalb PURE aus der Ansetzungszeit abgeleitet:
 * Spiel gestartet laut Plan, aber noch nicht als beendet gemeldet — innerhalb eines
 * großzügigen 2-Stunden-Fensters (inkl. Halbzeit/Verlängerung/Puffer). Danach gilt ein
 * nicht-beendetes Spiel ehrlich als "Offen" statt als Live-Claim.
 */
export const FOOTBALL_RUNNING_WINDOW_MS = 2 * 60 * 60 * 1000;

export type FootballMatchProgress = "finished" | "running" | "open" | "scheduled";

export function footballMatchProgress(
  match: Pick<FootballMatch, "finished" | "kickOffUtc">,
  now = Date.now(),
): FootballMatchProgress {
  if (match.finished) return "finished";
  if (!match.kickOffUtc) return "scheduled";
  const kickOff = new Date(match.kickOffUtc).getTime();
  if (Number.isNaN(kickOff)) return "scheduled";
  if (now < kickOff) return "scheduled";
  if (now - kickOff <= FOOTBALL_RUNNING_WINDOW_MS) return "running";
  return "open";
}

export function formatKickOff(kickOffUtc: string | null): string {
  if (!kickOffUtc) return "Termin offen";
  const date = new Date(kickOffUtc);
  if (Number.isNaN(date.getTime())) return "Termin offen";
  return new Intl.DateTimeFormat("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
