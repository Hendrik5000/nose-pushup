import { nationalApiUrl, type FootballMatch } from "./football";

export type FootballMatchStatistic = {
  key: string;
  label: string;
  home: number;
  away: number;
  unit: "" | "%";
};

export type MatchStatisticsSnapshot = {
  source: "TheSportsDB";
  eventId: string;
  confirmedAt: number;
  stats: readonly FootballMatchStatistic[];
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
  const conflicts = new Set<string>();
  for (const raw of input.slice(0, 100)) {
    const row = rec(raw);
    if (String(row.idEvent) !== eventId || typeof row.strStat !== "string") continue;
    const field = supported.get(row.strStat.trim().toLowerCase());
    if (!field) continue;
    const [key, label] = field;
    if (conflicts.has(key)) continue;
    const percent = key === "possession";
    const home = count(row.intHome, percent);
    const away = count(row.intAway, percent);
    if (home === null || away === null || (percent && Math.abs(home + away - 100) > 1)) continue;
    const previous = output.get(key);
    if (previous && (previous.home !== home || previous.away !== away)) {
      output.delete(key);
      conflicts.add(key);
      continue;
    }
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
  if (
    match.finished &&
    match.homeGoals !== null &&
    match.awayGoals !== null &&
    count(match.homeGoals) !== null &&
    count(match.awayGoals) !== null
  ) {
    stats.push({
      key: "goals",
      label: "Tore",
      home: match.homeGoals,
      away: match.awayGoals,
      unit: "",
    });
  }
  if (
    match.halfTime &&
    count(match.halfTime.home) !== null &&
    count(match.halfTime.away) !== null
  ) {
    stats.push({ key: "half-time", label: "Halbzeit", ...match.halfTime, unit: "" });
  }
  return stats;
}
/** Rings show two comparable values, not an invented third rate. */
export function statisticHomeShare(stat: FootballMatchStatistic): number | null {
  const total = stat.home + stat.away;
  return Number.isFinite(total) && stat.home >= 0 && stat.away >= 0 && total > 0
    ? (stat.home / total) * 100
    : null;
}

export function groupFootballMatchStatistics(stats: readonly FootballMatchStatistic[]) {
  const primary = new Set(["possession", "shots", "on-target"]);
  return {
    primary: stats.filter((stat) => primary.has(stat.key)),
    play: stats.filter((stat) => ["corners", "fouls"].includes(stat.key)),
    discipline: stats.filter((stat) => ["yellow", "red"].includes(stat.key)),
    goalkeeper: stats.filter((stat) => stat.key === "saves"),
  };
}

export async function loadSportsDbMatchStats(eventId: string, signal?: AbortSignal) {
  const path = sportsDbEventStatsPath(eventId);
  if (!path) return [];
  const controller = new AbortController();
  if (signal?.aborted) throw new Error("Stats cancelled");
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort = () => {};
  try {
    const payload = await Promise.race([
      (async () => {
        const res = await fetch(nationalApiUrl(path), {
          signal: controller.signal,
          credentials: "omit",
        });
        if (!res.ok) throw new Error("Stats unavailable");
        return (await res.json()) as unknown;
      })(),
      new Promise<never>((_, reject) => {
        abort = () => {
          controller.abort();
          reject(new Error("Stats cancelled"));
        };
        signal?.addEventListener("abort", abort, { once: true });
        if (signal?.aborted) abort();
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("Stats timeout"));
        }, 8000);
      }),
    ]);
    const input = rec(payload).eventstats;
    if (input !== null && !Array.isArray(input)) throw new Error("Stats response invalid");
    return parseSportsDbMatchStats(payload, eventId);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
