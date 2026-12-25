// Alo 1.270: Stundenplan-Widget — eintragen, ansehen, entfernen.
// Ehrlich: lokal auf diesem Gerät gespeichert (user-scoped), keine Cloud-
// Synchronisation und keine erfundenen Fächer.

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Pencil, Plus, Trash2 } from "lucide-react";
import { duplicateTimetableEntry } from "@/lib/timetable-duplicate";
import { searchTimetableTitles } from "@/lib/timetable-search";
import { timetableDraftConflicts, upcomingTimetableDates } from "@/lib/timetable-preview";
import {
  addTimetableEntry,
  editTimetableEntry,
  averageEntriesPerActiveDay,
  busiestWeekday,
  busiestWeekdayMinutes,
  countEntriesPerDay,
  countTimetableTitles,
  nextTimetableDay,
  countEarlyStarts,
  countLateEnds,
  countTimetableDays,
  countEntriesWithoutRoom,
  countUpcomingToday,
  hasWeekendEntries,
  currentTimetableSlot,
  describeTimetableEntry,
  describeTimetableSummary,
  findDuplicateTimetableEntry,
  freeWeekdays,
  findTimetableConflicts,
  formatDuration,
  loadTimetable,
  readTimetableForEdit,
  longestTimetableEntry,
  minutesRemaining,
  minutesUntil,
  minutesPerDay,
  removeTimetableEntry,
  timetableDaySpan,
  timetableDurationBuckets,
  timetableMorningAfternoon,
  timetableRooms,
  timetableEntryDuration,
  totalTimetableMinutes,
  saveTimetable,
  getTimetableFormDay,
  timetableDayIndex,
  timetableEntriesForDay,
  TIMETABLE_DAYS,
  TIMETABLE_TEACHER_MAX,
  TIMETABLE_ENTRIES_MAX,
  type TimetableEntry,
} from "@/lib/timetable";

const INPUT_CLASS =
  "min-h-11 min-w-0 w-full rounded-xl border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function DashboardTimetableCard({ userId }: { userId: string }) {
  return <DashboardTimetableForAccount key={userId} userId={userId} />;
}

