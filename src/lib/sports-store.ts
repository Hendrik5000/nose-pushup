import { onPageRefresh } from "./page-refresh";
import { useEffect, useSyncExternalStore } from "react";
import {
  FOOTBALL_FETCH_TIMEOUT_MS,
  footballApiUrl,
  footballCompetitionMatchPath,
  footballCompetitionTablePath,
  nationalApiUrl,
  parseFootballMatches,
  parseFootballTable,
  parseNationalEvents,
  parseSportsDbTable,
  sportsDbLeagueEventsPath,
  sportsDbLeagueResultsPath,
  sportsDbSeason,
  sportsDbTablePath,
  type FootballMatch,
  type FootballTableRow,
} from "@/lib/football";
import {
  rememberSportsTeams,
  resetSportsBadges,
  retrySportsBadges,
  sportsTeamListPath,
} from "@/lib/sports-badges";
import { needsSportsRefresh } from "@/lib/sports-days";
import { sportsCompetition, type SportsCompetition, type SportsMatch } from "@/lib/sports-catalog";
import { isSportsResponseValid, type SportsResponseShape } from "@/lib/sports-refresh-status";
import { fetchSportsDbJson } from "@/lib/sportsdb-client";
import { SPORTS_DB_BASE } from "@/lib/sportsdb-policy";

/**
 * Spielpläne für alle Ansichten von Alo Sports. Ein geladener Spielplan bleibt für diesen
 * Besuch im Speicher, damit Tageswechsel, Ligaseite und Spielseite nicht jedes Mal neu laden.
 */
export type SportsEntry<T> = {
  state: "loading" | "ready" | "failed";
  value: T;
  /** Mindestens ein Teil der Quelle hat nicht geantwortet. */
  partial: boolean;
  confirmedAt: number | null;
};

const FRESH_MS = 5 * 60_000;
const PARALLEL = 4;

const entries = new Map<string, SportsEntry<unknown>>();
const running = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
let version = 0;

function publish(key: string, entry: SportsEntry<unknown>) {
  entries.set(key, entry);
  version++;
  for (const listener of listeners) listener();
}

