import { useCallback, useSyncExternalStore } from "react";

/**
 * Vereinswappen für Alo Sports. Zuerst zählt das Bild, das die Quelle zum Spiel mitliefert.
 * Fehlt es oder lädt es nicht, hilft das Wappen aus einem anderen geladenen Wettbewerb und
 * danach die Vereinsliste der Liga bei TheSportsDB. Alo speichert selbst keine Wappen.
 */

/** Bildbreiten, die Wikimedia für eingebundene Vorschaubilder noch ausliefert. */
const WIKIMEDIA_WIDTHS = [20, 40, 60, 120, 250, 330, 500, 960];

/** Passende kleine Fassung des Bildes; das Original bleibt als zweiter Versuch erhalten. */
export function sportsBadgeSources(url: string | null | undefined, size: number): string[] {
  if (!url?.startsWith("https://")) return [];
  const wanted = size <= 24 ? 60 : 120;
  if (/^https:\/\/(?:[\w-]+\.)?thesportsdb\.com\/images\/media\/.+\.(?:png|jpe?g)$/i.test(url))
    return [`${url}/${size <= 24 ? "tiny" : "small"}`, url];
  const thumbnail = url.match(
    /^(https:\/\/upload\.wikimedia\.org\/.+\/thumb\/.+\/(?:[\w-]+-)?)(\d+)(px-[^/]+)$/,
  );
  if (!thumbnail) return [url];
  const [, start, width, end] = thumbnail;
  // Aus einer Vektorgrafik gibt es jede Größe, aus einem Foto nur kleinere als das Original.
  const most = /\.svg\.png$/i.test(end) ? wanted : Math.min(wanted, Number(width));
  const allowed = WIKIMEDIA_WIDTHS.filter((entry) => entry <= most).at(-1) ?? 20;
  return [...new Set([`${start}${allowed}${end}`, url])];
}

const GENERIC =
  /^(?:\d{1,2}|1[89]\d\d|fc|sc|sv|bc|cf|ac|as|ss|ssc|afc|vfb|vfl|vfr|tsv|tsg|ssv|spvgg|fsv|bsc|e|v|de|club)$/;

function words(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ø/g, "o")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}
const exactKey = (name: string) => words(name).join(" ");
/** „FC Bayern München“, „Bayern München“ und die zweite Mannschaft tragen dasselbe Wappen. */
const RESERVE = /^(?:ii|u21|u23)$/;
const looseKey = (name: string) =>
  words(name)
    .filter((word) => !GENERIC.test(word) && !RESERVE.test(word))
    .join(" ");

/** Vereinsname → Wappen. Ein mehrdeutiger Kurzname liefert nichts statt eines falschen Wappens. */
export function createBadgeIndex() {
  const exact = new Map<string, string>();
  const loose = new Map<string, { team: string; url: string } | null>();
  return {
    add(names: readonly string[], url: string) {
      const team = exactKey(names[0] ?? "");
      if (!team) return;
      for (const name of names) {
        const key = exactKey(name);
        if (key && !exact.has(key)) exact.set(key, url);
        const short = looseKey(name);
        if (!short || words(name).some((word) => RESERVE.test(word))) continue;
        const known = loose.get(short);
        if (known === undefined) loose.set(short, { team, url });
        else if (known && known.team !== team) loose.set(short, null);
      }
    },
    find: (name: string) => exact.get(exactKey(name)) ?? loose.get(looseKey(name))?.url,
  };
}

/** Vereinsliste einer Liga: Name, weitere Namen und Wappen. */
export function parseSportsDbTeams(value: unknown): { names: string[]; badge: string }[] {
  const teams = (value as { teams?: unknown } | null)?.teams;
  if (!Array.isArray(teams)) return [];
  return teams.flatMap((team: Record<string, unknown> | null) => {
    const badge = team?.strBadge;
    const name = team?.strTeam;
    if (typeof badge !== "string" || !badge.startsWith("https://") || typeof name !== "string")
      return [];
    const more = typeof team?.strTeamAlternate === "string" ? team.strTeamAlternate.split(",") : [];
    const names = [name, ...more].map((entry) => entry.trim()).filter((entry) => entry.length > 2);
    return names.length > 0 ? [{ names, badge }] : [];
  });
}

/** Ligen, zu denen TheSportsDB eine Vereinsliste mit Wappen führt. */
const TEAM_LISTS: Record<string, string> = {
  bl1: "German Bundesliga",
  bl2: "German 2. Bundesliga",
  dfb: "DFB-Pokal",
  pl: "English Premier League",
  ucl: "UEFA Champions League",
  uel: "UEFA Europa League",
  laliga: "Spanish La Liga",
  seriea: "Italian Serie A",
  ligue1: "French Ligue 1",
};
export const sportsTeamListPath = (competitionId: string) =>
  TEAM_LISTS[competitionId]
    ? `search_all_teams.php?l=${encodeURIComponent(TEAM_LISTS[competitionId])}`
    : undefined;

type Named = { name: string; icon?: string | null };
type TeamListLoader = (competitionId: string) => Promise<unknown>;

let reported = createBadgeIndex();
let listed = createBadgeIndex();
let broken = new Set<string>();
let leagues = new Map<string, Set<string>>();
let requested = new Set<string>();
let loader: TeamListLoader | undefined;
const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};

/** Der Spielplan-Speicher meldet, welche Vereine er geladen hat und wie er Listen abruft. */
export function rememberSportsTeams(
  competitionId: string,
  teams: readonly Named[],
  load: TeamListLoader,
) {
  loader = load;
  for (const { name, icon } of teams) {
    const key = exactKey(name);
    if (!key) continue;
    if (icon) reported.add([name], icon);
    const known = leagues.get(key);
    if (known) known.add(competitionId);
    else leagues.set(key, new Set([competitionId]));
  }
  notify();
}

export function findSportsBadge(team: string, icon: string | null | undefined, size: number) {
  const usable = (url: string | null | undefined) =>
    sportsBadgeSources(url, size).find((source) => !broken.has(source));
  return usable(icon) ?? usable(reported.find(team)) ?? usable(listed.find(team)) ?? null;
}

/** Fragt die Vereinslisten der Ligen ab, in denen der Verein spielt, jede höchstens einmal. */
export async function requestSportsBadge(team: string) {
  const load = loader;
  if (!load) return;
  await Promise.all(
    [...(leagues.get(exactKey(team)) ?? [])].map(async (competitionId) => {
      if (requested.has(competitionId) || !sportsTeamListPath(competitionId)) return;
      requested.add(competitionId);
      const teams = parseSportsDbTeams(await load(competitionId));
      for (const { names, badge } of teams) listed.add(names, badge);
      if (teams.length > 0) notify();
    }),
  );
}

export function reportBrokenBadge(source: string) {
  broken.add(source);
  notify();
}

/** Ohne Verbindung laden auch gute Wappen nicht: Danach bekommt jedes eine neue Chance. */
export function retrySportsBadges() {
  broken = new Set();
  requested = new Set();
  notify();
}

export function resetSportsBadges() {
  reported = createBadgeIndex();
  listed = createBadgeIndex();
  leagues = new Map();
  loader = undefined;
  retrySportsBadges();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("online", retrySportsBadges);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("online", retrySportsBadges);
  };
}

export function useSportsBadge(team: string, icon: string | null | undefined, size: number) {
  const read = useCallback(() => findSportsBadge(team, icon, size), [team, icon, size]);
  return useSyncExternalStore(subscribe, read, read);
}