function DashboardTimetableForAccount({ userId }: { userId: string }) {
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [selectedViewDay, setSelectedViewDay] = useState<number | null>(null);
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("09:00");
  const [title, setTitle] = useState("");
  const [room, setRoom] = useState("");
  const [teacher, setTeacher] = useState("");
  const [editing, setEditing] = useState<TimetableEntry | null>(null);
  const [search, setSearch] = useState("");
  const [focusSearchId, setFocusSearchId] = useState<string | null>(null);
  const searchDetails = useRef<HTMLDetailsElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const focusEditId = useRef<string | null>(null);
  useEffect(() => {
    if (editing || !focusEditId.current) return;
    const target = Array.from(
      sectionRef.current?.querySelectorAll<HTMLButtonElement>("[data-timetable-edit]") ?? [],
    ).find((button) => button.dataset.timetableEdit === focusEditId.current);
    focusEditId.current = null;
    target?.focus({ preventScroll: true });
  }, [editing, entries]);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    setEntries(loadTimetable(window.localStorage, userId));
    setSelectedDay(null);
    setLoaded(true);
  }, [userId]);

  const today = timetableDayIndex(now);
  const day = getTimetableFormDay(selectedDay, today);
  const viewDay = selectedViewDay ?? today;
  const dayEntries = timetableEntriesForDay(entries, viewDay);
  const searchResults = useMemo(() => searchTimetableTitles(entries, search), [entries, search]);
  useEffect(() => {
    if (!focusSearchId) return;
    const row = Array.from(
      sectionRef.current?.querySelectorAll<HTMLLIElement>("[data-timetable-entry]") ?? [],
    ).find((item) => item.dataset.timetableEntry === focusSearchId);
    row?.focus();
    setFocusSearchId(null);
  }, [focusSearchId, viewDay]);
  const todays = viewDay === today ? dayEntries : [];
  const others = viewDay !== today ? dayEntries : [];

  // Alo 1.272: Echte Gerätezeit als Minuten-Ticker — „Jetzt"/„Als Nächstes"
  // aktualisieren sich selbst, ohne geratene Zustände.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const slot = useMemo(() => currentTimetableSlot(entries, now), [entries, now]);
  // Alo 1.275: Echte Überschneidungen im Plan werden benannt, nicht versteckt.
  const conflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (const { a, b } of findTimetableConflicts(entries)) {
      ids.add(a.id);
      ids.add(b.id);
    }
    return ids;
  }, [entries]);

  // Alo 1.281: Echte Wochenübersicht — Zähler pro Wochentag.
  const perDay = useMemo(() => countEntriesPerDay(entries), [entries]);
  const maxEntriesPerDay = Math.max(1, ...perDay);
  const todayIdx = useMemo(() => timetableDayIndex(now), [now]);
  // Alo 1.289: Echte Wochenlast — Summe aller eingetragenen Minuten.
  const weeklyMinutes = useMemo(() => totalTimetableMinutes(entries), [entries]);
  // Alo 1.290: Ehrlicher vollster Tag aus der echten Wochenverteilung.
  const busiest = useMemo(() => busiestWeekday(entries), [entries]);
  // Alo 1.292: Ehrliches "Heute noch" aus der echten Gerätezeit.
  const upcomingToday = useMemo(() => countUpcomingToday(entries, now), [entries, now]);
  // Alo 1.296: Ehrliche Screenreader-Zusammenfassung.
  const summary = useMemo(() => describeTimetableSummary(entries, now), [entries, now]);
  // Alo 1.303–1.305: Echte Minuten je Tag, echte Spannweite, längster Block.
  const perDayMinutes = useMemo(() => minutesPerDay(entries), [entries]);
  const daySpan = useMemo(() => timetableDaySpan(entries), [entries]);
  const longest = useMemo(() => longestTimetableEntry(entries), [entries]);
  // Alo 1.314: Echte Anzahl unterschiedlicher Tage mit Terminen.
  const entryDays = useMemo(() => countTimetableDays(entries), [entries]);
  // Alo 1.306–1.308: Tageszeit-Verteilung, echte Räume, terminfreie Tage.
  const timeOfDay = useMemo(() => timetableMorningAfternoon(entries), [entries]);
  const rooms = useMemo(() => timetableRooms(entries), [entries]);
  const freeDays = useMemo(() => freeWeekdays(entries), [entries]);
  // Alo 1.327–1.329: Echte Randzeiten und Wochenend-Termine aus den Zeiten.
  const earlyStarts = useMemo(() => countEarlyStarts(entries), [entries]);
  const lateEnds = useMemo(() => countLateEnds(entries), [entries]);
  const weekend = useMemo(() => hasWeekendEntries(entries), [entries]);
  // Alo 1.330–1.332: Echte Lücken, Durchschnittslast und Dauer-Buckets.
  const withoutRoom = useMemo(() => countEntriesWithoutRoom(entries), [entries]);
  const avgPerActiveDay = useMemo(() => averageEntriesPerActiveDay(entries), [entries]);
  const buckets = useMemo(() => timetableDurationBuckets(entries), [entries]);
  // Alo 1.333/1.334/1.336: Echter nächster Termin-Tag, vollster Tag mit
  // echter Minutenzahl, echte Anzahl verschiedener Titel.
  const nextDay = useMemo(() => nextTimetableDay(entries, now), [entries, now]);
  const busiestMinutes = useMemo(() => busiestWeekdayMinutes(entries), [entries]);
  const titleCount = useMemo(() => countTimetableTitles(entries), [entries]);

  const persist = (next: TimetableEntry[]): boolean => {
    try {
      setEntries(saveTimetable(window.localStorage, userId, next));
      setError(null);
      return true;
    } catch {
      setError("Stundenplan konnte nicht lokal gespeichert werden.");
      return false;
    }
  };

  const submit = () => {
    // Alo 1.275: Echte Duplikate werden ehrlich abgelehnt statt still doppelt
    // gespeichert (gleicher Tag, gleiche Zeiten, gleicher Titel, gleicher Ort).
    if (findDuplicateTimetableEntry(entries, { day, end, room, start, title })) {
      setFormError(
        "Dieser Termin existiert bereits — gleicher Tag, gleiche Zeiten, gleicher Titel.",
      );
      return;
    }
    if (entries.length >= TIMETABLE_ENTRIES_MAX) {
      setFormError(
        `Der Stundenplan enthält bereits ${TIMETABLE_ENTRIES_MAX} Termine. Entferne einen Termin, bevor du einen neuen einträgst.`,
      );
      return;
    }
    const { entries: next, entry } = addTimetableEntry(entries, {
      day,
      end,
      room,
      start,
      title,
      teacher,
    });
    if (!entry) {
      setFormError("Bitte Titel, gültige Zeiten (Ende nach Start) und einen Wochentag angeben.");
      return;
    }
    setFormError(null);
    if (persist(next)) {
      setTitle("");
      setRoom("");
      setTeacher("");
      setSelectedViewDay(day === today ? null : day);
    }
  };

  return (
    <section
      ref={sectionRef}
      className="rounded-3xl border border-border bg-card/60 p-4"
      aria-label="Stundenplan — deine eingetragenen Termine"
    >
      <div className="flex flex-col gap-1">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
          <CalendarDays aria-hidden="true" className="size-4" />
          Stundenplan
        </h2>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs tabular-nums text-muted-foreground">
          <span>
            {entries.length} {entries.length === 1 ? "Eintrag" : "Einträge"}
            {loaded && entryDays > 0 ? (
              // Alo 1.314: Echte Anzahl unterschiedlicher Tage mit Terminen.
              <span className="ml-1">
                · {entryDays} {entryDays === 1 ? "Tag" : "Tage"}
              </span>
            ) : null}
          </span>
          {conflictIds.size > 0 ? (
            <span className="font-semibold text-destructive">
              {conflictIds.size} Termine mit Überschneidungen
            </span>
          ) : null}
        </div>
      </div>

      {loaded && weeklyMinutes > 0 && (
        // Alo 1.289: Echte Wochenlast + vollster Tag + "Heute noch" — nur
        // wahre Anteile, ehrlich benannt.
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          {formatDuration(weeklyMinutes)} pro Woche
          {/* Alo 1.334: Der vollster Tag wird jetzt unten MIT echter Minutenzahl gezeigt. */}
          {upcomingToday > 0 ? (
            <span className="ml-1 font-semibold text-primary">
              · heute noch {upcomingToday} {upcomingToday === 1 ? "Termin" : "Termine"}
            </span>
          ) : null}
        </p>
      )}
      {loaded && <p className="sr-only">{summary}</p>}

      {loaded && daySpan !== null && (
        // Alo 1.304 + 1.305: Echte Spannweite und längster Block — nur wahre
        // Angaben aus den eingetragenen Zeiten.
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer rounded-lg py-2 font-medium">Wochenstatistik</summary>
          <p className="mt-1 break-words text-[11px] text-muted-foreground">
            {daySpan.start}–{daySpan.end} Uhr
            {longest !== null ? (
              <span className="ml-1">
                · längster Block: {longest.title} ({formatDuration(timetableEntryDuration(longest))}
                )
              </span>
            ) : null}
            {timeOfDay.morning + timeOfDay.afternoon > 0 ? (
              <span className="ml-1">
                · vormittags {timeOfDay.morning} · nachmittags {timeOfDay.afternoon}
              </span>
            ) : null}
            {rooms.length > 0 ? <span className="ml-1">· Räume: {rooms.join(", ")}</span> : null}
            {freeDays.length > 0 && freeDays.length < 7 ? (
              <span className="ml-1">
                · frei: {freeDays.map((day) => TIMETABLE_DAYS[day]?.slice(0, 2)).join(", ")}
              </span>
            ) : null}
            {earlyStarts > 0 ? <span className="ml-1">· vor 09:00: {earlyStarts}</span> : null}
            {lateEnds > 0 ? <span className="ml-1">· nach 17:00: {lateEnds}</span> : null}
            {weekend ? <span className="ml-1">· Termine am Wochenende</span> : null}
            {withoutRoom > 0 ? <span className="ml-1">· ohne Raum: {withoutRoom}</span> : null}
            {avgPerActiveDay !== null ? (
              <span className="ml-1">
                · Ø {avgPerActiveDay.toLocaleString("de-DE")} Termin
                {avgPerActiveDay === 1 ? "" : "e"} je Aktivtag
              </span>
            ) : null}
            {buckets.short > 0 ? (
              <span className="ml-1">· kurz (bis 45 min): {buckets.short}</span>
            ) : null}
            {buckets.medium > 0 ? (
              <span className="ml-1">· mittel (45–90 min): {buckets.medium}</span>
            ) : null}
            {buckets.long > 0 ? (
              <span className="ml-1">· lang (über 90 min): {buckets.long}</span>
            ) : null}
            {nextDay !== null ? (
              <span className="ml-1">
                · nächster Termin-Tag:{" "}
                {nextDay.date.toLocaleDateString("de-DE", { weekday: "long" })},{" "}
                {nextDay.date.getDate()}.{nextDay.date.getMonth() + 1}. ({nextDay.count})
              </span>
            ) : null}
            {busiest !== null && busiestMinutes !== null ? (
              <span className="ml-1">
                · vollster Tag: {TIMETABLE_DAYS[busiestMinutes.day]} mit{" "}
                {formatDuration(busiestMinutes.minutes)}
              </span>
            ) : null}
            {titleCount > 0 && titleCount < entries.length ? (
              <span className="ml-1">· {titleCount} verschiedene Titel</span>
            ) : null}
          </p>
        </details>
      )}

      {loaded && (
        <div
          role="group"
          aria-label="Termine pro Wochentag"
          className="mt-3 grid grid-cols-7 gap-1"
        >
          {TIMETABLE_DAYS.map((dayLabel, index) => (
            <button
              type="button"
              key={dayLabel}
              onClick={() => setSelectedViewDay(index === todayIdx ? null : index)}
              aria-pressed={index === viewDay}
              aria-current={index === todayIdx ? "date" : undefined}
              aria-label={`${dayLabel}, ${perDay[index]} ${perDay[index] === 1 ? "Termin" : "Termine"}${index === todayIdx ? ", heute" : ""}`}
              title={`${dayLabel}: ${perDay[index]} ${perDay[index] === 1 ? "Termin" : "Termine"}${perDayMinutes[index]! > 0 ? ` · ${formatDuration(perDayMinutes[index]!)}` : ""}`}
              className={
                index === viewDay
                  ? "flex min-h-11 min-w-0 flex-col items-center rounded-xl bg-foreground px-0.5 py-1.5 text-background focus-visible:outline-ring"
                  : "flex min-h-11 min-w-0 flex-col items-center rounded-xl bg-secondary/60 px-0.5 py-1.5 text-foreground focus-visible:outline-ring"
              }
            >
              <span className="text-[10px] font-semibold uppercase tracking-wide">
                {dayLabel.slice(0, 2)}
              </span>
              <span className="text-xs font-bold tabular-nums">{perDay[index]}</span>
              <span className="text-[9px] leading-3" aria-hidden="true">
                {index === todayIdx ? "Heute" : "\u00a0"}
              </span>
              <span
                aria-hidden="true"
                className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted/70"
              >
                <span
                  className="block h-full rounded-full bg-primary"
                  style={{ width: `${(perDay[index] / maxEntriesPerDay) * 100}%` }}
                />
              </span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {!loaded && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          Lade Stundenplan…
        </p>
      )}

      {loaded && entries.length > 0 && (
        <details ref={searchDetails} className="mt-2 text-sm">
          <summary className="cursor-pointer rounded-lg py-2 font-medium">Termin suchen</summary>
          <label className="mt-1 flex flex-col gap-1 text-xs text-muted-foreground">
            Titel durchsuchen
            <input
              type="search"
              className={INPUT_CLASS}
              value={search}
              maxLength={60}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="z. B. Mathe"
            />
          </label>
          {search.trim() && (
            <>
              <p role="status" className="mt-2 text-xs text-muted-foreground">
                {searchResults.length === 0
                  ? "Kein Termin mit diesem Titel."
                  : `${searchResults.length} Treffer`}
              </p>
              <ul className="mt-1 space-y-1">
                {searchResults.slice(0, 8).map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      disabled={editing !== null}
                      className="min-h-11 w-full rounded-lg px-2 py-1 text-left hover:bg-accent disabled:opacity-40 focus-visible:outline-ring"
                      onClick={() => {
                        setSelectedViewDay(entry.day === today ? null : entry.day);
                        setSearch("");
                        if (searchDetails.current) searchDetails.current.open = false;
                        setFocusSearchId(entry.id);
                      }}
                    >
                      <span className="block break-words font-medium">{entry.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {TIMETABLE_DAYS[entry.day]} · {entry.start}–{entry.end}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {searchResults.length > 8 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  8 Treffer angezeigt. Suche eingrenzen für weitere.
                </p>
              )}
              {editing && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Beende zuerst die Bearbeitung einer bestehenden Stunde.
                </p>
              )}
            </>
          )}
        </details>
      )}

      {loaded && (
        <div className="mt-3 flex flex-col gap-2" role="region" aria-label="Ausgewählter Wochentag">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              {viewDay === today ? "Heute · " : ""}
              {TIMETABLE_DAYS[viewDay]}
            </h3>
            {viewDay !== today && (
              <button
                type="button"
                className="min-h-11 text-xs font-medium"
                onClick={() => setSelectedViewDay(null)}
              >
                Zu heute
              </button>
            )}
          </div>
          {editing && (
            <TimetableEditor
              key={editing.id}
              entry={editing}
              entries={entries}
              now={now}
              onCancel={() => {
                focusEditId.current = editing.id;
                setEditing(null);
                try {
                  const latest = readTimetableForEdit(window.localStorage, userId);
                  setEntries(latest);
                  setError(null);
                  const entry = latest.find((item) => item.id === editing.id);
                  if (entry) setSelectedViewDay(entry.day === today ? null : entry.day);
                } catch {
                  setError("Stundenplan konnte nicht lokal gelesen werden.");
                }
              }}
              onSave={(input, mode) => {
                let latest: TimetableEntry[];
                try {
                  latest = readTimetableForEdit(window.localStorage, userId);
                } catch {
                  return "Stundenplan konnte nicht lokal gelesen werden. Der Entwurf bleibt erhalten.";
                }
                const result =
                  mode === "copy"
                    ? duplicateTimetableEntry(latest, editing, input)
                    : editTimetableEntry(latest, editing, input);
                if ("error" in result) {
                  if (result.error === "changed")
                    return "Dieser Termin wurde inzwischen verändert oder entfernt. Brich die Bearbeitung ab und öffne ihn erneut.";
                  if (result.error === "duplicate")
                    return mode === "copy"
                      ? "Ein Termin entspricht bereits diesen Angaben. Wähle andere Zeiten oder einen anderen Tag."
                      : "Ein anderer Termin entspricht bereits diesen Angaben.";
                  if (result.error === "full")
                    return "Der Stundenplan ist voll. Entferne zuerst einen Termin.";
                  return "Bitte einen Titel, gültige Zeiten (Ende nach Start) und einen Wochentag angeben.";
                }
                if (!persist(result.entries))
                  return "Änderung konnte nicht lokal gespeichert werden.";
                focusEditId.current = result.entry.id;
                setEditing(null);
                setSelectedViewDay(result.entry.day === today ? null : result.entry.day);
                return null;
              }}
            />
          )}
          {dayEntries.length === 0 && (
            <p className="text-sm text-muted-foreground">
              An diesem Wochentag ist nichts eingetragen.
            </p>
          )}
          {todays.length > 0 && (
            <div>
              <ul className="mt-1 flex flex-col gap-2">
                {todays.map((entry) => (
                  <li
                    key={entry.id}
                    data-timetable-entry={entry.id}
                    tabIndex={-1}
                    className={
                      slot.current?.id === entry.id
                        ? "rounded-xl border border-primary bg-primary/10 p-3"
                        : "rounded-xl border border-primary/30 bg-primary/5 p-3"
                    }
                  >
                    <TimetableRow
                      entry={entry}
                      badge={
                        slot.current?.id === entry.id
                          ? "Jetzt"
                          : slot.next?.id === entry.id
                            ? "Als Nächstes"
                            : undefined
                      }
                      remaining={
                        slot.current?.id === entry.id ? minutesRemaining(entry, now) : null
                      }
                      until={
                        // Alo 1.309: Ehrliches "in X min" am nächsten heutigen Termin.
                        slot.next?.id === entry.id
                          ? minutesUntil(
                              (() => {
                                const date = new Date(now);
                                date.setHours(
                                  Number(entry.start.slice(0, 2)),
                                  Number(entry.start.slice(3)),
                                  0,
                                  0,
                                );
                                return date;
                              })(),
                              now,
                            )
                          : null
                      }
                      conflict={conflictIds.has(entry.id)}
                      onEdit={() => setEditing(entry)}
                      editing={editing !== null}
                      onRemove={() => persist(removeTimetableEntry(entries, entry.id))}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {others.length > 0 && (
            <ul className="flex flex-col gap-2">
              {others.map((entry) => (
                <li
                  key={entry.id}
                  data-timetable-entry={entry.id}
                  tabIndex={-1}
                  className="rounded-xl border border-border/70 bg-background/40 p-3"
                >
                  <TimetableRow
                    entry={entry}
                    conflict={conflictIds.has(entry.id)}
                    onEdit={() => setEditing(entry)}
                    editing={editing !== null}
                    onRemove={() => persist(removeTimetableEntry(entries, entry.id))}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <details className="mt-4 rounded-xl bg-secondary/40 p-3">
        <summary className="cursor-pointer text-sm font-semibold">Termin eintragen</summary>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="col-span-2 flex flex-col gap-1 text-xs text-muted-foreground">
            Titel
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={60}
              className={INPUT_CLASS}
              placeholder="z. B. Mathe, Training, Meeting"
              aria-label="Titel des Termins"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Tag
            <select
              value={day}
              onChange={(event) => setSelectedDay(Number(event.target.value))}
              className={INPUT_CLASS}
              aria-label="Wochentag"
            >
              {TIMETABLE_DAYS.map((label, index) => (
                <option key={label} value={index}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Raum / Ort (optional)
            <input
              value={room}
              onChange={(event) => setRoom(event.target.value)}
              maxLength={30}
              className={INPUT_CLASS}
              placeholder="z. B. Raum 204"
              aria-label="Raum oder Ort"
            />
          </label>
          <label className="col-span-2 flex flex-col gap-1 text-xs text-muted-foreground">
            Lehrkraft (optional)
            <input
              value={teacher}
              onChange={(event) => setTeacher(event.target.value)}
              maxLength={TIMETABLE_TEACHER_MAX}
              className={INPUT_CLASS}
              aria-label="Lehrkraft"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Von
            <input
              type="time"
              value={start}
              onChange={(event) => setStart(event.target.value)}
              className={INPUT_CLASS}
              aria-label="Startzeit"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Bis
            <input
              type="time"
              value={end}
              onChange={(event) => setEnd(event.target.value)}
              className={INPUT_CLASS}
              aria-label="Endzeit"
            />
          </label>
        </div>
        <TimetablePreview
          title={title}
          day={day}
          start={start}
          end={end}
          now={now}
          entries={entries}
        />
        {formError && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {formError}
          </p>
        )}
        {editing && (
          <p className="mt-2 text-xs text-muted-foreground">
            Beende zuerst die Bearbeitung einer bestehenden Stunde.
          </p>
        )}
        <button
          type="button"
          onClick={submit}
          disabled={editing !== null}
          className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold transition hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Plus aria-hidden="true" className="size-4" />
          Eintragen
        </button>
      </details>

      <p className="mt-1 text-[11px] text-muted-foreground">
        Lokal auf diesem Gerät gespeichert — keine Cloud-Synchronisation.
      </p>
    </section>
  );
}

function TimetablePreview({
  title,
  day,
  start,
  end,
  now,
  entries,
  excludeId,
}: {
  title: string;
  day: number;
  start: string;
  end: string;
  now: Date;
  entries: TimetableEntry[];
  excludeId?: string;
}) {
  const dates = title.trim() ? upcomingTimetableDates(day, start, end, now) : [];
  const conflicts = title.trim()
    ? timetableDraftConflicts(entries, day, start, end, excludeId)
    : [];
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer rounded-lg py-2 font-medium">
        Nächste drei mögliche Termine
        {conflicts.length > 0 && (
          <span className="ml-1 text-destructive">· {conflicts.length} Überschneidungen</span>
        )}
      </summary>
      {conflicts.length > 0 && (
        <div className="mb-2 rounded-xl bg-background/60 p-2">
          <p className="font-medium">Überschneidungen im Wochenplan</p>
          <ul className="mt-1 space-y-1 text-muted-foreground">
            {conflicts.map((item) => (
              <li key={item.id} className="break-words [overflow-wrap:anywhere]">
                {item.title} · {item.overlapStart}–{item.overlapEnd}
              </li>
            ))}
          </ul>
        </div>
      )}
      {dates.length > 0 ? (
        <ul className="space-y-1 text-muted-foreground">
          {dates.map((date) => (
            <li key={date.toISOString()} className="break-words tabular-nums">
              {date.toLocaleDateString("de-DE", {
                weekday: "short",
                day: "numeric",
                month: "numeric",
                year: "numeric",
              })}{" "}
              · {start}–{end}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">Bitte einen Titel und gültige Zeiten eingeben.</p>
      )}
      <p className="mt-1 text-muted-foreground">
        Nach Wochenvorlage und lokaler Gerätezeit. Ferien und Ausfälle sind nicht berücksichtigt.
        Noch nicht gespeichert.
      </p>
    </details>
  );
}

function TimetableEditor({
  entry,
  entries,
  now,
  onCancel,
  onSave,
}: {
  entry: TimetableEntry;
  entries: TimetableEntry[];
  now: Date;
  onCancel: () => void;
  onSave: (input: Omit<TimetableEntry, "id">, mode: "edit" | "copy") => string | null;
}) {
  const [draft, setDraft] = useState<Omit<TimetableEntry, "id">>({
    day: entry.day,
    start: entry.start,
    end: entry.end,
    title: entry.title,
    room: entry.room,
    teacher: entry.teacher ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"edit" | "copy">("edit");
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    titleRef.current?.focus();
  }, []);
  const change = <K extends keyof typeof draft>(field: K, value: (typeof draft)[K]) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setError(null);
  };
  return (
    <form
      className="rounded-xl bg-secondary/40 p-3"
      aria-label={mode === "copy" ? "Neuen Stundenplanentwurf speichern" : "Stundenplan bearbeiten"}
      onSubmit={(event) => {
        event.preventDefault();
        setError(onSave(draft, mode));
      }}
    >
      <h3 className="break-words text-sm font-semibold [overflow-wrap:anywhere]">
        {mode === "copy" ? "Neuer Entwurf" : "Bearbeiten"}: {entry.title}
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">
        {mode === "copy"
          ? "Das Original bleibt unverändert. Passe den Tag oder die Zeiten an und speichere bewusst."
          : "Ändert die wöchentliche Vorlage, nicht nur den heutigen Termin."}
      </p>
      {mode === "edit" && (
        <button
          type="button"
          className="mt-2 min-h-11 rounded-xl border border-border px-3 text-xs font-medium"
          onClick={() => {
            setMode("copy");
            setError(null);
            titleRef.current?.focus();
          }}
        >
          Als neuen Entwurf übernehmen
        </button>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="col-span-2 flex flex-col gap-1 text-xs text-muted-foreground">
          Titel
          <input
            className={INPUT_CLASS}
            aria-label="Titel bearbeiten"
            ref={titleRef}
            maxLength={60}
            value={draft.title}
            onChange={(e) => change("title", e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Wochentag
          <select
            className={INPUT_CLASS}
            aria-label="Wochentag bearbeiten"
            value={draft.day}
            onChange={(e) => change("day", Number(e.target.value))}
          >
            {TIMETABLE_DAYS.map((label, index) => (
              <option key={label} value={index}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Raum / Ort (optional)
          <input
            className={INPUT_CLASS}
            aria-label="Raum bearbeiten"
            maxLength={30}
            value={draft.room}
            onChange={(e) => change("room", e.target.value)}
          />
        </label>
        <label className="col-span-2 flex flex-col gap-1 text-xs text-muted-foreground">
          Lehrkraft (optional)
          <input
            className={INPUT_CLASS}
            aria-label="Lehrkraft bearbeiten"
            maxLength={TIMETABLE_TEACHER_MAX}
            value={draft.teacher ?? ""}
            onChange={(e) => change("teacher", e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Von
          <input
            className={INPUT_CLASS}
            aria-label="Startzeit bearbeiten"
            type="time"
            value={draft.start}
            onChange={(e) => change("start", e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Bis
          <input
            className={INPUT_CLASS}
            aria-label="Endzeit bearbeiten"
            type="time"
            value={draft.end}
            onChange={(e) => change("end", e.target.value)}
          />
        </label>
      </div>
      <TimetablePreview
        title={draft.title}
        day={draft.day}
        start={draft.start}
        end={draft.end}
        now={now}
        entries={entries}
        excludeId={mode === "edit" ? entry.id : undefined}
      />
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          className="min-h-11 rounded-xl border border-border text-sm"
          onClick={onCancel}
        >
          Abbrechen
        </button>
        <button
          type="submit"
          className="min-h-11 rounded-xl bg-primary px-2 text-sm font-semibold text-primary-foreground"
        >
          {mode === "copy" ? "Neuen Termin speichern" : "Speichern"}
        </button>
      </div>
    </form>
  );
}

function TimetableRow({
  entry,
  badge,
  remaining,
  until,
  conflict,
  onEdit,
  editing,
  onRemove,
}: {
  entry: TimetableEntry;
  badge?: "Jetzt" | "Als Nächstes";
  /** Alo 1.280: Echte verbleibende Minuten der laufenden Stunde (oder null). */
  remaining?: number | null;
  /** Alo 1.309: Echte Minuten bis zum Start eines kommenden Termins (oder null). */
  until?: number | null;
  conflict?: boolean;
  onEdit: () => void;
  editing: boolean;
  onRemove: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="min-w-0 text-sm">
        <span className="block break-words font-semibold [overflow-wrap:anywhere]">
          {entry.title}
          {badge ? (
            <span className="ml-2 inline-flex items-center rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-primary">
              {badge}
            </span>
          ) : null}
          {typeof remaining === "number" ? (
            <span
              className="ml-1 align-middle text-[10px] font-semibold tabular-nums text-primary"
              title="Echte verbleibende Zeit der laufenden Stunde"
            >
              noch {remaining} min
            </span>
          ) : null}
          {typeof until === "number" ? (
            // Alo 1.309: Echte Zeit bis zum Start — aufrundend, nie "in 0 min".
            <span
              className="ml-1 align-middle text-[10px] font-semibold tabular-nums text-muted-foreground"
              title="Echte Zeit bis zum Beginn dieses Termins"
            >
              in {formatDuration(until)}
            </span>
          ) : null}
          {conflict ? (
            <span
              className="ml-2 inline-flex items-center rounded-full border border-destructive/40 bg-destructive/10 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-destructive"
              title="Überschneidet sich mit einem anderen Termin"
            >
              Überschneidung
            </span>
          ) : null}
        </span>
        <span className="block break-words text-xs tabular-nums text-muted-foreground [overflow-wrap:anywhere]">
          {TIMETABLE_DAYS[entry.day]} · {entry.start}–{entry.end}
          {entry.room ? ` · ${entry.room}` : ""}
        </span>
        {entry.teacher ? (
          <span className="block break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">
            Lehrkraft: {entry.teacher}
          </span>
        ) : null}
        <span className="sr-only">{describeTimetableEntry(entry)}</span>
      </span>
      <div className="flex shrink-0 gap-1">
        <button
          type="button"
          onClick={onEdit}
          disabled={editing}
          aria-label={`${entry.title} bearbeiten`}
          data-timetable-edit={entry.id}
          className="inline-flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-accent disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Pencil aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          disabled={editing}
          aria-label={`${entry.title} aus dem Stundenplan entfernen`}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-border/70 text-muted-foreground transition hover:bg-accent hover:text-foreground active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  );
}
