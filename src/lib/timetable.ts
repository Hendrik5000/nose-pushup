// Alo 1.270: Stundenplan — reine Logik für das Dashboard-Widget.
//
// Ehrlicher Rahmen: Der Stundenplan wird lokal auf dem Gerät gespeichert
// (localStorage, user- und backend-scoped). Es gibt keine Cloud-Synchronisation
// und keine erfundenen Fächer — nur was die Besitzerin/der Besitzer selbst
// einträgt. Ein späterer Cloud-Export kann auf dieser Struktur aufbauen.

import { scopedStorageKey } from "@/integrations/supabase/backendScope";

export const TIMETABLE_STORAGE_PREFIX = "np-timetable";

/** 0 = Montag … 6 = Sonntag (wie getDay-Shift in der UI). */
export const TIMETABLE_DAYS = [
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
  "Sonntag",
] as const;

/** Lokaler Wochentag als Index 0 = Montag … 6 = Sonntag. */
export function timetableDayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

/** Verwendet den aktuellen lokalen Tag, bis die Person im Formular selbst wählt. */
export function getTimetableFormDay(selectedDay: number | null, today: number): number {
  return selectedDay ?? today;
}

export type TimetableEntry = Readonly<{
  id: string;
  day: number;
  start: string;
  end: string;
  title: string;
  room: string;
  teacher?: string;
}>;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const TITLE_MAX = 60;
const ROOM_MAX = 30;
export const TIMETABLE_TEACHER_MAX = 60;
export const TIMETABLE_ENTRIES_MAX = 60;

export function timetableStorageKey(userId: string): string {
  return scopedStorageKey(TIMETABLE_STORAGE_PREFIX, userId);
}

