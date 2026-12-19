import { nationalApiUrl, type FootballMatch } from "./football";

export type FootballMatchStatistic = {
  key: string;
  label: string;
  home: number;
  away: number;
  unit: "" | "%";
};

const supported = new Map([
  ["ball possession", ["possession", "Ballbesitz"]],
  ["total shots", ["shots", "Schüsse"]],
  ["shots on goal", ["on-target", "Schüsse aufs Tor"]],
  ["shots on target", ["on-target", "Schüsse aufs Tor"]],
  ["corner kicks", ["corners", "Ecken"]],
  ["fouls", ["fouls", "Fouls"]],
  ["saves", ["saves", "Paraden"]],
  ["goalkeeper saves", ["saves", "Paraden"]],
  ["yellow cards", ["yellow", "Gelbe Karten"]],
  ["red cards", ["red", "Rote Karten"]],
]);
const priority = ["possession", "shots", "on-target", "corners", "fouls", "saves", "yellow", "red"];

const rec = (value: unknown) =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};
const count = (value: unknown, percent = false) => {
  const raw =
    typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
  if (!(percent ? /^\d{1,3}(?:\.\d{1,2})?%?$/ : /^\d{1,5}$/).test(raw)) return null;
  const n = Number(raw.replace(/%$/, ""));
  return Number.isFinite(n) && n >= 0 && (!percent || n <= 100) ? n : null;
};

export function sportsDbEventStatsPath(id: string) {
  return /^[1-9]\d{0,14}$/.test(id) ? `lookupeventstats.php?id=${id}` : null;
}

export function parseSportsDbMatchStats(
  payload: unknown,
  eventId: string,
): FootballMatchStatistic[] {
  const input = rec(payload).eventstats;
  if (!Array.isArray(input) || !sportsDbEventStatsPath(eventId)) return [];
  const output = new Map<string, FootballMatchStatistic>();
  for (const raw of input.slice(0, 100)) {
    const row = rec(raw);
    if (String(row.idEvent) !== eventId || typeof row.strStat !== "string") continue;
    const field = supported.get(row.strStat.trim().toLowerCase());
    if (!field) continue;
    const [key, label] = field;
    if (output.has(key)) continue;
    const percent = key === "possession";
    const home = count(row.intHome, percent);
    const away = count(row.intAway, percent);
    if (home === null || away === null || (percent && Math.abs(home + away - 100) > 1)) continue;
    output.set(key, { key, label, home, away, unit: percent ? "%" : "" });
  }
  return priority.flatMap((key) => {
    const entry = output.get(key);
    return entry ? [entry] : [];
  });
}

export function scoreboardStatistics(
  match: Pick<FootballMatch, "finished" | "homeGoals" | "awayGoals" | "halfTime">,
) {
  const stats: FootballMatchStatistic[] = [];
  if (match.finished && match.homeGoals !== null && match.awayGoals !== null) {
    stats.push({
      key: "goals",
      label: "Tore",
      home: match.homeGoals,
      away: match.awayGoals,
      unit: "",
    });
  }
  if (match.halfTime) {
    stats.push({ key: "half-time", label: "Halbzeit", ...match.halfTime, unit: "" });
  }
  return stats;
}
export async function loadSportsDbMatchStats(eventId: string) {
  const path = sportsDbEventStatsPath(eventId);
  if (!path) return [];
  const res = await fetch(nationalApiUrl(path), {
    signal: AbortSignal.timeout(8000),
    credentials: "omit",
  });
  if (!res.ok) throw new Error("Stats unavailable");
  return parseSportsDbMatchStats(await res.json(), eventId);
}
