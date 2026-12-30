/** One small game a day, the same for everybody, and a duel of four rounds. */
export const ARCADE_GAMES = {
  react: { name: "Blitzstart", hint: "Tippe, sobald die Fläche hell wird" },
  timing: { name: "Punktlandung", hint: "Halte den Zeiger in der Mitte an" },
  memory: { name: "Lichterkette", hint: "Merk dir die Reihenfolge" },
  sums: { name: "Kopfrechnen", hint: "So viele wie möglich in 30 Sekunden" },
  logic: { name: "Wie geht es weiter?", hint: "Finde die nächste Zahl" },
  odd: { name: "Farbtupfer", hint: "Ein Feld hat eine andere Farbe" },
  quiz: { name: "Wissen", hint: "Fünf Fragen, vier Antworten" },
} as const;
export type ArcadeGameId = keyof typeof ARCADE_GAMES;
export const isArcadeGame = (value: unknown): value is ArcadeGameId =>
  typeof value === "string" && Object.hasOwn(ARCADE_GAMES, value);

/** The four rounds of a duel: knowledge, reaction, logic and skill. */
export const DUEL_ROUNDS = ["quiz", "react", "logic", "timing"] as const;
export const DUEL_NAMES = {
  quiz: "Wissen",
  react: "Reaktion",
  logic: "Logik",
  timing: "Geschick",
} as const;

