import {
  footballMatchProgress,
  matchStatusLabel,
  normalizeFootballKickoff,
  type FootballMatch,
} from "@/lib/football";

/** Kalendertag in der Zeitzone des Geräts, als „2026-12-28“. */
export function sportsDayKey(value: Date | string | null): string | null {
  const date =
    typeof value === "string" ? new Date(normalizeFootballKickoff(value) ?? NaN) : (value ?? null);
  if (!date || !Number.isFinite(date.getTime())) return null;
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Mittags gerechnet, damit die Zeitumstellung keinen Tag verschluckt. */
export function sportsDayDate(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function shiftSportsDay(key: string, days: number): string {
  const date = sportsDayDate(key);
  date.setDate(date.getDate() + days);
  return sportsDayKey(date)!;
}

export function isSportsDay(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    sportsDayKey(sportsDayDate(value)) === value
  );
}

export function sportsDayLabel(key: string, today: string, long = false): string {
  if (key === today) return "Heute";
  if (key === shiftSportsDay(today, -1)) return "Gestern";
  if (key === shiftSportsDay(today, 1)) return "Morgen";
  const date = sportsDayDate(key);
  const label = new Intl.DateTimeFormat("de-DE", {
    weekday: long ? "long" : "short",
    day: "numeric",
    month: long ? "long" : "short",
    ...(date.getFullYear() === sportsDayDate(today).getFullYear() ? {} : { year: "numeric" }),
  }).format(date);
  return long ? label : label.replace(/^(\p{L}+)\.?,/u, "$1");
}

export function sportsKickoffTime(kickOffUtc: string | null): string | null {
  const value = normalizeFootballKickoff(kickOffUtc);
  return value
    ? new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" }).format(
        new Date(value),
      )
    : null;
}

const time = (match: Pick<FootballMatch, "kickOffUtc">) => {
  const value = normalizeFootballKickoff(match.kickOffUtc);
  return value ? new Date(value).getTime() : null;
};

export function matchesOnSportsDay<T extends FootballMatch>(matches: readonly T[], key: string) {
  return matches.filter((match) => sportsDayKey(match.kickOffUtc) === key);
}

/** Der nächste Tag davor und danach, an dem laut Quelle gespielt wird. */
export function neighbourSportsDays(matches: readonly FootballMatch[], key: string) {
  let before: string | null = null;
  let after: string | null = null;
  for (const match of matches) {
    const day = sportsDayKey(match.kickOffUtc);
    if (!day) continue;
    if (day < key && (!before || day > before)) before = day;
    if (day > key && (!after || day < after)) after = day;
  }
  return { before, after };
}

export type SportsMatchState = {
  tone: "live" | "done" | "open" | "planned";
  /** Kurze Angabe am Zeilenanfang; leer, solange das Spiel nur angesetzt ist. */
  short: string;
  long: string;
  hint?: string;
};

const LIVE_SHORT: Record<string, string> = {
  "1H": "1. HZ",
  HT: "Pause",
  "2H": "2. HZ",
  ET: "Verl.",
  P: "Elfm.",
};

/** Laufend heißt nur, was die Quelle als laufend meldet. Eine Spielminute liefert keine der Quellen. */
export function sportsMatchState(match: FootballMatch, now = Date.now()): SportsMatchState {
  switch (footballMatchProgress(match, now)) {
    case "finished":
      return match.status === "AET" || match.status === "PEN"
        ? {
            tone: "done",
            short: match.status === "AET" ? "n. V." : "n. E.",
            long: matchStatusLabel(match.status),
          }
        : { tone: "done", short: "Ende", long: "Beendet" };
    case "running":
      return {
        tone: "live",
        short: LIVE_SHORT[match.status?.trim() ?? ""] ?? "Live",
        long: matchStatusLabel(match.status),
      };
    case "open":
      return {
        tone: "open",
        short: "Offen",
        long: "Ergebnis offen",
        hint: "Anstoßzeit verstrichen; Status nicht bestätigt. Die Quelle bietet kein Live-Tracking.",
      };
    case "postponed":
      return { tone: "open", short: "Versch.", long: "Verschoben" };
    case "cancelled":
      return { tone: "open", short: "Abges.", long: "Abgesagt" };
    case "suspended":
      return { tone: "open", short: "Unterbr.", long: "Unterbrochen" };
    default:
      return { tone: "planned", short: "", long: "Angesetzt" };
  }
}

/** Nur um den Anpfiff herum lohnt eine erneute Abfrage: 15 Minuten vorher bis 4 Stunden danach. */
export function needsSportsRefresh(match: FootballMatch, now = Date.now()): boolean {
  if (footballMatchProgress(match, now) === "finished") return false;
  const start = time(match);
  return start !== null && now > start - 15 * 60_000 && now < start + 4 * 3_600_000;
}

export type SportsFormEntry<T extends FootballMatch = FootballMatch> = {
  match: T;
  result: "S" | "U" | "N";
  opponent: string;
};