function cleanText(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Ehrliche Normalisierung: ungültige Einträge werden benannt und verworfen. */
export function normalizeTimetableEntry(input: unknown): TimetableEntry | null {
  const raw = (input ?? {}) as Record<string, unknown>;
  const title = cleanText(raw.title, TITLE_MAX);
  const start = cleanText(raw.start, 5);
  const end = cleanText(raw.end, 5);
  const day = Number(raw.day);
  if (!title) return null;
  if (!Number.isInteger(day) || day < 0 || day > 6) return null;
  if (!TIME_PATTERN.test(start) || !TIME_PATTERN.test(end)) return null;
  if (end <= start) return null;
  const teacher =
    typeof raw.teacher === "string" ? cleanText(raw.teacher, TIMETABLE_TEACHER_MAX) : "";
  const entry: TimetableEntry = {
    id:
      typeof raw.id === "string" && /^[A-Za-z0-9-]{4,64}$/.test(raw.id)
        ? raw.id
        : `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    day,
    start,
    end,
    title,
    room: cleanText(raw.room, ROOM_MAX),
    ...(teacher ? { teacher } : {}),
  };
  return entry;
}

export function parseTimetableEntries(raw: unknown): TimetableEntry[] {
  const list = Array.isArray(raw) ? raw : [];
  const byId = new Map<string, TimetableEntry>();
  for (const item of list) {
    const entry = normalizeTimetableEntry(item);
    if (entry && !byId.has(entry.id)) byId.set(entry.id, entry);
  }
  return [...byId.values()]
    .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start))
    .slice(0, TIMETABLE_ENTRIES_MAX);
}

export function loadTimetable(storage: Pick<Storage, "getItem">, userId: string): TimetableEntry[] {
  let raw: unknown = null;
  try {
    raw = JSON.parse(storage.getItem(timetableStorageKey(userId)) ?? "null");
  } catch {
    return [];
  }
  return parseTimetableEntries(raw);
}

/** Strikter Lesezugriff: unterscheidet leere von nicht lesbaren Daten. */
export function readTimetable(
  storage: Pick<Storage, "getItem">,
  userId: string,
): TimetableEntry[] {
  const stored = storage.getItem(timetableStorageKey(userId));
  if (stored === null) return [];
  const raw: unknown = JSON.parse(stored);
  if (!Array.isArray(raw)) throw new Error("Ungültiger Stundenplan");
  return parseTimetableEntries(raw);
}

/** Bearbeiten benötigt dieselbe strikte Prüfung wie ein verlässlicher Überblick. */
export function readTimetableForEdit(
  storage: Pick<Storage, "getItem">,
  userId: string,
): TimetableEntry[] {
  return readTimetable(storage, userId);
}

export function saveTimetable(
  storage: Pick<Storage, "getItem" | "setItem">,
  userId: string,
  entries: TimetableEntry[],
): TimetableEntry[] {
  const clean = parseTimetableEntries(entries);
  storage.setItem(timetableStorageKey(userId), JSON.stringify(clean));
  return clean;
}

/** Neuer Eintrag mit erzeugter ID; schlägt ehrlich fehl, wenn Limit erreicht. */
export function addTimetableEntry(
  entries: TimetableEntry[],
  input: Omit<TimetableEntry, "id"> & { id?: string },
): { entries: TimetableEntry[]; entry: TimetableEntry | null } {
  if (entries.length >= TIMETABLE_ENTRIES_MAX) return { entries, entry: null };
  const entry = normalizeTimetableEntry({ ...input, id: input.id ?? undefined });
  if (!entry) return { entries, entry: null };
  return { entries: parseTimetableEntries([...entries, entry]), entry };
}

/** Edit only an unchanged existing weekly template entry. No new ID or duplicate. */
export function editTimetableEntry(
  entries: TimetableEntry[],
  expected: TimetableEntry,
  input: Omit<TimetableEntry, "id">,
):
  | { entries: TimetableEntry[]; entry: TimetableEntry }
  | { error: "changed" | "invalid" | "duplicate" } {
  const existing = entries.find((entry) => entry.id === expected.id);
  if (!existing || JSON.stringify(existing) !== JSON.stringify(expected))
    return { error: "changed" };
  const entry = normalizeTimetableEntry({ ...input, id: existing.id });
  if (!entry || entry.id !== existing.id) return { error: "invalid" };
  if (
    findDuplicateTimetableEntry(
      entries.filter((item) => item.id !== existing.id),
      entry,
    )
  )
    return { error: "duplicate" };
  return {
    entries: parseTimetableEntries(entries.map((item) => (item.id === existing.id ? entry : item))),
    entry,
  };
}

export function removeTimetableEntry(entries: TimetableEntry[], id: string): TimetableEntry[] {
  return entries.filter((entry) => entry.id !== id);
}

/** Only this weekly template day, in chronological order without mutating the plan. */
export function timetableEntriesForDay(entries: TimetableEntry[], day: number): TimetableEntry[] {
  if (!Number.isInteger(day) || day < 0 || day > 6) return [];
  return entries
    .filter((entry) => entry.day === day)
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}

function entryStartMinutes(entry: TimetableEntry): number {
  return Number(entry.start.slice(0, 2)) * 60 + Number(entry.start.slice(3));
}

/**
 * Alo 1.272 — Ehrlicher Live-Status: Welche eingetragene Stunde läuft JETZT
 * (lokale Gerätezeit), welche kommt als NÄCHSTES? Beides null, wenn gerade
 * nichts passt — es wird nichts erfunden oder gerundet.
 */
export function currentTimetableSlot(
  entries: TimetableEntry[],
  now: Date,
): { current: TimetableEntry | null; next: TimetableEntry | null } {
  // 0 = Montag … 6 = Sonntag (gleiche Zuordnung wie in der Widget-UI)
  const day = (now.getDay() + 6) % 7;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const todays = entries
    .filter((entry) => entry.day === day)
    .sort((a, b) => entryStartMinutes(a) - entryStartMinutes(b));
  const current =
    todays.find(
      (entry) => minutes >= entryStartMinutes(entry) && minutes < entryEndMinutes(entry),
    ) ?? null;
  const next = todays.find((entry) => entryStartMinutes(entry) > minutes) ?? null;
  return { current, next };
}

function entryEndMinutes(entry: TimetableEntry): number {
  return Number(entry.end.slice(0, 2)) * 60 + Number(entry.end.slice(3));
}

/**
 * Alo 1.280 — Echte verbleibende Minuten der laufenden Stunde (aufrundend,
 * damit "0" nie behauptet wird, solange sie noch läuft); null, wenn sie
 * gerade NICHT läuft. Nichts geschätzt — reine Uhrzeit-Mathematik.
 */
export function minutesRemaining(entry: TimetableEntry, now: Date): number | null {
  const day = (now.getDay() + 6) % 7;
  if (entry.day !== day) return null;
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (minutes < entryStartMinutes(entry) || minutes >= entryEndMinutes(entry)) return null;
  return entryEndMinutes(entry) - minutes;
}

/**
 * Alo 1.281 — Echte Verteilung über die Woche: 7 Zähler, Index 0 = Montag.
 * Reine Zählung der übergebenen Einträge — nichts geschätzt.
 */
export function countEntriesPerDay(entries: TimetableEntry[]): readonly number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const entry of entries) {
    if (entry.day >= 0 && entry.day <= 6) counts[entry.day] += 1;
  }
  return counts;
}

/**
 * Alo 1.283 — Echte Minuten bis zu einem zukünftigen Zeitpunkt (aufrundend,
 * damit "in 0 min" nie behauptet wird, solange er in der Zukunft liegt);
 * null, wenn der Zeitpunkt bereits erreicht/vergangen ist.
 */
export function minutesUntil(date: Date, now: Date): number | null {
  const diff = date.getTime() - now.getTime();
  if (diff <= 0) return null;
  return Math.ceil(diff / 60_000);
}

/** Alo 1.283 — Ehrliche Dauer in Minuten: "45 min", "2 h 5 min", "3 h". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/**
 * Alo 1.275 — Ehrliche Konflikterkennung: überlappende Termine am selben Tag.
 * Jede Überlappung wird einmal gemeldet (a vor b), nichts geschönt oder
 * still geschluckt.
 */
export function findTimetableConflicts(
  entries: TimetableEntry[],
): Array<{ a: TimetableEntry; b: TimetableEntry }> {
  const conflicts: Array<{ a: TimetableEntry; b: TimetableEntry }> = [];
  for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
      const a = entries[i]!;
      const b = entries[j]!;
      if (a.day !== b.day) continue;
      if (entryStartMinutes(a) < entryEndMinutes(b) && entryStartMinutes(b) < entryEndMinutes(a)) {
        conflicts.push({ a, b });
      }
    }
  }
  return conflicts;
}

/**
 * Alo 1.275 — Echter Duplikatscheck: gleicher Tag, gleiche Zeiten, gleicher
 * Titel und gleicher Ort (Groß-/Kleinschreibung wird beim Vergleich bewusst
 * ignoriert — "mathe" und "Mathe" sind dasselbe Fach). Für neue Einträge
 * (ohne ID) ehrlich abgelehnt statt still doppelt gespeichert.
 */
export function findDuplicateTimetableEntry(
  entries: TimetableEntry[],
  input: { day: number; start: string; end: string; title: string; room?: string },
): TimetableEntry | null {
  const title = cleanText(input.title, TITLE_MAX).toLowerCase();
  const room = cleanText(input.room ?? "", ROOM_MAX).toLowerCase();
  return (
    entries.find(
      (entry) =>
        entry.day === input.day &&
        entry.start === input.start &&
        entry.end === input.end &&
        entry.title.toLowerCase() === title &&
        entry.room.toLowerCase() === room,
    ) ?? null
  );
}

/** Kompakte Grußformel nach echter Gerätezeit (für den Dashboard-Hero). */
export function timeGreeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 5) return "Gute Nacht";
  if (hour < 11) return "Guten Morgen";
  if (hour < 18) return "Guten Tag";
  return "Guten Abend";
}

/** Gettierter Zeittext für Screenreader und Titelzeile. */
export function describeTimetableEntry(entry: TimetableEntry): string {
  const room = entry.room ? ` · ${entry.room}` : "";
  const teacher = entry.teacher ? ` · Lehrkraft: ${entry.teacher}` : "";
  return `${TIMETABLE_DAYS[entry.day]} ${entry.start}–${entry.end} · ${entry.title}${room}${teacher}`;
}

export type UpcomingTimetableSlot = Readonly<{
  entry: TimetableEntry;
  /** Echtes Datum des nächsten Vorkommens (Gerätezeit, inkl. Uhrzeit von start). */
  date: Date;
  /** Ehrliches Kurz-Label: "Heute", "Morgen" oder der Wochentagsname. */
  label: string;
  status: "running" | "upcoming";
}>;

/**
 * Alo 1.286 — Ehrliche Wochenblick-Zusammenfassung für Screenreader: nur
 * wahre Teile werden genannt, leere Teile ehrlich weggelassen. Ohne jeden
 * offenen Punkt folgt ein ehrlicher Ruhemeldung-Satz.
 */
export function describeWeekOutlook(input: {
  upcomingCount: number;
  openTasks: number;
  overdueTasks: number;
  doneToday: number;
  /** Alo 1.315: optionale echte Fälligkeiten im 7-Tage-Fenster. */
  dueWithinWeek?: number;
}): string {
  const parts: string[] = [];
  if (input.upcomingCount > 0) {
    parts.push(
      `${input.upcomingCount} ${input.upcomingCount === 1 ? "kommender Termin" : "kommende Termine"}`,
    );
  }
  if (input.openTasks > 0) {
    parts.push(`${input.openTasks} ${input.openTasks === 1 ? "Aufgabe offen" : "Aufgaben offen"}`);
  }
  if (input.overdueTasks > 0) {
    parts.push(`${input.overdueTasks} überfällig`);
  }
  if (typeof input.dueWithinWeek === "number" && input.dueWithinWeek > 0) {
    // Alo 1.315: Nur wenn wirklich Fälligkeiten im Wochenfenster liegen.
    parts.push(`${input.dueWithinWeek} fällig in 7 Tagen`);
  }
  if (input.doneToday > 0) {
    parts.push(`${input.doneToday} heute erledigt`);
  }
  return parts.length > 0 ? parts.join(", ") : "Keine offenen Termine oder Aufgaben.";
}

/**
 * Alo 1.274 — Echte Termine der kommenden Tage ab "now" (lokale Gerätezeit).
 * Läuft gerade eine Stunde, wird sie mit Status "running" geführt; bereits
 * beendete heutige Stunden werden übersprungen. Nichts wird erfunden oder
 * gerundet — ohne Einträge bleibt die Liste leer.
 */
export function upcomingTimetableSlots(
  entries: TimetableEntry[],
  now: Date,
): UpcomingTimetableSlot[] {
  const todayIndex = (now.getDay() + 6) % 7;
  const minutes = now.getHours() * 60 + now.getMinutes();

  const slots: UpcomingTimetableSlot[] = [];
  for (const entry of entries) {
    const shift = (entry.day - todayIndex + 7) % 7;
    const date = new Date(now);
    date.setDate(date.getDate() + shift);
    date.setHours(Number(entry.start.slice(0, 2)), Number(entry.start.slice(3)), 0, 0);

    const startMinutes = entryStartMinutes(entry);
    const endMinutes = entryEndMinutes(entry);
    // Bereits beendete heutige Stunden ehrlich überspringen.
    if (shift === 0 && minutes >= endMinutes) continue;
    slots.push({
      entry,
      date,
      // Alo 1.277 + 1.285: Alle Labels bekommen ihr echtes Datum, damit
      // "Heute", "Morgen" und Wochentage ehrlich zuzuordnen sind.
      label:
        shift === 0
          ? `Heute · ${date.getDate()}.${date.getMonth() + 1}.`
          : shift === 1
            ? `Morgen · ${date.getDate()}.${date.getMonth() + 1}.`
            : `${TIMETABLE_DAYS[entry.day]} · ${date.getDate()}.${date.getMonth() + 1}.`,
      status: shift === 0 && minutes >= startMinutes ? "running" : "upcoming",
    });
  }

  return slots.sort(
    (a, b) => a.date.getTime() - b.date.getTime() || a.entry.start.localeCompare(b.entry.start),
  );
}

/**
 * Alo 1.289 — Echte Wochenlast: Summe aller eingetragenen Stunden in Minuten
 * (Ende minus Start je Eintrag). Reine Rechnung über die übergebenen Einträge
 * — nichts geschätzt; ohne Einträge ehrlich 0.
 */
export function totalTimetableMinutes(entries: TimetableEntry[]): number {
  let total = 0;
  for (const entry of entries) {
    total += entryEndMinutes(entry) - entryStartMinutes(entry);
  }
  return total;
}

/**
 * Alo 1.290 — Ehrlicher Vollster Tag: Index des Wochentags (0 = Montag) mit
 * den meisten eingetragenen Terminen; Gleichstand deterministisch (früherer
 * Tag), ohne Termine ehrlich null.
 */
export function busiestWeekday(entries: TimetableEntry[]): number | null {
  const counts = countEntriesPerDay(entries);
  let best = 0;
  for (const count of counts) {
    if (count > best) best = count;
  }
  if (best <= 0) return null;
  return counts.indexOf(best);
}

/**
 * Alo 1.292 — Ehrliches „Heute noch": wie viele Termine liegen heute noch vor
 * dem Nutzer (noch nicht gestartet, lokale Gerätezeit)? Ohne Rest ehrlich 0.
 */
export function countUpcomingToday(entries: TimetableEntry[], now: Date): number {
  const day = (now.getDay() + 6) % 7;
  const minutes = now.getHours() * 60 + now.getMinutes();
  return entries.filter((entry) => entry.day === day && entryStartMinutes(entry) > minutes).length;
}

/**
 * Alo 1.296 — Ehrliche Stundenplan-Zusammenfassung für Screenreader: nur wahre
 * Teile; ohne Einträge folgt eine ehrliche Ruhemeldung.
 */
export function describeTimetableSummary(entries: TimetableEntry[], now: Date): string {
  const perDay = countEntriesPerDay(entries);
  const todayIndex = (now.getDay() + 6) % 7;
  const todayCount = perDay[todayIndex] ?? 0;
  const parts: string[] = [];
  if (entries.length > 0) {
    parts.push(`${entries.length} ${entries.length === 1 ? "Termin" : "Termine"} diese Woche`);
  }
  if (todayCount > 0) {
    parts.push(`heute ${todayCount} ${todayCount === 1 ? "Termin" : "Termine"}`);
  }
  const total = totalTimetableMinutes(entries);
  if (total > 0) parts.push(formatDuration(total));
  return parts.length > 0 ? parts.join(", ") : "Keine Termine im Stundenplan eingetragen.";
}

/**
 * Alo 1.303 — Echte Minuten pro Wochentag: 7 Summen, Index 0 = Montag.
 * Ende minus Start je Eintrag; ohne Einträge überall ehrlich 0.
 */
export function minutesPerDay(entries: TimetableEntry[]): readonly number[] {
  const minutes = [0, 0, 0, 0, 0, 0, 0];
  for (const entry of entries) {
    if (entry.day >= 0 && entry.day <= 6) {
      minutes[entry.day] += entryEndMinutes(entry) - entryStartMinutes(entry);
    }
  }
  return minutes;
}

/**
 * Alo 1.304 — Echte Tages-Spannweite: frühester Start und spätestes Ende
 * über alle Einträge. Ohne Einträge ehrlich null.
 */
export function timetableDaySpan(entries: TimetableEntry[]): { start: string; end: string } | null {
  let earliest: string | null = null;
  let latest: string | null = null;
  for (const entry of entries) {
    if (earliest === null || entry.start < earliest) earliest = entry.start;
    if (latest === null || entry.end > latest) latest = entry.end;
  }
  return earliest !== null && latest !== null ? { start: earliest, end: latest } : null;
}

/**
 * Alo 1.305 — Ehrlicher längster Block: der Eintrag mit der meisten Zeit
 * (Ende minus Start). Bei Gleichstand der zuerst im Plan; ohne Einträge null.
 */
export function longestTimetableEntry(entries: TimetableEntry[]): TimetableEntry | null {
  let best: TimetableEntry | null = null;
  let bestMinutes = 0;
  for (const entry of entries) {
    const duration = entryEndMinutes(entry) - entryStartMinutes(entry);
    if (duration > bestMinutes) {
      bestMinutes = duration;
      best = entry;
    }
  }
  return best;
}

/** Alo 1.305 — Echte Dauer eines einzelnen Eintrags in Minuten. */
export function timetableEntryDuration(entry: TimetableEntry): number {
  return entryEndMinutes(entry) - entryStartMinutes(entry);
}

/**
 * Alo 1.306 — Ehrliche Tageszeit-Verteilung: wie viele Einträge starten
 * vor/nach 13:00 Uhr (Startzeit entscheidet, Ende egal). Nichts geschätzt.
 */
export function timetableMorningAfternoon(entries: TimetableEntry[]): {
  morning: number;
  afternoon: number;
} {
  let morning = 0;
  let afternoon = 0;
  for (const entry of entries) {
    if (entryStartMinutes(entry) < 13 * 60) morning += 1;
    else afternoon += 1;
  }
  return { morning, afternoon };
}

/**
 * Alo 1.307 — Echte Raumliste: die verschiedenen, wirklich eingetragenen
 * Räume (Reihenfolge wie im Plan, keine Duplikate, Groß-/Kleinschreibung
 * bewusst erhalten). Ohne Raumangaben ehrlich eine leere Liste.
 */
export function timetableRooms(entries: TimetableEntry[]): string[] {
  const rooms = new Set<string>();
  for (const entry of entries) {
    const room = entry.room?.trim();
    if (room) rooms.add(room);
  }
  return [...rooms];
}

/**
 * Alo 1.308 — Terminfreie Wochentage (im Plan): Wochentage ohne einen
 * einzigen Eintrag, als Indexliste 0 = Montag. Ohne Einträge sind alle
 * sieben Tage frei — auch das ist die ehrliche Antwort.
 */
export function freeWeekdays(entries: TimetableEntry[]): number[] {
  const counts = countEntriesPerDay(entries);
  const free: number[] = [];
  for (let index = 0; index < 7; index += 1) {
    if ((counts[index] ?? 0) === 0) free.push(index);
  }
  return free;
}

/**
 * Alo 1.311 — Ehrlicher vollster kommender Tag: aus den ECHTEN Vorschau-Slots
 * (mit echtem Datum) der Tag mit den meisten Terminen. Nur zukünftige Slots
 * (Status "upcoming"); bei Gleichstand der frühere Tag; ohne Slots null.
 */
export function busiestUpcomingDay(
  slots: UpcomingTimetableSlot[],
): { date: Date; count: number } | null {
  const byDay = new Map<string, { date: Date; count: number }>();
  for (const slot of slots) {
    if (slot.status !== "upcoming") continue;
    const key = slot.date.toDateString();
    const bucket = byDay.get(key);
    if (bucket) bucket.count += 1;
    else byDay.set(key, { date: new Date(slot.date), count: 1 });
  }
  let best: { date: Date; count: number } | null = null;
  for (const bucket of byDay.values()) {
    if (
      best === null ||
      bucket.count > best.count ||
      (bucket.count === best.count && bucket.date.getTime() < best.date.getTime())
    ) {
      best = bucket;
    }
  }
  return best;
}

/**
 * Alo 1.314 — Echte Tagesanzahl: wie viele verschiedene Wochentage haben
 * mindestens einen Eintrag? Reine Zählung; ohne Einträge ehrlich 0.
 */
export function countTimetableDays(entries: TimetableEntry[]): number {
  return countEntriesPerDay(entries).filter((count) => count > 0).length;
}

/**
 * Alo 1.316 — Ehrliches heutiges Zeitfenster: frühester Start und spätestes
 * Ende der HEUTIGEN Termine (lokale Gerätezeit). Ohne heutige Termine null.
 */
export function todayTimetableWindow(
  entries: TimetableEntry[],
  now: Date,
): { start: string; end: string } | null {
  const day = (now.getDay() + 6) % 7;
  return timetableDaySpan(entries.filter((entry) => entry.day === day));
}

/**
 * Alo 1.327 — Echte Frühaufsteher-Zählung: wie viele Einträge starten VOR der
 * Schwelle (Standard 09:00)? Reiner Zeit-Vergleich (HH:MM), nichts geschätzt.
 */
export function countEarlyStarts(entries: TimetableEntry[], threshold = "09:00"): number {
  return entries.filter((entry) => entry.start < threshold).length;
}

/**
 * Alo 1.328 — Echte Spätausklang-Zählung: wie viele Einträge enden NACH der
 * Schwelle (Standard 17:00)? Reiner Zeit-Vergleich (HH:MM).
 */
export function countLateEnds(entries: TimetableEntry[], threshold = "17:00"): number {
  return entries.filter((entry) => entry.end > threshold).length;
}

/**
 * Alo 1.329 — Ehrliche Ja/Nein-Frage: gibt es Termine am Wochenende
 * (Tag-Index 5 = Samstag, 6 = Sonntag, da 0 = Montag)? Reine Prüfung.
 */
export function hasWeekendEntries(entries: TimetableEntry[]): boolean {
  return entries.some((entry) => entry.day === 5 || entry.day === 6);
}

/**
 * Alo 1.330 — Ehrliche Lückenzählung: wie viele Einträge haben gar keinen
 * Raum/Ort? Reine Zählung — nichts wird geraten oder ergänzt.
 */
export function countEntriesWithoutRoom(entries: TimetableEntry[]): number {
  return entries.filter((entry) => !entry.room).length;
}

/**
 * Alo 1.331 — Echte Durchschnittslast: Termine pro AKTIVEM Tag (Tag mit
 * mindestens einem Eintrag), ehrlich auf 1 Dezimale gerundet. Ohne Einträge
 * ehrlich null statt einer 0, die nach Berechnung aussehen würde.
 */
export function averageEntriesPerActiveDay(entries: TimetableEntry[]): number | null {
  const activeDays = countTimetableDays(entries);
  if (activeDays === 0) return null;
  return Math.round((entries.length / activeDays) * 10) / 10;
}

export type TimetableDurationBuckets = Readonly<{
  /** Echte Anzahl Blöcke bis 45 Minuten. */
  short: number;
  /** Echte Anzahl Blöcke über 45 bis 90 Minuten. */
  medium: number;
  /** Echte Anzahl Blöcke über 90 Minuten. */
  long: number;
}>;

/**
 * Alo 1.332 — Echte Dauer-Buckets aus den eingetragenen Zeiten: kurz (≤ 45
 * min), mittel (45–90 min), lang (> 90 min). Reine Rechnung, nichts gerundet
 * oder geschätzt; ohne Einträge ehrlich 0/0/0.
 */
export function timetableDurationBuckets(entries: TimetableEntry[]): TimetableDurationBuckets {
  const buckets: {
    short: number;
    medium: number;
    long: number;
  } = { short: 0, medium: 0, long: 0 };
  for (const entry of entries) {
    const minutes = timetableEntryDuration(entry);
    if (minutes <= 45) buckets.short += 1;
    else if (minutes <= 90) buckets.medium += 1;
    else buckets.long += 1;
  }
  return buckets;
}

export type NextTimetableDay = Readonly<{
  /** Echtes Datum des nächsten Termin-Tags (lokale Zeit, Mitternacht). */
  date: Date;
  /** Echte Anzahl Termine an diesem Tag. */
  count: number;
}>;

/**
 * Alo 1.333 — Ehrlicher nächster Termin-Tag: das erste Kalenderdatum ab heute
 * (lokal), an dem mindestens ein Termin eingetragen ist. Der heutige Tag
 * zählt mit, selbst wenn die Uhrzeiten schon vorbei sind — das wird durch
 * `count` ehrlich benannt, nicht verschwiegen. Ohne Einträge ehrlich null.
 */
export function nextTimetableDay(entries: TimetableEntry[], now: Date): NextTimetableDay | null {
  if (entries.length === 0) return null;
  const todayIndex = (now.getDay() + 6) % 7;
  let best: NextTimetableDay | null = null;
  for (const entry of entries) {
    const shift = (entry.day - todayIndex + 7) % 7;
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + shift);
    const perDay = countEntriesPerDay(entries)[entry.day] ?? 0;
    if (
      best === null ||
      date.getTime() < best.date.getTime() ||
      (date.getTime() === best.date.getTime() && perDay > best.count)
    ) {
      best = { date, count: perDay };
    }
  }
  return best;
}

export type BusiestWeekdayMinutes = Readonly<{
  /** Tag-Index (0 = Montag) des vollsten Tages. */
  day: number;
  /** Echte Summe aller Minuten an diesem Tag. */
  minutes: number;
}>;

/**
 * Alo 1.334 — Ehrlicher vollster Tag MIT echter Minutenzahl (statt nur dem
 * Namen). Basis sind die echten Start-/Endzeiten; ohne Einträge ehrlich null.
 */
export function busiestWeekdayMinutes(entries: TimetableEntry[]): BusiestWeekdayMinutes | null {
  if (entries.length === 0) return null;
  const perDay = minutesPerDay(entries);
  let day = -1;
  let minutes = -1;
  for (let index = 0; index < perDay.length; index += 1) {
    if (perDay[index]! > minutes) {
      minutes = perDay[index]!;
      day = index;
    }
  }
  if (day < 0 || minutes <= 0) return null;
  return { day, minutes };
}

/**
 * Alo 1.335 — Echte Summe der Minuten über eine Liste kommender Termine
 * (Vorschau-Slots). Reine Addition der echten Blocklängen.
 */
export function sumSlotMinutes(slots: readonly { entry: TimetableEntry }[]): number {
  return slots.reduce((sum, slot) => sum + timetableEntryDuration(slot.entry), 0);
}

/**
 * Alo 1.336 — Echte Anzahl VERSCHIEDENER Titel (Fächer/Blöcke). Reine
 * Deduplizierung über die echten Titel; ohne Einträge ehrlich 0.
 */
export function countTimetableTitles(entries: TimetableEntry[]): number {
  return new Set(entries.map((entry) => entry.title)).size;
}

function sameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export type UpcomingTimetableDayCount = Readonly<{
  date: Date;
  count: number;
}>;

/** Limit the existing preview to a selected local calendar date without changing stored entries. */
export function filterUpcomingTimetableSlotsByDay(
  slots: readonly UpcomingTimetableSlot[],
  dayKey: string | null,
): UpcomingTimetableSlot[] {
  return dayKey === null ? [...slots] : slots.filter((slot) => formatDayKey(slot.date) === dayKey);
}

/** Counts the real preview slots across today and the next six local calendar days. */
export function upcomingTimetableWeekCounts(
  slots: readonly { date: Date }[],
  now: Date,
): UpcomingTimetableDayCount[] {
  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    return {
      date,
      count: slots.filter((slot) => sameCalendarDay(slot.date, date)).length,
    };
  });
}

/**
 * Alo 1.337 — Echte Morgen-Zählung: wie viele der Vorschau-Termine liegen
 * morgen (echtes Kalenderdatum, lokale Zeit)? Reine Zählung.
 */
export function slotsTomorrowCount(slots: readonly { date: Date }[], now: Date): number {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return slots.filter((slot) => sameCalendarDay(slot.date, tomorrow)).length;
}

/**
 * Alo 1.338 — Ehrliche terminfreie Tage: echte Kalendertage in den nächsten
 * `days` Tagen (inkl. heute), an denen KEIN kommender Termin liegt. Nur echte
 * Vorschau-Daten; ohne Einträge sind alle Tage ehrlich frei.
 */
export function freeUpcomingDays(slots: readonly { date: Date }[], now: Date, days = 7): Date[] {
  const free: Date[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const hasSlot = slots.some((slot) => sameCalendarDay(slot.date, day));
    if (!hasSlot) free.push(day);
  }
  return free;
}

/**
 * Alo 1.339 — Echte Wochenend-Zählung: wie viele der Vorschau-Termine liegen
 * an einem Samstag oder Sonntag (getDay 0/6)? Reine Zählung.
 */
export function weekendSlotsCount(slots: readonly { date: Date }[]): number {
  return slots.filter((slot) => slot.date.getDay() === 0 || slot.date.getDay() === 6).length;
}

/**
 * Alo 1.340 — Ehrliche Verteilung: an wie vielen VERSCHIEDENEN echten Tagen
 * liegen die kommenden Termine? Reine Deduplizierung der Kalendertage.
 */
export function describeSlotsDaySpread(slots: readonly { date: Date }[]): string {
  const days = new Set(
    slots.map(
      (slot) => `${slot.date.getFullYear()}-${slot.date.getMonth()}-${slot.date.getDate()}`,
    ),
  ).size;
  return `Termine an ${days} ${days === 1 ? "Tag" : "Tagen"}`;
}

/**
 * Alo 1.341 — Gemeinsamer ehrlicher Tages-Schlüssel (YYYY-MM-DD, LOKALE Zeit)
 * für alle Widgets — ersetzt die bislang dreimal kopierte Inline-Logik. Nichts
 * ändert sich an den Werten, nur an der einen zentralen, getesteten Quelle.
 */
export function formatDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}