/** Repeatable chance: the same text gives the same numbers on every device. */
export function chance(seed: string): () => number {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
const below = (next: () => number, end: number) => Math.floor(next() * end);
export function shuffled<T>(items: readonly T[], next: () => number): T[] {
  const all = [...items];
  for (let i = all.length - 1; i > 0; i--) {
    const j = below(next, i + 1);
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

/** The days go through all games before one comes again. */
export function gameOfDay(day: string): ArcadeGameId {
  const ids = Object.keys(ARCADE_GAMES) as ArcadeGameId[];
  const number = Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  return ids[((number % ids.length) + ids.length) % ids.length];
}

const points = (share: number) => Math.round(100 * Math.min(1, Math.max(0, share)));

/** 200 ms or faster is full marks, 700 ms and slower nothing. */
export const reactPoints = (times: readonly number[]) =>
  points(times.reduce((sum, ms) => sum + Math.min(1, Math.max(0, (700 - ms) / 500)), 0) / 3);
/** `off` is how far the pointer stood from the middle, from 0 to 1. */
export const timingPoints = (off: readonly number[]) =>
  points(off.reduce((sum, value) => sum + Math.max(0, 1 - value * 1.6), 0) / 3);
export const memoryPoints = (length: number) => points(length / 10);
export const sumPoints = (right: number) => points(right / 15);
export const oddPoints = (found: number) => points(found / 20);

export type Question = { text: string; answers: string[]; right: number };

export function sumOf(next: () => number, turn: number): { text: string; result: number } {
  const size = 9 + Math.min(40, turn * 4);
  const kind = below(next, 3);
  if (kind === 2) {
    const a = 2 + below(next, Math.min(11, 4 + turn));
    const b = 2 + below(next, 9);
    return { text: `${a} × ${b}`, result: a * b };
  }
  const a = 2 + below(next, size);
  const b = 2 + below(next, size);
  if (kind === 1) return { text: `${Math.max(a, b)} − ${Math.min(a, b)}`, result: Math.abs(a - b) };
  return { text: `${a} + ${b}`, result: a + b };
}

/** Rows of numbers with one rule each. The wrong answers are close to the right one. */
export function logicRows(seed: string, amount = 5): Question[] {
  const next = chance(`logic ${seed}`);
  const kinds = shuffled([0, 1, 2, 3, 4], next);
  return Array.from({ length: amount }, (_, index) => {
    const start = 1 + below(next, 9);
    const step = 2 + below(next, 7);
    const row: number[] = [start];
    for (let i = 1; i < 6; i++) {
      const last = row[i - 1];
      if (kinds[index % 5] === 0) row.push(last + step);
      else if (kinds[index % 5] === 1) row.push(last * 2 + (step % 3));
      else if (kinds[index % 5] === 2) row.push(last + step * i);
      else if (kinds[index % 5] === 3) row.push(i % 2 ? last + step + 3 : last - step);
      else row.push(i === 1 ? start + step : last + row[i - 2]);
    }
    const result = row[5];
    const wrong = new Set<number>();
    while (wrong.size < 3) {
      const off = 1 + below(next, Math.max(4, Math.round(Math.abs(result) / 6)));
      wrong.add(result + (next() < 0.5 ? -off : off));
    }
    const answers = shuffled([result, ...wrong], next);
    return {
      text: `${row.slice(0, 5).join(", ")}, …`,
      answers: answers.map(String),
      right: answers.indexOf(result),
    };
  });
}

/** Written for Alo. The first answer is the right one; the order is mixed for each day. */
const KNOWLEDGE: readonly (readonly [string, string, string, string, string])[] = [
  ["Welcher Planet ist der größte im Sonnensystem?", "Jupiter", "Saturn", "Neptun", "Erde"],
  ["Wie viele Knochen hat ein erwachsener Mensch etwa?", "206", "106", "306", "406"],
  [
    "Welches Gas atmen Pflanzen bei Licht vor allem ein?",
    "Kohlendioxid",
    "Sauerstoff",
    "Stickstoff",
    "Helium",
  ],
  ["Welche Stadt ist die Hauptstadt von Australien?", "Canberra", "Sydney", "Melbourne", "Perth"],
  ["Wie heißt das längste Gebirge an Land?", "Anden", "Himalaja", "Alpen", "Rocky Mountains"],
  ["Wie viele Felder hat ein Schachbrett?", "64", "81", "100", "48"],
  ["Welches Metall ist bei Zimmertemperatur flüssig?", "Quecksilber", "Blei", "Zinn", "Zink"],
  ["Wer malte die Mona Lisa?", "Leonardo da Vinci", "Michelangelo", "Raffael", "Vincent van Gogh"],
  ["In welchem Jahr fiel die Berliner Mauer?", "1989", "1991", "1985", "1979"],
  ["Welches Tier ist das größte der Welt?", "Blauwal", "Elefant", "Walhai", "Giraffe"],
  ["Wie viele Herzen hat ein Oktopus?", "Drei", "Eins", "Zwei", "Acht"],
  ["Welcher Fluss fließt durch Paris?", "Seine", "Rhone", "Loire", "Themse"],
  ["Was misst man mit einem Barometer?", "Luftdruck", "Temperatur", "Wind", "Feuchtigkeit"],
  ["Welches ist das kleinste Land der Welt?", "Vatikanstadt", "Monaco", "San Marino", "Malta"],
  ["Wie viele Saiten hat eine normale Gitarre?", "Sechs", "Vier", "Fünf", "Acht"],
  ["Welcher Muskel arbeitet ein Leben lang ohne Pause?", "Herz", "Bizeps", "Wade", "Zunge"],
  ["Wie heißt der höchste Berg Deutschlands?", "Zugspitze", "Watzmann", "Feldberg", "Brocken"],
  ["Wofür steht H₂O?", "Wasser", "Salz", "Sauerstoff", "Wasserstoff"],
  ["Welcher Ozean ist der größte?", "Pazifik", "Atlantik", "Indischer Ozean", "Arktischer Ozean"],
  ["Wie viele Minuten hat ein Tag?", "1440", "1240", "1640", "2400"],
  [
    "Welche Sprache spricht man in Brasilien?",
    "Portugiesisch",
    "Spanisch",
    "Italienisch",
    "Französisch",
  ],
  ["Wie viele Spieler einer Fußballmannschaft stehen auf dem Feld?", "11", "10", "9", "12"],
  ["Welcher Planet ist der Sonne am nächsten?", "Merkur", "Venus", "Mars", "Erde"],
  ["Wie viele Bundesländer hat Deutschland?", "16", "14", "12", "18"],
  ["Was ist die Quadratwurzel aus 144?", "12", "14", "11", "16"],
  ["Welches Organ filtert das Blut und bildet Urin?", "Niere", "Lunge", "Milz", "Magen"],
  ["Wer schrieb Romeo und Julia?", "William Shakespeare", "Goethe", "Schiller", "Charles Dickens"],
  ["Welche Farbe entsteht aus Blau und Gelb?", "Grün", "Orange", "Violett", "Braun"],
  ["Wie viele Bit hat ein Byte?", "8", "4", "16", "10"],
  ["In welchem Land stehen die Pyramiden von Gizeh?", "Ägypten", "Mexiko", "Sudan", "Türkei"],
  [
    "Welches Vitamin bildet die Haut mit Sonnenlicht?",
    "Vitamin D",
    "Vitamin C",
    "Vitamin A",
    "Vitamin K",
  ],
  ["Wie viele Ecken hat ein Würfel?", "8", "6", "12", "4"],
  [
    "Welcher See ist der tiefste der Welt?",
    "Baikalsee",
    "Bodensee",
    "Victoriasee",
    "Tanganjikasee",
  ],
  ["Wie nennt man ein junges Pferd?", "Fohlen", "Kalb", "Lamm", "Welpe"],
  [
    "Welches Land hat die meisten Zeitzonen, wenn alle Gebiete zählen?",
    "Frankreich",
    "Russland",
    "USA",
    "China",
  ],
  ["Wie viele Zähne hat ein vollständiges Gebiss mit Weisheitszähnen?", "32", "28", "30", "36"],
  ["Welcher Stoff macht Blätter grün?", "Chlorophyll", "Karotin", "Melanin", "Keratin"],
  ["Wann landeten zum ersten Mal Menschen auf dem Mond?", "1969", "1959", "1972", "1965"],
  ["Wie viele Grad hat ein voller Kreis?", "360", "180", "270", "400"],
  ["Wer komponierte die Ode an die Freude?", "Beethoven", "Mozart", "Bach", "Haydn"],
  ["Welche ist die einzige gerade Primzahl?", "2", "4", "6", "8"],
  ["Welches Tier schläft im Stehen und im Liegen?", "Pferd", "Hund", "Katze", "Igel"],
  [
    "Wie viele Kontinente gibt es im Modell mit getrenntem Amerika?",
    "Sieben",
    "Fünf",
    "Sechs",
    "Acht",
  ],
  ["Was ist härter als alle anderen natürlichen Minerale?", "Diamant", "Quarz", "Rubin", "Granit"],
  ["Wie heißt die Währung von Japan?", "Yen", "Won", "Yuan", "Baht"],
];
export function quizOf(seed: string, amount = 5): Question[] {
  const next = chance(`quiz ${seed}`);
  return shuffled(KNOWLEDGE, next)
    .slice(0, amount)
    .map(([text, right, ...wrong]) => {
      const answers = shuffled([right, ...wrong], next);
      return { text, answers, right: answers.indexOf(right) };
    });
}

/** A finished round. `who` is empty for one's own and otherwise the name in the message. */
export type ArcadeRow = {
  id: string;
  day: string;
  kind: "game" | "duel";
  scores: number[];
  who: string;
};
export const totalOf = (row: Pick<ArcadeRow, "scores">) =>
  row.scores.reduce((sum, value) => sum + value, 0);
export const isScores = (kind: unknown, scores: unknown): scores is number[] =>
  Array.isArray(scores) &&
  scores.length === (kind === "duel" ? DUEL_ROUNDS.length : 1) &&
  scores.every((value) => Number.isInteger(value) && value >= 0 && value <= 100);

const MARK = /ALO([GD])-(\d{8})-((?:\d{1,3}\.){0,3}\d{1,3})-([\w-]{1,80})-([0-9a-z]{1,7})/;
const check = (text: string) => {
  const next = chance(text);
  return Math.floor(next() * 36 ** 4).toString(36);
};
const toName = (name: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(name)))
    .replaceAll("+", "_")
    .replaceAll("/", "-")
    .replace(/=+$/, "");
/**
 * A result as text, to be sent by hand. The last part only finds typing mistakes: whoever wants
 * to cheat can, so a result counts among friends and nowhere else.
 */
export function resultCode(row: Omit<ArcadeRow, "id">): string {
  const name = Array.from(row.who.trim() || "Alo")
    .slice(0, 14)
    .join("");
  const body = `ALO${row.kind === "duel" ? "D" : "G"}-${row.day.replaceAll("-", "")}-${row.scores.join(".")}-${toName(name)}`;
  return `${body}-${check(body)}`;
}
export function readResult(message: string): Omit<ArcadeRow, "id"> | null {
  const found = MARK.exec(message);
  if (!found) return null;
  const [code, kind, date, list, name] = found;
  if (check(code.slice(0, code.lastIndexOf("-"))) !== code.slice(code.lastIndexOf("-") + 1))
    return null;
  const day = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`;
  const scores = list.split(".").map(Number);
  const row = { kind: kind === "D" ? "duel" : "game", day, scores } as const;
  if (!Number.isFinite(Date.parse(`${day}T00:00:00Z`)) || !isScores(row.kind, scores)) return null;
  try {
    const bytes = atob(name.replaceAll("-", "/").replaceAll("_", "+"));
    const who = new TextDecoder("utf-8", { fatal: true })
      .decode(Uint8Array.from(bytes, (letter) => letter.charCodeAt(0)))
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e]/g, "")
      .trim();
    return who ? { ...row, who } : null;
  } catch {
    return null;
  }
}

/** The best result of everybody on that day, one's own with an empty name, the best first. */
export function rankOf(rows: readonly ArcadeRow[], kind: ArcadeRow["kind"], day: string) {
  const best = new Map<string, ArcadeRow>();
  for (const row of rows) {
    if (row.kind !== kind || row.day !== day) continue;
    const before = best.get(row.who);
    if (!before || totalOf(row) > totalOf(before)) best.set(row.who, row);
  }
  return [...best.values()].sort((a, b) => totalOf(b) - totalOf(a) || a.who.localeCompare(b.who));
}

/** Days in a row with a game of one's own, today or up to yesterday. */
export function arcadeStreak(rows: readonly ArcadeRow[], today: string): number {
  const days = new Set(rows.filter((row) => !row.who).map((row) => row.day));
  const before = (day: string) =>
    new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  let day = days.has(today) ? today : before(today);
  let streak = 0;
  while (days.has(day)) {
    streak++;
    day = before(day);
  }
  return streak;
}
