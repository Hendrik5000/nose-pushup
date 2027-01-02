import { validPlanRows, type LocalPlanEntry } from "./native-freetime";
import { byAisle, splitShopping } from "./shopping";
import { daysUntil } from "./countdown";
import { validScores, type LocalScore } from "./native-score";
import { validRecipes, type LocalRecipe } from "./native-recipe";
import { isRaceKind, isRaceMarks, RACE_PARTS, type RaceKind } from "./race";

export type ShoppingRow = { name: string; done: boolean };
export type CountdownRow = { title: string; date: string };
export type LocalGrade = {
  id: string;
  subject: string;
  value: number;
  weight: number;
  system: "grades" | "points";
  date: string;
};
export type LocalCard = { deck: string; front: string; back: string };
export type LocalRace = { id: string; kind: RaceKind; date: string; marks: number[] };
export type LocalStudy = {
  id: string;
  title: string;
  deck: string;
  endedAt: string;
  seconds: number;
};
export type DailyRow =
  | ShoppingRow
  | CountdownRow
  | LocalGrade
  | LocalCard
  | LocalRace
  | LocalScore
  | LocalStudy
  | LocalPlanEntry
  | LocalRecipe;
export type DailyKind =
  | "shopping"
  | "countdown"
  | "grades"
  | "cards"
  | "race"
  | "score"
  | "study"
  | "freetime"
  | "recipes";
const MAX_ROWS = 25;
export const validDay = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  if (value < "1900-01-01" || value > "9999-12-31") return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const clean = (v: unknown, length: number): v is string =>
  typeof v === "string" &&
  v.trim() === v &&
  !!v &&
  v.length <= length &&
  !Array.from(v).some((char) => {
    const code = char.charCodeAt(0);
    return code < 32 || code === 127;
  });
const shoppingKey = (name: string) => name.toLocaleLowerCase("de");
const countdownKey = (row: CountdownRow) => row.title + "\n" + row.date;
export function validShopping(rows: unknown): rows is ShoppingRow[] {
  return (
    Array.isArray(rows) &&
    rows.length <= MAX_ROWS &&
    rows.every(
      (r) => r && Object.keys(r).length === 2 && clean(r.name, 80) && typeof r.done === "boolean",
    ) &&
    new Set(rows.map((r) => shoppingKey(r.name))).size === rows.length
  );
}
export function validCountdown(rows: unknown): rows is CountdownRow[] {
  return (
    Array.isArray(rows) &&
    rows.length <= MAX_ROWS &&
    rows.every((r) => r && Object.keys(r).length === 2 && clean(r.title, 80) && validDay(r.date)) &&
    new Set(rows.map(countdownKey)).size === rows.length
  );
}
export function validGrades(rows: unknown): rows is LocalGrade[] {
  return (
    Array.isArray(rows) &&
    rows.length <= 50 &&
    rows.every(
      (r) =>
        r &&
        Object.keys(r).length === 6 &&
        typeof r.id === "string" &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(r.id) &&
        clean(r.subject, 60) &&
        validDay(r.date) &&
        [0.5, 1, 2].includes(r.weight) &&
        r.system === rows[0].system &&
        typeof r.value === "number" &&
        Number.isFinite(r.value) &&
        (r.system === "grades"
          ? r.value >= 0.75 && r.value <= 6
          : r.system === "points" && Number.isInteger(r.value) && r.value >= 0 && r.value <= 15),
    ) &&
    new Set(rows.map((r) => r.id)).size === rows.length
  );
}
export const cardKey = (row: LocalCard) => JSON.stringify([row.deck, row.front, row.back]);
export function validCards(rows: unknown): rows is LocalCard[] {
  return (
    Array.isArray(rows) &&
    rows.length <= 25 &&
    rows.every(
      (r) =>
        r &&
        Object.keys(r).length === 3 &&
        clean(r.deck, 80) &&
        clean(r.front, 300) &&
        clean(r.back, 600),
    ) &&
    new Set(rows.map(cardKey)).size === rows.length
  );
}
export function validRaces(rows: unknown): rows is LocalRace[] {
  return (
    Array.isArray(rows) &&
    rows.length <= 15 &&
    rows.every(
      (r) =>
        r &&
        Object.keys(r).length === 4 &&
        typeof r.id === "string" &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(r.id) &&
        isRaceKind(r.kind) &&
        validDay(r.date) &&
        isRaceMarks(r.marks) &&
        r.marks.length === RACE_PARTS &&
        r.marks.every((m: number, i: number) => Number.isInteger(m) && m > (r.marks[i - 1] ?? 0)),
    ) &&
    new Set(rows.map((r) => r.id)).size === rows.length
  );
}
export function validStudies(rows: unknown): rows is LocalStudy[] {
  return (
    Array.isArray(rows) &&
    rows.length <= 25 &&
    rows.every(
      (r) =>
        r &&
        Object.keys(r).length === 5 &&
        typeof r.id === "string" &&
        /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(r.id) &&
        clean(r.title, 160) &&
        clean(r.deck, 80) &&
        typeof r.endedAt === "string" &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(r.endedAt) &&
        Number.isFinite(Date.parse(r.endedAt)) &&
        new Date(r.endedAt).toISOString() === r.endedAt &&
        Number.isInteger(r.seconds) &&
        r.seconds >= 0 &&
        r.seconds <= 86400,
    ) &&
    new Set(rows.map((r) => r.id)).size === rows.length
  );
}
function validFor(kind: DailyKind, rows: unknown): rows is DailyRow[] {
  return kind === "shopping"
    ? validShopping(rows)
    : kind === "countdown"
      ? validCountdown(rows)
      : kind === "grades"
        ? validGrades(rows)
        : kind === "cards"
          ? validCards(rows)
          : kind === "race"
            ? validRaces(rows)
            : kind === "score"
              ? validScores(rows)
              : kind === "study"
                ? validStudies(rows)
                : kind === "freetime"
                  ? validPlanRows(rows)
                  : kind === "recipes"
                    ? validRecipes(rows)
                    : false;
}
export function addShopping(rows: ShoppingRow[], text: string): ShoppingRow[] {
  if (text.length > 500) throw Error("Maximal 500 Zeichen.");
  const next = [...rows];
  for (const value of splitShopping(text)) {
    const name = value.slice(0, 80).trim();
    if (!clean(name, 80)) throw Error("Bitte nur einzelne Artikel eingeben.");
    const key = shoppingKey(name);
    const index = next.findIndex((r) => shoppingKey(r.name) === key);
    if (index < 0) next.push({ name, done: false });
    else if (next[index].done) next[index] = { ...next[index], done: false };
  }
  if (!validShopping(next)) throw Error("Maximal 25 Artikel auf einmal.");
  return next;
}
export function shoppingGroups(rows: ShoppingRow[]) {
  return byAisle(rows.filter((row) => !row.done));
}
export function sortedCountdowns(rows: CountdownRow[], today: string) {
  if (!validDay(today)) throw Error("Ungültiges Tagesdatum.");
  return [...rows].sort((a, b) => {
    const left = daysUntil(a.date, today),
      right = daysUntil(b.date, today);
    return left < 0 !== right < 0 ? (left < 0 ? 1 : -1) : Math.abs(left) - Math.abs(right);
  });
}
export { daysUntil, countdownKey, shoppingKey };

