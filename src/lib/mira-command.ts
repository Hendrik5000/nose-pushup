/** Plain German sentences that Mira can prepare on this device, without a model or a network.
    All or nothing: a sentence with one part that is not understood is left to the model. */
import { calendarDate } from "./alo-calendar";
import { ALO_TOOLS, type AloToolId } from "./alo-tools";
import { ALO_TOOL_CATALOG } from "./alo-tool-catalog";
import type { AnyToolId } from "./tool-groups";
import type {
  MiraActionCard,
  MiraAlarmActionCard,
  MiraHealthActionCard,
  MiraReminderActionCard,
  MiraRoutineActionCard,
  MiraShoppingActionCard,
  MiraCountdownActionCard,
  MiraGradeActionCard,
  MiraCardsActionCard,
  MiraToolActionCard,
  MiraWorkoutActionCard,
} from "./mira-action-cards";
import { parseCards, parseGrade } from "./school-tools";
import { splitShopping } from "./shopping";

const V = { schemaVersion: 1 } as const;
export const MAX_BUNDLE = 6;

const WORDS: Record<string, number> = {
  ein: 1,
  eine: 1,
  einen: 1,
  eins: 1,
  zwei: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  sechs: 6,
  sieben: 7,
  acht: 8,
  neun: 9,
  zehn: 10,
  elf: 11,
  zwölf: 12,
};
const NUMBER = `\\d+(?:[.,]\\d+)?|${Object.keys(WORDS)
  .sort((a, b) => b.length - a.length)
  .join("|")}`;
const N = `(${NUMBER})`;
const number = (text: string) => WORDS[text.toLowerCase()] ?? Number(text.replace(",", "."));