let active = 0;
const waiting: (() => void)[] = [];
async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (active >= PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  try {
    return await task();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

/** Antwort und Inhalt sind zeitlich begrenzt: Auf Mobilfunk antwortet mancher Abruf sonst nie. */
export async function fetchSportsJson(
  url: string,
  shape: SportsResponseShape = "array",
): Promise<{ ok: boolean; value: unknown }> {
  return limited(async () => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const value: unknown = await Promise.race([
        (async () => {
          const host = new URL(url).hostname;
          if (host === "thesportsdb.com" || host.endsWith(".thesportsdb.com")) {
            const prefix = SPORTS_DB_BASE + "/";
            return url.startsWith(prefix)
              ? fetchSportsDbJson(url.slice(prefix.length), controller.signal)
              : undefined;
          }
          const response = await fetch(url, { signal: controller.signal, credentials: "omit" });
          return response.ok ? ((await response.json()) as unknown) : undefined;
        })(),
        new Promise<undefined>((resolve) => {
          timer = setTimeout(() => {
            controller.abort();
            resolve(undefined);
          }, FOOTBALL_FETCH_TIMEOUT_MS);
        }),
      ]);
      return isSportsResponseValid(value, shape) ? { ok: true, value } : { ok: false, value: null };
    } catch {
      return { ok: false, value: null };
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  });
}

function tag(
  matches: FootballMatch[],
  competition: SportsCompetition,
  dataset: SportsCompetition["datasets"][number],
): SportsMatch[] {
  return matches.map((match) => ({
    ...match,
    competitionId: competition.id,
    dataset: dataset.shortcut,
    datasetLabel: dataset.label,
    season: dataset.season,
  }));
}

function unique(matches: SportsMatch[]) {
  const seen = new Set<string>();
  return matches.filter((match) => {
    const key = `${match.dataset}:${match.id}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}

const loadTeamList = async (competitionId: string) => {
  const path = sportsTeamListPath(competitionId);
  return path ? (await fetchSportsJson(nationalApiUrl(path), "teams")).value : null;
};

async function loadMatches(competition: SportsCompetition, current: boolean) {
  const parts = await Promise.all(
    competition.source === "TheSportsDB"
      ? [sportsDbLeagueEventsPath, sportsDbLeagueResultsPath].map(async (path) => {
          const { ok, value } = await fetchSportsJson(
            nationalApiUrl(path(competition.sportsDbId ?? "")),
            "events",
          );
          return {
            ok,
            matches: tag(parseNationalEvents(value), competition, competition.datasets[0]),
          };
        })
      : competition.datasets.map(async (dataset) => {
          const { ok, value } = await fetchSportsJson(
            footballApiUrl(
              // Ohne Saison antwortet OpenLigaDB nur mit dem laufenden Spieltag.
              current
                ? `getmatchdata/${dataset.shortcut}`
                : footballCompetitionMatchPath(dataset.shortcut, dataset.season),
            ),
          );
          return { ok, matches: tag(parseFootballMatches(value), competition, dataset) };
        }),
  );
  return {
    ok: parts.some((part) => part.ok),
    partial: parts.some((part) => !part.ok),
    matches: unique(parts.flatMap((part) => part.matches)),
  };
}

/** „bl1“ ist die laufende Saison, „bl1@2025“ dieselbe Liga in einer früheren. */
function resolve(id: string): SportsCompetition | undefined {
  const [name, season] = id.split("@");
  const competition = sportsCompetition(name);
  return competition && season
    ? {
        ...competition,
        datasets: competition.datasets.map((dataset) => ({ ...dataset, season: Number(season) })),
      }
    : competition;
}

const matchesKey = (id: string) => `matches:${id}`;
const tableKey = (id: string) => `table:${id}`;

function start(key: string, task: () => Promise<void>) {
  const pending = running.get(key);
  if (pending) return pending;
  const next = task().finally(() => running.delete(key));
  running.set(key, next);
  return next;
}

const isFresh = (entry: SportsEntry<unknown> | undefined, now = Date.now()) =>
  entry?.state === "ready" &&
  !entry.partial &&
  entry.confirmedAt !== null &&
  now - entry.confirmedAt < FRESH_MS;

export function loadSportsMatches(id: string, force = false): Promise<void> {
  const key = matchesKey(id);
  const competition = resolve(id);
  if (!competition || (!force && isFresh(entries.get(key)))) return Promise.resolve();
  if (force) retrySportsBadges();
  return start(key, async () => {
    const before = entries.get(key) as SportsEntry<SportsMatch[]> | undefined;
    if (!before || before.state === "failed")
      publish(key, { state: "loading", value: [], partial: false, confirmedAt: null });
    const result = await loadMatches(competition, false);
    rememberSportsTeams(
      competition.id,
      result.matches.flatMap((match) => [
        { name: match.home, icon: match.homeIcon },
        { name: match.away, icon: match.awayIcon },
      ]),
      loadTeamList,
    );
    const keep = !result.ok && before?.state === "ready";
    publish(key, {
      state: result.ok || keep ? "ready" : "failed",
      value: keep ? before.value : result.matches,
      partial: result.partial,
      confirmedAt: result.partial ? (before?.confirmedAt ?? null) : Date.now(),
    } satisfies SportsEntry<SportsMatch[]>);
  });
}

/** Aktualisiert nur den laufenden Spieltag, statt die ganze Saison noch einmal zu laden. */
export function refreshSportsMatches(id: string): Promise<void> {
  const key = matchesKey(id);
  const competition = resolve(id);
  const before = entries.get(key) as SportsEntry<SportsMatch[]> | undefined;
  if (!competition || before?.state !== "ready") return loadSportsMatches(id, true);
  return start(key, async () => {
    const result = await loadMatches(competition, true);
    if (!result.ok) {
      publish(key, { ...before, partial: true });
      return;
    }
    const updates = new Map(
      result.matches.map((match) => [`${match.dataset}:${match.id}`, match] as const),
    );
    publish(key, {
      ...before,
      value: before.value.map((match) => updates.get(`${match.dataset}:${match.id}`) ?? match),
      partial: result.partial,
      confirmedAt: result.partial ? before.confirmedAt : Date.now(),
    });
  });
}

export function loadSportsTable(id: string, force = false): Promise<void> {
  const key = tableKey(id);
  const competition = resolve(id);
  if (!competition?.hasTable || (!force && isFresh(entries.get(key)))) return Promise.resolve();
  return start(key, async () => {
    const before = entries.get(key) as SportsEntry<FootballTableRow[]> | undefined;
    if (!before || before.state === "failed")
      publish(key, { state: "loading", value: [], partial: false, confirmedAt: null });
    const dataset = competition.datasets[0];
    const { ok, value } =
      competition.source === "TheSportsDB"
        ? await fetchSportsJson(
            nationalApiUrl(sportsDbTablePath(competition.sportsDbId ?? "", sportsDbSeason())),
            "table",
          )
        : await fetchSportsJson(
            footballApiUrl(footballCompetitionTablePath(dataset.shortcut, dataset.season)),
          );
    const rows =
      competition.source === "TheSportsDB" ? parseSportsDbTable(value) : parseFootballTable(value);
    rememberSportsTeams(competition.id, rows, loadTeamList);
    const keep = !ok && before?.state === "ready";
    publish(key, {
      state: ok || keep ? "ready" : "failed",
      value: keep ? before.value : rows,
      partial: !ok,
      confirmedAt: ok ? Date.now() : (before?.confirmedAt ?? null),
    } satisfies SportsEntry<FootballTableRow[]>);
  });
}

/** Einzelnes Spiel von TheSportsDB, falls es nicht mehr in der kurzen Ligaliste steht. */
export async function loadSportsDbMatch(id: string, competition: SportsCompetition) {
  if (!/^[1-9]\d{0,14}$/.test(id)) return undefined;
  const { value } = await fetchSportsJson(nationalApiUrl(`lookupevent.php?id=${id}`), "events");
  return tag(parseNationalEvents(value), competition, competition.datasets[0]).find(
    (match) => String(match.id) === id,
  );
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const snapshot = () => version;

const LOADING: SportsEntry<never[]> = {
  state: "loading",
  value: [],
  partial: false,
  confirmedAt: null,
};

/** Lädt die Spielpläne der Wettbewerbe nacheinander und meldet jeden, sobald er da ist. */
export function useSportsMatches(ids: readonly string[]): Map<string, SportsEntry<SportsMatch[]>> {
  useSyncExternalStore(subscribe, snapshot, snapshot);
  const list = ids.join(",");
  useEffect(() => {
    const wanted = list.split(",").filter(Boolean);
    for (const id of wanted) void loadSportsMatches(id);
    return onPageRefresh(() => Promise.all(wanted.map((id) => loadSportsMatches(id, true))));
  }, [list]);
  return new Map(ids.map((id) => [id, readSportsMatches(id)]));
}

export function useSportsTable(id: string | undefined): SportsEntry<FootballTableRow[]> {
  useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => {
    if (!id) return;
    void loadSportsTable(id);
    return onPageRefresh(() => loadSportsTable(id, true));
  }, [id]);
  return id ? readSportsTable(id) : LOADING;
}

export const SPORTS_REFRESH_INTERVAL_MS = 60_000;

/**
 * Fragt jede Minute nach, aber nur im sichtbaren Tab und nur für Wettbewerbe,
 * in denen gerade ein Spiel ansteht oder läuft. Beendete Spieltage bleiben unangetastet.
 */
export function useSportsAutoRefresh(ids: readonly string[]) {
  const list = ids.join(",");
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      for (const id of list.split(",").filter(Boolean)) {
        const entry = entries.get(matchesKey(id)) as SportsEntry<SportsMatch[]> | undefined;
        if (entry?.value.some((match) => needsSportsRefresh(match))) void refreshSportsMatches(id);
      }
    }, SPORTS_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [list]);
}

/** Aktueller Stand ohne Abruf, für Tests und für Code außerhalb von Komponenten. */
export const readSportsMatches = (id: string) =>
  (entries.get(matchesKey(id)) as SportsEntry<SportsMatch[]> | undefined) ?? LOADING;
export const readSportsTable = (id: string) =>
  (entries.get(tableKey(id)) as SportsEntry<FootballTableRow[]> | undefined) ?? LOADING;
export function resetSportsStore() {
  entries.clear();
  running.clear();
  resetSportsBadges();
}