type Rows = {
  shopping: ShoppingRow[];
  countdown: CountdownRow[];
  grades: LocalGrade[];
  cards: LocalCard[];
  race: LocalRace[];
  score: LocalScore[];
  study: LocalStudy[];
  freetime: LocalPlanEntry[];
  recipes: LocalRecipe[];
};
type Storage = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
};
// One serialized queue per account/tool, shared across every mount. Always read the current value
// inside the queue; a stale screen cannot overwrite a newer write or use the next account's key.
export function createNativeDailyStore(storage: Storage) {
  const queues = new Map<string, Promise<unknown>>();
  function key(owner: string, kind: DailyKind) {
    if (
      !/^[\w.-]{1,80}$/.test(owner) ||
      ![
        "shopping",
        "countdown",
        "grades",
        "cards",
        "race",
        "score",
        "study",
        "freetime",
        "recipes",
      ].includes(kind)
    )
      throw Error("Ungültiges Konto.");
    return `tools.daily.${kind}.${owner}`;
  }
  function ensure(current: () => boolean) {
    if (!current()) throw Error("Konto oder Werkzeug gewechselt.");
  }
  async function get<K extends DailyKind>(storageKey: string, kind: K): Promise<Rows[K]> {
    let raw: string | null;
    try {
      raw = await storage.getItemAsync(storageKey);
    } catch {
      throw Error("Gerätedaten nicht lesbar.");
    }
    if (raw !== null && raw.length > 10000) throw Error("Gespeicherte Einträge nicht lesbar.");
    let rows: unknown;
    try {
      rows = raw === null ? [] : JSON.parse(raw);
    } catch {
      throw Error("Gespeicherte Einträge nicht lesbar.");
    }
    if (!validFor(kind, rows)) throw Error("Gespeicherte Einträge nicht lesbar.");
    return rows as Rows[K];
  }
  function serialized<T>(storageKey: string, job: () => Promise<T>): Promise<T> {
    const wait = queues.get(storageKey) ?? Promise.resolve();
    const next = wait.catch(() => {}).then(job);
    queues.set(storageKey, next);
    const clear = () => {
      if (queues.get(storageKey) === next) queues.delete(storageKey);
    };
    void next.then(clear, clear);
    return next;
  }
  return {
    read<K extends DailyKind>(owner: string, kind: K, current: () => boolean) {
      const storageKey = key(owner, kind);
      return serialized(storageKey, async () => {
        ensure(current);
        const rows = await get(storageKey, kind);
        ensure(current);
        return rows;
      });
    },
    change<K extends DailyKind>(
      owner: string,
      kind: K,
      current: () => boolean,
      update: (rows: Rows[K]) => Rows[K],
    ) {
      const storageKey = key(owner, kind);
      return serialized(storageKey, async () => {
        ensure(current);
        const previous = await get(storageKey, kind);
        ensure(current);
        const next = update(previous);
        if (!validFor(kind, next)) throw Error("Ungültige Einträge oder Liste voll.");
        const value = JSON.stringify(next);
        ensure(current);
        if (value.length > 10000) throw Error("Liste zu groß.");
        if (JSON.stringify(previous) !== value) {
          try {
            await storage.setItemAsync(storageKey, value);
          } catch {
            throw Error("Speichern auf diesem Gerät fehlgeschlagen.");
          }
          ensure(current);
          const observed = await get(storageKey, kind);
          ensure(current);
          if (JSON.stringify(observed) !== value)
            throw Error("Speicherstand konnte nicht bestätigt werden.");
          return observed;
        }
        ensure(current);
        return previous;
      });
    },
  };
}
