import {
  FOOTBALL_LEAGUES,
  FOOTBALL_OPENLIGADB_COMPETITIONS,
  currentFootballSeason,
  isClickableFootballMatch,
  type FootballMatch,
} from "@/lib/football";

/** Ein Wettbewerb in Alo Sports, gleich aus welcher der beiden Quellen er kommt. */
export type SportsCompetition = {
  id: string;
  name: string;
  /** Land oder Verband, wie es über dem Wettbewerb steht. */
  area: string;
  monogram: string;
  source: "OpenLigaDB" | "TheSportsDB";
  datasets: { shortcut: string; season: number; label: string }[];
  sportsDbId?: string;
  hasTable: boolean;
  /** Letzter Spieltag einer Liga; null bei Pokalrunden und Länderspielen. */
  maxMatchday: number | null;
};

export type SportsMatch = FootballMatch & {
  competitionId: string;
  /** Datensatz der Quelle: Kürzel bei OpenLigaDB, sonst die Kennung des Wettbewerbs. */
  dataset: string;
  datasetLabel: string;
  season: number;
};

const AREAS: Record<string, [area: string, monogram: string]> = {
  bl1: ["Deutschland", "BL"],
  bl2: ["Deutschland", "2."],
  bl3: ["Deutschland", "3."],
  dfb: ["Deutschland", "DP"],
  ucl: ["Europa", "CL"],
  uel: ["Europa", "EL"],
  uecl: ["Europa", "EC"],
  pl: ["England", "PL"],
  laliga: ["Spanien", "LL"],
  seriea: ["Italien", "SA"],
  ligue1: ["Frankreich", "L1"],
  nationalelf: ["Länderspiele", "DE"],
};

/** Reihenfolge der Karten auf der Startseite und in der Ligaliste. */
const ORDER = [
  "bl1",
  "ucl",
  "dfb",
  "bl2",
  "pl",
  "laliga",
  "seriea",
  "ligue1",
  "uel",
  "uecl",
  "nationalelf",
  "bl3",
];

export function sportsCompetitions(now = new Date()): SportsCompetition[] {
  const season = currentFootballSeason(now);
  const all: SportsCompetition[] = [
    ...FOOTBALL_OPENLIGADB_COMPETITIONS.map((entry) => ({
      id: entry.id,
      name: entry.label,
      area: AREAS[entry.id]?.[0] ?? "",
      monogram: AREAS[entry.id]?.[1] ?? entry.shortLabel,
      source: "OpenLigaDB" as const,
      datasets: entry.datasets.map((dataset) => ({
        shortcut: dataset.shortcut,
        season: dataset.season === "auto" ? season : dataset.season,
        label: dataset.label,
      })),
      hasTable: entry.hasTable,
      maxMatchday: entry.maxMatchday,
    })),
    // Die Premier League hat bei OpenLigaDB den vollständigen Spielplan, die Länderspiele ebenso.
    ...FOOTBALL_LEAGUES.filter(
      (entry) => entry.source === "sportsdb" && !["premier", "deutschland"].includes(entry.id),
    ).map((entry) => ({
      id: entry.id,
      name: entry.name,
      area: AREAS[entry.id]?.[0] ?? "",
      monogram: AREAS[entry.id]?.[1] ?? entry.name.slice(0, 2),
      source: "TheSportsDB" as const,
      datasets: [{ shortcut: entry.id, season, label: entry.name }],
      sportsDbId: entry.sportsDbId,
      hasTable: entry.hasTable,
      maxMatchday: null,
    })),
  ];
  return all.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
}

/** Findet den Wettbewerb zu seiner Kennung oder zum Kürzel eines Datensatzes aus alten Links. */
export function sportsCompetition(
  id: string | null | undefined,
  now = new Date(),
): SportsCompetition | undefined {
  if (!id) return undefined;
  const wanted = id === "premier" ? "pl" : id === "deutschland" ? "nationalelf" : id;
  return sportsCompetitions(now).find(
    (entry) => entry.id === wanted || entry.datasets.some((dataset) => dataset.shortcut === wanted),
  );
}

/**
 * Unvollständige Spiele (fehlende ID oder Teams) bekommen bewusst keinen Link,
 * sonst entstehen tote Adressen wie /match/undefined.
 */
export function sportsMatchLink(match: SportsMatch) {
  const id = String(match.id ?? "");
  if (!isClickableFootballMatch(match) || !/^[1-9]\d{0,14}$/.test(id)) return undefined;
  return {
    to: "/match/$matchId" as const,
    params: { matchId: id },
    search: { comp: match.dataset, season: match.season },
  };
}