const TIME = `(\\d{1,2}(?:[:.]\\d{2})?(?:\\s*uhr(?:\\s*\\d{2})?)?|halb (?:${NUMBER})|viertel (?:vor|nach) (?:${NUMBER}))`;
function clock(text: string): string | null {
  const lower = text.toLowerCase().trim();
  const half = /^halb (.+)$/.exec(lower);
  const quarter = /^viertel (vor|nach) (.+)$/.exec(lower);
  let minutes: number;
  if (half) minutes = number(half[1]) * 60 - 30;
  else if (quarter) minutes = number(quarter[2]) * 60 + (quarter[1] === "vor" ? -15 : 15);
  else {
    const digits = /^(\d{1,2})(?:[:.](\d{2}))?(?:\s*uhr(?:\s*(\d{2}))?)?$/.exec(lower);
    if (!digits || (digits[2] && digits[3])) return null;
    const minute = Number(digits[2] ?? digits[3] ?? 0);
    if (Number(digits[1]) > 23 || minute > 59) return null;
    minutes = Number(digits[1]) * 60 + minute;
  }
  if (!Number.isInteger(minutes) || minutes < 0 || minutes >= 1440) return null;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
/** "an den Zahnarzt" is a reminder called "Zahnarzt". */
const named = (text: string) => {
  const name = text.trim().replace(/^(?:den|die|das|dem|der) (?=\S)/i, "");
  return name[0].toLocaleUpperCase("de") + name.slice(1);
};
const re = (source: string) => new RegExp(`^${source}$`, "i");
const SELF = "(?:(?:ich )?hab(?:e)? )?(?:heute |gerade |schon |insgesamt |trage? )*";

// ——— Health ———
const WATER = re(
  `${SELF}${N}\\s*(ml|milliliter|l|liter)( wasser)?( getrunken)?(?: ein(?:tragen)?)?`,
);
const SLEEP = re(
  `${SELF}(?:heute nacht |letzte nacht )?${N}\\s*(?:h|std\\.?|stunden?)(?:(?: und)? ${N}\\s*(?:min\\.?|minuten?))?(?: (schlecht|unruhig|okay|gut|erholsam))? (?:geschlafen|schlaf)(?: ein(?:tragen)?)?`,
);
const SLEEP_SPAN = re(`${SELF}von ${TIME} bis ${TIME} geschlafen`);
const QUALITY = ["schlecht", "unruhig", "okay", "gut", "erholsam"];
const MOOD = re(
  "(?:meine )?(?:stimmung|laune)(?: ist| war)?:?(?: heute)? ([1-5]|sehr gut|super|gut|okay|schlecht|sehr schlecht)(?: von 5)?",
);
const MOODS = ["sehr schlecht", "schlecht", "okay", "gut", "sehr gut"];
const quarterHours = (minutes: number) => Math.round(minutes / 15) / 4;

function health(text: string): MiraHealthActionCard | null {
  const card = (values: Partial<MiraHealthActionCard>) =>
    ({ type: "logHealth", ...V, ...values }) as MiraHealthActionCard;
  const water = WATER.exec(text);
  // "500 ml" alone could be a recipe.
  if (water && (water[3] || water[4]))
    return card({
      waterMl: Math.round(number(water[1]) * (/^m/i.test(water[2]) ? 1 : 1000)),
    });
  const sleep = SLEEP.exec(text);
  if (sleep) {
    const quality = QUALITY.indexOf(sleep[3]?.toLowerCase()) + 1;
    return card({
      sleepHours: quarterHours(number(sleep[1]) * 60 + (sleep[2] ? number(sleep[2]) : 0)),
      ...(quality ? { sleepQuality: quality as 1 } : {}),
    });
  }
  const span = SLEEP_SPAN.exec(text);
  if (span) {
    const [from, to] = [clock(span[1]), clock(span[2])];
    if (!from || !to || from === to) return null;
    const minute = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
    return card({ sleepHours: quarterHours((minute(to) - minute(from) + 1440) % 1440) });
  }
  const mood = MOOD.exec(text)?.[1].toLowerCase();
  if (!mood) return null;
  const level = Number(mood) || MOODS.indexOf(mood === "super" ? "sehr gut" : mood) + 1;
  return card({ mood: level as 1 });
}

// ——— Training ———
const EXERCISES: [string, MiraWorkoutActionCard["exerciseId"]][] = [
  ["liegestützen?|push[- ]?ups?", "pushup"],
  ["sit[- ]?ups?", "situp"],
  ["kniebeugen?|squats?", "squat"],
  ["planks?|unterarmstütz", "plank"],
  ["burpees?", "burpee"],
];
const WORKOUT = re(
  `((?:starte?|mach(?:e)?|beginne?|trainiere|training:?)(?: (?:mal|jetzt|mit))* )?(?:(\\d{1,2})\\s*(?:x|×|\\*|mal|sätze?(?: (?:mit|à|a|zu|mal|x|×))?)\\s*)?(\\d{1,3})\\s*(?:wiederholungen |wdh\\.? |sekunden |sek\\.? |s )?(${EXERCISES.map(([names]) => names).join("|")})(?:,?(?: mit| und)? (\\d{1,3})\\s*(s|sek\\.?|sekunden|min\\.?|minuten?) pause)?`,
);
function workout(text: string): MiraWorkoutActionCard | null {
  const match = WORKOUT.exec(text);
  // Without a verb or sets it may just as well be something already done.
  if (!match || !(match[1] || match[2])) return null;
  const exercise = EXERCISES.find(([names]) => re(`(?:${names})`).test(match[4]));
  const rest = match[5] ? Number(match[5]) * (/^m/i.test(match[6]) ? 60 : 1) : undefined;
  return {
    type: "startWorkout",
    ...V,
    exerciseId: exercise![1],
    sets: Number(match[2] ?? 1),
    reps: Number(match[3]),
    ...(rest === undefined ? {} : { restSeconds: rest }),
  };
}

// ——— Alarm ———
const ALARM = re(
  `(?:weck(?:e)? mich|stell(?:e)? (?:mir )?(?:den |einen |meinen )?wecker|wecker(?: stellen)?:?)(?: (?:bitte|jeden tag|täglich|morgens|morgen früh|morgen|heute))*(?: (?:um|auf|für))? ${TIME}`,
);
const ALARM_OFF = re(
  "(?:(?:schalte?|stell(?:e)?|mach(?:e)?) (?:den |meinen )?wecker (?:aus|ab)|wecker (?:aus|ab)(?:schalten|stellen)?)",
);
function alarm(text: string): MiraAlarmActionCard | null {
  if (ALARM_OFF.test(text)) return { type: "setAlarm", ...V, enabled: false };
  const match = ALARM.exec(text);
  const time = match && clock(match[1]);
  return time ? { type: "setAlarm", ...V, enabled: true, time } : null;
}

// ——— Days, routines and reminders ———
const WEEKDAYS = [
  "sonntag",
  "montag",
  "dienstag",
  "mittwoch",
  "donnerstag",
  "freitag",
  "samstag",
] as const;
const DAY = `(?:${WEEKDAYS.join("|")})`;
const ROUTINE = re(
  `(erinnere mich |routine:? )?(jeden tag|täglich|jeden werktag|werktags|am wochenende|jedes wochenende|(?:jeden )?${DAY}s?(?:(?:,| und|, und)(?: jeden)? ${DAY}s?)*)(?: (?:an|ans|daran))? (.+)`,
);
const STATEMENT =
  /(?:^| )(?:ich|wir|du|er|sie|es|man|was|wie|warum|wann|wer|ist|war|hat|gibt)(?: |$)/i;
function routine(text: string): MiraRoutineActionCard | null {
  const match = ROUTINE.exec(text);
  if (!match) return null;
  const when = match[2].toLowerCase();
  const task = match[3].trim();
  // A single "Montag …" is one day, not every week; and a routine knows no time of day.
  if (/^(?:um |gegen )?\d|(?:^| )um \d|(?:^| )uhr(?: |$)/i.test(task) || STATEMENT.test(task))
    return null;
  if (!match[1] && !/(?:en|ern|eln|tun)$/i.test(task)) return null;
  let days: number[];
  if (when === "jeden tag" || when === "täglich") days = [0, 1, 2, 3, 4, 5, 6];
  else if (when.includes("werktag")) days = [1, 2, 3, 4, 5];
  else if (when.includes("wochenende")) days = [6, 0];
  else {
    const names = when.match(new RegExp(`${DAY}s?`, "g")) ?? [];
    if (!when.startsWith("jeden ") && !names.every((name) => name.endsWith("s"))) return null;
    days = [...new Set(names.map((name) => WEEKDAYS.findIndex((day) => name.startsWith(day))))];
  }
  const title = named(task);
  return { type: "createRoutine", ...V, name: title.slice(0, 60).trim(), days, tasks: [title] };
}

const WHEN = `(heute|morgen|übermorgen|am ${DAY}|am \\d{1,2}\\.\\d{1,2}\\.(?:\\d{4})?)`;
/** The next day that these words can mean. */
function dayOf(words: string, now: Date): Date | null {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const word = words.toLowerCase();
  const numbers = /(\d{1,2})\.(\d{1,2})\.(\d{4})?/.exec(word);
  if (word === "morgen") date.setDate(date.getDate() + 1);
  else if (word === "übermorgen") date.setDate(date.getDate() + 2);
  else if (numbers) {
    const [, d, m, y] = numbers.map(Number);
    const today = new Date(date);
    date.setFullYear(y || now.getFullYear(), m - 1, d);
    if (!y && date < today) date.setFullYear(now.getFullYear() + 1);
    if (date.getMonth() !== m - 1) return null;
  } else if (word !== "heute") {
    const target = WEEKDAYS.findIndex((name) => word.endsWith(name));
    if (target < 0) return null;
    date.setDate(date.getDate() + ((target - date.getDay() + 7) % 7 || 7));
  }
  return date;
}
const REMIND_FIRST = re(
  `erinnere mich ${WHEN}(?: früh| abend| mittag)? um ${TIME}(?: daran,?| an| ans)? (.+)`,
);
const REMIND_LAST = re(`erinnere mich (?:an|ans) (.+?) ${WHEN} um ${TIME}`);
function reminder(text: string, now: Date): MiraReminderActionCard | null {
  const first = REMIND_FIRST.exec(text);
  const last = first ? null : REMIND_LAST.exec(text);
  const [day, at, title] = first
    ? [first[1], first[2], first[3]]
    : last
      ? [last[2], last[3], last[1]]
      : [];
  // "um 8" may be the morning or the evening; that is not for Mira to decide.
  if (!day || !at || !title || !/uhr|[:.]\d{2}/i.test(at)) return null;
  const time = clock(at);
  const date = dayOf(day, now);
  if (!time || !date) return null;
  return {
    type: "saveReminder",
    ...V,
    mode: "create",
    title: named(title),
    date: calendarDate(date),
    time,
  };
}

// ——— Lists, school and tools ———
const SHOPPING = [
  re(
    "(?:setze?|schreibe?|packe?|füge?|tue?|mache?)(?: (?:bitte|noch|mir))* (.+?)(?: noch)? (?:auf|zu|zur) (?:die |den |meine[nr]? |der )?(?:einkaufsliste|einkaufszettel|einkaufs liste)(?: hinzu)?",
  ),
  re("(.+?) (?:auf|zu|zur) (?:die |den |meine[nr]? |der )?(?:einkaufsliste|einkaufszettel)"),
  re("(?:einkaufsliste|einkaufszettel|einkaufen):? (.+)"),
];
function shopping(text: string): MiraShoppingActionCard | null {
  const found = SHOPPING.map((shape) => shape.exec(text)?.[1]).find(Boolean);
  if (!found || STATEMENT.test(found)) return null;
  return { type: "addShopping", ...V, items: splitShopping(found) };
}

const COUNTDOWN = re(
  "countdown:?(?: (?:bis|für|zu|zum|zur))? (.+?),?(?: ist)?(?: am| bis)? (\\d{1,2}\\.\\d{1,2}\\.(?:\\d{4})?)",
);
function countdown(text: string, now: Date): MiraCountdownActionCard | null {
  // The full stop after "23.7." was taken off as the end of the sentence.
  const match = COUNTDOWN.exec(/\d$/.test(text) && !/\d{4}$/.test(text) ? `${text}.` : text);
  const date = match && dayOf(match[2], now);
  return date
    ? { type: "addCountdown", ...V, title: named(match[1]), date: calendarDate(date) }
    : null;
}

const GRADE = re(
  "(?:(?:ich )?hab(?:e)? )?(?:heute )?(note:? )?(?:eine? )?([1-6](?:[.,]\\d{1,2})?|eins|zwei|drei|vier|fünf|sechs)( ?[+-]| plus| minus)? in ([\\p{L}][\\p{L} ]{1,40}?)( bekommen| geschrieben| zurückbekommen| eintragen)?",
);
function grade(text: string): MiraGradeActionCard | null {
  const match = new RegExp(GRADE.source, "iu").exec(text);
  // "3 in Berlin" is no mark.
  if (!match || !(match[1] || match[5])) return null;
  const sign = match[3] ? (/[+p]/i.test(match[3]) ? "+" : "-") : "";
  const value = parseGrade(`${WORDS[match[2].toLowerCase()] ?? match[2]}${sign}`, "grades");
  return value === null ? null : { type: "addGrade", ...V, subject: named(match[4]), grade: value };
}

function flashcards(text: string): MiraCardsActionCard | null {
  const match = /^(?:lern|kartei)karten?(?: ([\p{L}\d ]{2,40}))?:\s*([\s\S]+)$/iu.exec(text);
  if (!match) return null;
  const { cards, skipped } = parseCards(match[2]);
  if (!cards.length || skipped) return null;
  return { type: "createCards", ...V, deck: match[1]?.trim() || "Allgemein", cards };
}

const TOOL_NAMES = (Object.entries(ALO_TOOLS) as [AloToolId, { name: string }][]).map(
  ([id, { name }]) => [id, name.toLowerCase()] as const,
);
const METRONOME = re(
  "(?:(?:starte?|stelle?) )?(?:das )?metronom(?: auf| mit)? (\\d{2,3})(?: ?bpm)?",
);
const PLATES_FOR = re(
  "(?:welche )?(?:hantel)?scheiben (?:brauche ich )?(?:für|bei) (\\d{1,3}(?:[.,]\\d{1,2})?) ?(?:kg|kilo)",
);
const FREE = re(
  `wann hab(?:e)? ich (heute|morgen|übermorgen|am ${DAY}|am \\d{1,2}\\.\\d{1,2}\\.(?:\\d{4})?)(?: noch)?(?: frei| zeit)`,
);
const OPEN = re(
  "(?:(?:öffne|zeige?|starte?)(?: mir)?(?: (?:den|das|die|meinen?|mein))? )?(?:alo )?(.+?)(?: öffnen)?",
);
function tool(text: string, now: Date): MiraToolActionCard | null {
  const open = (id: AnyToolId, start?: string): MiraToolActionCard => ({
    type: "openTool",
    ...V,
    tool: id,
    ...(start ? { start } : {}),
  });
  const beat = METRONOME.exec(text);
  if (beat) return open("metronome", beat[1]);
  const load = PLATES_FOR.exec(text);
  if (load) return open("plates", load[1]);
  const free = FREE.exec(text);
  const day = free && dayOf(free[1], now);
  if (day) return open("freetime", calendarDate(day));
  const name = OPEN.exec(text)?.[1].toLowerCase();
  const found = TOOL_NAMES.find(([, one]) => one === name || one === `${name}s`);
  if (found) return open(found[0]);
  // New workspace/studio commands require a literal request, rather than a mention.
  if (!name || !/^(?:öffne|zeige?|starte?)\b/i.test(text)) return null;
  const normalized = name.replace(/[-–—]+/g, " ").trim();
  const matches = ALO_TOOL_CATALOG.filter((entry) => {
    const title = entry.title.toLocaleLowerCase("de-DE").replace(/[-–—]+/g, " ");
    return title === normalized || title === `alo ${normalized}` || entry.id === normalized;
  });
  return matches.length === 1 ? open(matches[0].id) : null;
}

/** Two values for the same day belong on one card; two amounts of water add up. */
function merge(cards: MiraActionCard[]): MiraActionCard[] | null {
  const merged: MiraActionCard[] = [];
  for (const card of cards) {
    const before = merged.findIndex((one) => one.type === "logHealth");
    if (card.type !== "logHealth" || before < 0) {
      merged.push(card);
      continue;
    }
    const other = merged[before] as MiraHealthActionCard;
    const twice = (["sleepHours", "sleepQuality", "mood"] as const).some(
      (key) => card[key] !== undefined && other[key] !== undefined,
    );
    if (twice) return null;
    const waterMl = (other.waterMl ?? 0) + (card.waterMl ?? 0);
    merged[before] = { ...other, ...card, ...(waterMl ? { waterMl } : {}) };
  }
  return merged;
}

const checked = (card: MiraActionCard | null, check: (card: unknown) => MiraActionCard | null) =>
  card && check(card);

/** One card, several cards in one, or null when any part is not understood. */
export function parseMiraCommand(
  input: string,
  check: (card: unknown) => MiraActionCard | null,
  explicit: (text: string) => MiraActionCard | null,
  now = new Date(),
): MiraActionCard | null {
  // Words for cards may be long; everything else is one short wish.
  const words = flashcards(input.trim());
  if (words) return check(words);
  if (input.length > 600) return null;
  const text = input
    .trim()
    .replace(/[.!?]+$/, "")
    .replace(/^(?:(?:hey|hallo|ok) )?(?:mira[,:]? )?(?:bitte )?/i, "")
    .replace(/[ \t]+/g, " ")
    .replace(/^(trage?) bitte /i, "$1 ");
  if (input.includes("?")) return text.includes("?") ? null : checked(tool(text, now), check);
  const known = (part: string): MiraActionCard | null => {
    const clean = part
      .trim()
      .replace(/^(?:und|dann|außerdem) /i, "")
      .replace(/^bitte /i, "")
      .replace(/,? bitte$/i, "");
    const card =
      health(clean) ??
      workout(clean) ??
      alarm(clean) ??
      reminder(clean, now) ??
      shopping(clean) ??
      countdown(clean, now) ??
      grade(clean) ??
      routine(clean) ??
      explicit(clean) ??
      tool(clean, now);
    return checked(card, check);
  };
  const pieces = text.split(/(\s*(?:\n|;|\. |,|\s(?:und|dann)\s)\s*)/i);
  if (pieces.length > 49) return known(text);
  // Every wish on its own where that makes sense; a pause still stays with its exercise.
  const best: (MiraActionCard[] | null)[] = [];
  best[pieces.length + 1] = [];
  for (let from = pieces.length - 1; from >= 0; from -= 2) {
    best[from] = pieces[from].trim() ? null : (best[from + 2] ?? null);
    for (let to = pieces.length; to > from; to -= 2) {
      const rest = best[to + 1];
      if (!rest || rest.length + 1 <= (best[from]?.length ?? 0)) continue;
      const card = known(pieces.slice(from, to).join(""));
      if (card) best[from] = [card, ...rest];
    }
  }
  const cards = best[0];
  if (!cards || cards.length > MAX_BUNDLE) return null;
  const actions = merge(cards);
  if (!actions?.length) return null;
  if (actions.length === 1) return check(actions[0]);
  return check({ type: "bundle", ...V, actions });
}