/** Die letzten bestätigten Ergebnisse eines Teams, ältestes zuerst. */
export function sportsTeamForm<T extends FootballMatch>(
  matches: readonly T[],
  team: string,
  before?: FootballMatch,
  limit = 5,
): SportsFormEntry<T>[] {
  const end = before ? time(before) : null;
  return matches
    .filter((match) => {
      if (match.home !== team && match.away !== team) return false;
      if (footballMatchProgress(match) !== "finished") return false;
      if (match.homeGoals === null || match.awayGoals === null) return false;
      const at = time(match);
      return at !== null && match.id !== before?.id && (end === null || at < end);
    })
    .sort((a, b) => time(a)! - time(b)!)
    .slice(-limit)
    .map((match) => {
      const home = match.home === team;
      const difference = (match.homeGoals! - match.awayGoals!) * (home ? 1 : -1);
      return {
        match,
        result: difference > 0 ? "S" : difference < 0 ? "N" : "U",
        opponent: home ? match.away : match.home,
      };
    });
}

export function sportsNextMatch<T extends FootballMatch>(
  matches: readonly T[],
  team: string,
  now = Date.now(),
): T | undefined {
  return matches
    .filter((match) => {
      const at = time(match);
      return (
        (match.home === team || match.away === team) &&
        at !== null &&
        at > now &&
        footballMatchProgress(match, now) === "scheduled"
      );
    })
    .sort((a, b) => time(a)! - time(b)!)[0];
}

/** Bisherige Begegnungen derselben beiden Teams im geladenen Wettbewerb, neueste zuerst. */
export function sportsMeetings<T extends FootballMatch>(matches: readonly T[], match: T): T[] {
  const pair = [match.home, match.away].sort().join("\n");
  return matches
    .filter(
      (entry) =>
        entry.id !== match.id &&
        [entry.home, entry.away].sort().join("\n") === pair &&
        footballMatchProgress(entry) === "finished",
    )
    .sort((a, b) => (time(b) ?? 0) - (time(a) ?? 0));
}

/** Spiele nach Kalendertag gruppiert, in zeitlicher Reihenfolge; ohne Termin am Ende. */
export function groupSportsDays<T extends FootballMatch>(matches: readonly T[]) {
  const days = new Map<string, T[]>();
  for (const match of [...matches].sort((a, b) => (time(a) ?? Infinity) - (time(b) ?? Infinity))) {
    const key = sportsDayKey(match.kickOffUtc) ?? "";
    days.set(key, [...(days.get(key) ?? []), match]);
  }
  return [...days].map(([day, entries]) => ({ day: day || null, matches: entries }));
}

export type SportsRound<T extends FootballMatch> = { key: string; label: string; matches: T[] };

/** Spieltage oder Runden eines Wettbewerbs. Ohne Rundenangabe der Quelle: Ergebnisse und Termine. */
export function sportsRounds<T extends FootballMatch & { dataset: string; datasetLabel: string }>(
  matches: readonly T[],
  now = Date.now(),
): SportsRound<T>[] {
  if (matches.every((match) => match.groupOrder === 0)) {
    const past = matches.filter((match) => (time(match) ?? Infinity) < now);
    const next = matches.filter((match) => !past.includes(match));
    return [
      { key: "past", label: "Letzte Ergebnisse", matches: past },
      { key: "next", label: "Nächste Spiele", matches: next },
    ].filter((round) => round.matches.length > 0);
  }
  const severalSets = new Set(matches.map((match) => match.dataset)).size > 1;
  const rounds = new Map<string, SportsRound<T> & { order: number }>();
  for (const match of matches) {
    const key = `${match.dataset}:${match.groupOrder}`;
    const name = match.groupName || `${match.groupOrder}. Spieltag`;
    const round = rounds.get(key) ?? {
      key,
      label: severalSets ? `${match.datasetLabel} · ${name}` : name,
      matches: [],
      order: match.groupOrder,
    };
    round.matches.push(match);
    rounds.set(key, round);
  }
  const start = (round: SportsRound<T>) =>
    Math.min(...round.matches.map((match) => time(match) ?? Infinity));
  // Innerhalb einer Liga zählt die Nummer: Ein Nachholspiel verschiebt keinen Spieltag.
  return [...rounds.values()].sort((a, b) =>
    severalSets ? start(a) - start(b) : a.order - b.order,
  );
}

/** Der Spieltag, dessen Spiele zeitlich am nächsten liegen. */
export function currentSportsRound<T extends FootballMatch>(
  rounds: readonly SportsRound<T>[],
  now = Date.now(),
): number {
  let best = 0;
  let distance = Infinity;
  rounds.forEach((round, index) => {
    for (const match of round.matches) {
      const at = time(match);
      if (at !== null && Math.abs(at - now) < distance) {
        distance = Math.abs(at - now);
        best = index;
      }
    }
  });
  return best;
}
