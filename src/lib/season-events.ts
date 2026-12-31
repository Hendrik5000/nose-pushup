/** Recurring seasonal events use Berlin civil dates, independent of the device timezone. */
export type SeasonId =
  | "easter"
  | "christmas"
  | "new-year"
  | "valentine"
  | "community"
  | "summer"
  | "halloween";
export type SeasonEvent = {
  id: SeasonId;
  year: number;
  key: string;
  title: string;
  emoji: string;
  starts: number;
  ends: number;
  midnight?: number;
};

const DAY = 86_400_000;
const berlin = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function civil(time: number) {
  const values = Object.fromEntries(
    berlin.formatToParts(time).map(({ type, value }) => [type, value]),
  );
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

export function berlinMidnight(year: number, month: number, day: number): number {
  const target = Date.UTC(year, month - 1, day);
  let result = target;
  for (let i = 0; i < 3; i++) {
    const p = civil(result);
    result += target - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }
  return result;
}

/** Gregorian Easter Sunday, Meeus/Jones/Butcher algorithm. */
export function easterSunday(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return { month: Math.floor(n / 31), day: (n % 31) + 1 };
}

const cache = new Map<number, SeasonEvent[]>();
export function seasonsForYear(year: number): SeasonEvent[] {
  const known = cache.get(year);
  if (known) return known;
  const easter = easterSunday(year);
  const events: SeasonEvent[] = [
    {
      id: "new-year",
      key: `new-year-${year}`,
      year,
      title: `Silvester ${year}`,
      emoji: "🎆",
      starts: berlinMidnight(year - 1, 12, 27),
      midnight: berlinMidnight(year, 1, 1),
      ends: berlinMidnight(year, 1, 2),
    },
    {
      id: "easter",
      key: `easter-${year}`,
      year,
      title: `Ostern ${year}`,
      emoji: "🥚",
      starts: berlinMidnight(year, easter.month, easter.day - 7),
      ends: berlinMidnight(year, easter.month, easter.day + 2),
    },
    {
      id: "christmas",
      key: `christmas-${year}`,
      year,
      title: `Weihnachten ${year}`,
      emoji: "🎄",
      starts: berlinMidnight(year, 12, 1),
      ends: berlinMidnight(year, 12, 27),
    },
    {
      id: "valentine",
      key: `valentine-${year}`,
      year,
      title: `Valentinswoche ${year}`,
      emoji: "💖",
      starts: berlinMidnight(year, 2, 8),
      ends: berlinMidnight(year, 2, 15),
    },
    {
      id: "community",
      key: `community-${year}`,
      year,
      title: `Alo-Community-Woche ${year}`,
      emoji: "🤝",
      starts: berlinMidnight(year, 5, 1),
      ends: berlinMidnight(year, 5, 8),
    },
    {
      id: "summer",
      key: `summer-${year}`,
      year,
      title: `Alo-Sommerfest ${year}`,
      emoji: "☀️",
      starts: berlinMidnight(year, 7, 1),
      ends: berlinMidnight(year, 8, 16),
    },
    {
      id: "halloween",
      key: `halloween-${year}`,
      year,
      title: `Halloween ${year}`,
      emoji: "🎃",
      starts: berlinMidnight(year, 10, 25),
      ends: berlinMidnight(year, 11, 2),
    },
  ];
  if (cache.size >= 8) cache.clear();
  cache.set(year, events);
  return events;
}

export function seasonAt(now: number): SeasonEvent | null {
  if (!Number.isFinite(now)) return null;
  const { year } = civil(now);
  return (
    [...seasonsForYear(year), ...seasonsForYear(year + 1)].find(
      ({ starts, ends }) => starts <= now && now < ends,
    ) ?? null
  );
}

export function upcomingSeasons(now: number): SeasonEvent[] {
  if (!Number.isFinite(now)) return [];
  const { year } = civil(now);
  return [...seasonsForYear(year), ...seasonsForYear(year + 1)]
    .filter(({ starts }) => starts > now)
    .sort((a, b) => a.starts - b.starts)
    .slice(0, 7);
}

export function adventUnlocked(now: number, event: SeasonEvent): number {
  if (event.id !== "christmas" || now < event.starts || now >= event.ends) return 0;
  return Math.min(24, civil(now).day);
}

export function seasonCountdown(now: number, event: SeasonEvent): string {
  const target = event.midnight ?? event.ends;
  if (event.id === "new-year" && now >= target) return String(event.year);
  const seconds = Math.max(0, Math.ceil((target - now) / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days} T ${hours} Std`;
  if (hours) return `${hours} Std ${minutes} Min`;
  return [minutes, seconds % 60].map((part) => String(part).padStart(2, "0")).join(":");
}

export function seasonRefreshDelay(now: number, event: SeasonEvent | null): number {
  if (!event)
    return Math.max(1, Math.min(DAY, (upcomingSeasons(now)[0]?.starts ?? now + DAY) - now));
  if (event.id === "new-year" && event.midnight && now < event.midnight) {
    return event.midnight - now <= 3600000 ? 1000 - (now % 1000) : 60000 - (now % 60000);
  }
  if (event.id === "new-year") return Math.max(1, event.ends - now);
  const p = civil(now);
  const tomorrow = berlinMidnight(p.year, p.month, p.day + 1);
  return Math.max(1, Math.min(tomorrow, event.ends) - now);
}

const rangeDate = new Intl.DateTimeFormat("de-DE", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Berlin",
});
export function seasonRange(event: SeasonEvent): string {
  return `${rangeDate.format(event.starts)} – ${rangeDate.format(event.ends - 1)}`;
}

/** Six hidden eggs; positions vary annually. The board contains no monetary rewards. */
export function eggPositions(year: number): number[] {
  const positions = Array.from({ length: 16 }, (_, index) => index);
  let seed = year >>> 0;
  for (let i = positions.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [positions[i], positions[j]] = [positions[j], positions[i]];
  }
  return positions.slice(0, 6);
}

export function normalizeSeasonProgress(value: unknown, limit: number): number[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(value.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < limit)),
  ].sort((a, b) => a - b);
}

/** A deterministic 6-pair memory board for each summer event. */
export function summerMemory(year: number): string[] {
  const motifs = ["🍉", "🌻", "🏖️", "🍦", "🦋", "🐚"];
  const board = [...motifs, ...motifs];
  let seed = (year + 17) >>> 0;
  for (let i = board.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [board[i], board[j]] = [board[j], board[i]];
  }
  return board;
}

export const SEASON_DESCRIPTIONS: Record<SeasonId, string> = {
  "new-year": "Neujahrsquiz und Feuerwerk",
  easter: "Suche nach sechs versteckten Eiern",
  christmas: "24 Türchen mit kleinen Tagesideen",
  valentine: "Neun kleine freundliche Aktionen",
  community: "Sieben freiwillige gemeinsame Ideen",
  summer: "Finde sechs Sommer-Memory-Paare",
  halloween: "Löse das Halloween-Quiz",
};

/** Decorative colors only: text and controls retain Alo theme contrast. */
export const SEASON_ACCENTS: Record<SeasonId, string> = {
  "new-year": "from-amber-500/10 via-transparent to-fuchsia-500/10",
  easter: "from-emerald-500/15 via-transparent to-lime-500/10",
  christmas: "from-red-500/10 via-transparent to-emerald-500/15",
  valentine: "from-pink-500/15 via-transparent to-rose-500/10",
  community: "from-blue-500/10 via-transparent to-cyan-500/15",
  summer: "from-orange-500/15 via-transparent to-yellow-500/10",
  halloween: "from-orange-500/15 via-transparent to-violet-500/15",
};
