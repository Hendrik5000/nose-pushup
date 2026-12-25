// Alo 1.274: Wochenblick-Widget — echte kommende Termine + Aufgaben-Status
// auf einen Blick. Ehrlich: lokal auf diesem Gerät gespeichert (user-scoped),
// keine Cloud-Synchronisation und keine erfundenen Termine oder Zahlen.

import { useEffect, useMemo, useState } from "react";
import { CalendarRange, ChevronDown, Download, ListTodo } from "lucide-react";
import { downloadTimetableCalendarFile } from "@/lib/timetable-calendar-file";
import {
  currentTimetableSlot,
  describeTimetableEntry,
  formatDuration,
  describeWeekOutlook,
  filterUpcomingTimetableSlotsByDay,
  formatDayKey,
  readTimetable,
  minutesRemaining,
  minutesUntil,
  sumSlotMinutes,
  todayTimetableWindow,
  upcomingTimetableSlots,
  upcomingTimetableWeekCounts,
  type TimetableEntry,
} from "@/lib/timetable";
import { formatAloCalendarDayLabel } from "@/lib/alo-calendar-day";
import {
  countTasksDoneOn,
  countTasksDoneSince,
  countTasksDue,
  countTasksDueUntil,
  readTasks,
  taskCounts,
  type DashboardTask,
} from "@/lib/tasks";

/** Sichtbares Limit — der Rest wird ehrlich als "+X weitere" benannt. */
const MAX_VISIBLE = 8;

export function DashboardWeekCard({ userId }: { userId: string }) {
  return <AccountWeekCard key={userId} userId={userId} />;
}

function AccountWeekCard({ userId }: { userId: string }) {
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [tasks, setTasks] = useState<DashboardTask[]>([]);
  const [readState, setReadState] = useState<"loading" | "ready" | "error">("loading");
  const [retry, setRetry] = useState(0);
  const loaded = readState === "ready";

  // Echte Gerätezeit als Minuten-Ticker — "Jetzt"/"Morgen" bleiben aktuell.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      const storage = window.localStorage;
      const nextEntries = readTimetable(storage, userId);
      const nextTasks = readTasks(storage, userId);
      setEntries(nextEntries);
      setTasks(nextTasks);
      setReadState("ready");
    } catch {
      setEntries([]);
      setTasks([]);
      setReadState("error");
    }
  }, [userId, retry]);

  // Alo 1.294: Ehrliches Aufklappen — der versteckte Rest ist echte Vorschau,
  // kein stiller Schnitt; standardmäßig geklappt (8 sichtbar).
  const [showAll, setShowAll] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [calendarMessage, setCalendarMessage] = useState<string | null>(null);

  const slots = useMemo(() => upcomingTimetableSlots(entries, now), [entries, now]);
  const counts = useMemo(() => taskCounts(tasks), [tasks]);
  const slot = useMemo(() => currentTimetableSlot(entries, now), [entries, now]);
  // Alo 1.278: Echter „Als Nächstes"-Kandidat aus der sortierten Vorschau —
  // nur relevant, wenn gerade nichts läuft.
  const nextUp = useMemo(() => {
    if (slot.current) return null;
    return slots.find((item) => item.status === "upcoming") ?? null;
  }, [slot, slots]);
  // Alo 1.276/1.277: Echte Zählungen gegen das echte heutige Datum.
  // Alo 1.341: Zentraler Tages-Schlüssel aus der Timetable-Lib.
  const today = useMemo(() => formatDayKey(now), [now]);
  const due = useMemo(() => countTasksDue(tasks, today), [tasks, today]);
  const doneToday = useMemo(() => countTasksDoneOn(tasks, today), [tasks, today]);
  // Alo 1.310: Ehrlicher Wochen-Vorausblick aus echten Fälligkeiten.
  const dueWeek = useMemo(() => countTasksDueUntil(tasks, today), [tasks, today]);
  // Alo 1.316: Echtes heutiges Zeitfenster aus den eingetragenen Zeiten.
  const todayWindow = useMemo(() => todayTimetableWindow(entries, now), [entries, now]);
  // Die kompakte Grafik fasst dieselben echten Vorschau-Slots pro Kalendertag zusammen.
  const weekDays = useMemo(() => upcomingTimetableWeekCounts(slots, now), [slots, now]);
  const weekEventCount = weekDays.reduce((total, day) => total + day.count, 0);
  const maxWeekDayCount = Math.max(1, ...weekDays.map((day) => day.count));
  // Alo 1.279: Echte 7-Tage-Rückblick-Zählung aus den echten Zeitstempeln.
  const doneWeek = useMemo(() => {
    const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    return countTasksDoneSince(tasks, since);
  }, [tasks, now]);

  // Alo 1.286: Ehrliche Screenreader-Zusammenfassung — nur wahre Anteile.
  const outlook = useMemo(
    () =>
      describeWeekOutlook({
        upcomingCount: slots.length,
        openTasks: counts.open,
        overdueTasks: due.overdue,
        doneToday,
        dueWithinWeek: dueWeek,
      }),
    [slots.length, counts.open, due.overdue, doneToday, dueWeek],
  );

  const activeDay = weekDays.find(({ date }) => formatDayKey(date) === selectedDay);
  const dayKey = activeDay ? formatDayKey(activeDay.date) : null;
  const scopedSlots = useMemo(
    () => filterUpcomingTimetableSlotsByDay(slots, dayKey),
    [slots, dayKey],
  );
  const visible = showAll ? scopedSlots : scopedSlots.slice(0, MAX_VISIBLE);
  const hidden = scopedSlots.length - visible.length;

  const selectDay = (day: string | null) => {
    setSelectedDay(day);
    setShowAll(false);
    setCalendarMessage(null);
  };
  const groups = useMemo(() => {
    const byLabel = new Map<string, typeof visible>();
    for (const item of visible) {
      const list = byLabel.get(item.label) ?? [];
      list.push(item);
      byLabel.set(item.label, list);
    }
    return [...byLabel.entries()];
  }, [visible]);

  return (
    <section
      className="rounded-3xl border border-border bg-card/60 p-4"
      aria-label="Wochenblick — kommende Termine und offene Aufgaben"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
          <CalendarRange aria-hidden="true" className="size-4" />
          Wochenblick
        </h2>
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1.5 text-right">
          <span className="text-xs tabular-nums text-muted-foreground">
            {readState === "error"
              ? "Nicht verfügbar"
              : !loaded
                ? "Lädt…"
                : counts.open === 0 && counts.total > 0
                  ? "Alle Aufgaben erledigt"
                  : `${counts.open} ${counts.open === 1 ? "Aufgabe" : "Aufgaben"} offen`}
          </span>
          {loaded && due.overdue > 0 && (
            <span className="inline-flex shrink-0 items-center rounded-full border border-destructive/30 bg-destructive/10 px-2 py-1 text-[10px] font-semibold leading-none tabular-nums text-destructive">
              {due.overdue} überfällig
            </span>
          )}
        </div>
      </div>
      {loaded && (
        // Alo 1.286 + 1.315: sr-only Zusammenfassung — nur wahre Teile,
        // jetzt inklusive ehrlicher 7-Tage-Fälligkeiten.
        <p className="sr-only">{outlook}</p>
      )}
      {loaded && slots.length > 0 && (
        // Alo 1.281: Ehrlicher Kopfzähler — wie viele Termine in der Vorschau stehen.
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          {slots.length} {slots.length === 1 ? "kommender Termin" : "kommende Termine"}
        </p>
      )}

      {readState === "loading" && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          Lade Wochenblick…
        </p>
      )}

      {readState === "error" && (
        <div className="mt-3 rounded-xl bg-muted/40 p-3">
          <p role="status" className="text-sm text-muted-foreground">
            Stundenplan oder Aufgaben konnten nicht gelesen werden. Gespeicherte Einträge wurden
            nicht verändert.
          </p>
          <button
            type="button"
            onClick={() => {
              setReadState("loading");
              setRetry((value) => value + 1);
            }}
            className="mt-2 min-h-11 rounded-full border border-border px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Erneut laden
          </button>
        </div>
      )}

      {loaded && (
        <>
          {slot.current ? (
            <p className="mt-3 rounded-xl border border-primary bg-primary/10 p-3 text-sm">
              <span className="mr-2 inline-flex items-center rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-primary">
                Jetzt
              </span>
              <span className="font-semibold">{slot.current.title}</span>
              {(() => {
                // Alo 1.280: Echte verbleibende Minuten der laufenden Stunde.
                const remaining = minutesRemaining(slot.current, now);
                return remaining === null ? null : (
                  <span className="ml-2 text-[11px] font-semibold tabular-nums text-primary">
                    noch {remaining} min
                  </span>
                );
              })()}
              <span className="block text-xs tabular-nums text-muted-foreground">
                {slot.current.start}–{slot.current.end}
                {slot.current.room ? ` · ${slot.current.room}` : ""}
              </span>
            </p>
          ) : nextUp ? (
            // Alo 1.278: Ehrlicher „Als Nächstes"-Hinweis, wenn gerade nichts läuft.
            <p className="mt-3 rounded-xl border border-border/70 bg-background/40 p-3 text-sm">
              <span className="mr-2 inline-flex items-center rounded-full border border-border/60 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Als Nächstes
              </span>
              <span className="font-semibold">{nextUp.entry.title}</span>
              {(() => {
                // Alo 1.283: Echte Zeit bis zum n\u00e4chsten Termin (aufrundend).
                const until = minutesUntil(nextUp.date, now);
                return until === null ? null : (
                  <span className="ml-2 text-[11px] font-semibold tabular-nums text-muted-foreground">
                    in {formatDuration(until)}
                  </span>
                );
              })()}
              <span className="block text-xs tabular-nums text-muted-foreground">
                {/* Alo 1.343: Echte Start-Ende-Spanne statt nur der Startzeit. */}
                {nextUp.label} · {nextUp.entry.start}–{nextUp.entry.end}
                {nextUp.entry.room ? ` · ${nextUp.entry.room}` : ""}
              </span>
            </p>
          ) : null}

          {slots.length === 0 && !activeDay && (
            <p className="mt-3 text-sm text-muted-foreground">
              Keine kommenden Termine im Stundenplan. Trage Termine im Stundenplan-Widget ein — sie
              erscheinen dann hier.
            </p>
          )}

          {(weekEventCount > 0 || dayKey !== null) && (
            <div className="mt-3 rounded-xl border border-border/70 bg-background/40 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  Termine · nächste 7 Tage
                </span>
                <span className="text-[11px] font-semibold tabular-nums text-foreground">
                  {weekEventCount} {weekEventCount === 1 ? "Termin" : "Termine"}
                </span>
              </div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-pressed={dayKey === null}
                  onClick={() => selectDay(null)}
                  className="min-h-9 rounded-full border border-border px-3 text-xs font-medium aria-pressed:bg-foreground aria-pressed:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Alle 7 Tage
                </button>
                <span className="text-xs text-muted-foreground">Tag antippen</span>
              </div>
              <div
                role="group"
                aria-label="Termine pro Tag in den nächsten sieben Tagen"
                className="grid grid-cols-7 gap-0.5 sm:gap-1.5"
              >
                {weekDays.map(({ date, count }) => {
                  const { dayOfMonth, weekday } = formatAloCalendarDayLabel(date);
                  const fullDate = date.toLocaleDateString("de-DE", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  });
                  const barHeight = count
                    ? Math.max(6, Math.round((count / maxWeekDayCount) * 32))
                    : 2;
                  const barColor = count ? "bg-primary" : "bg-border";
                  const key = formatDayKey(date);
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={dayKey === key}
                      aria-current={key === today ? "date" : undefined}
                      aria-label={`${fullDate}${key === today ? " (Heute)" : ""}: ${count} ${count === 1 ? "Termin" : "Termine"}`}
                      onClick={() => selectDay(dayKey === key ? null : key)}
                      className="flex min-h-11 min-w-0 flex-col items-center gap-1 rounded-xl px-0.5 py-2 aria-pressed:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span aria-hidden="true" className="text-[10px] font-semibold tabular-nums">
                        {count}
                      </span>
                      <span aria-hidden="true" className="flex h-8 w-full items-end justify-center">
                        <span
                          className={`w-3 rounded-full motion-safe:transition-[height] motion-safe:duration-300 ${barColor}`}
                          style={{ height: `${barHeight}px` }}
                        />
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-[9px] font-semibold tabular-nums text-foreground/80"
                      >
                        {dayOfMonth}
                      </span>
                      <span aria-hidden="true" className="text-[9px] text-muted-foreground">
                        {key === today ? "Heute" : weekday}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeDay && scopedSlots.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              Keine kommenden Termine am{" "}
              {activeDay.date.toLocaleDateString("de-DE", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
              .
            </p>
          )}

          {calendarMessage && (
            <p role="status" className="mt-2 text-xs text-muted-foreground">
              {calendarMessage}
            </p>
          )}

          {groups.length > 0 && (
            <div className="mt-3 flex flex-col gap-3">
              {groups.map(([label, group]) => (
                <div key={label}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {label}
                  </p>
                  <p className="mt-0.5 text-[10px] tabular-nums text-muted-foreground">
                    {/* Alo 1.335: Echte Stunden-Summe der echten Termine an diesem Tag. */}
                    {formatDuration(sumSlotMinutes(group))}{" "}
                    {group.length === scopedSlots.filter((item) => item.label === label).length
                      ? "insgesamt"
                      : "angezeigt"}
                  </p>
                  <ul className="mt-1 flex flex-col gap-2">
                    {group.map(({ entry, status, date }) => (
                      <li
                        key={`${entry.id}-${formatDayKey(date)}`}
                        className={
                          status === "running"
                            ? "rounded-xl border border-primary bg-primary/10"
                            : "rounded-xl border border-border/70 bg-background/40"
                        }
                      >
                        <details className="group">
                          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                            <span className="min-w-0 flex-1 text-sm">
                              <span className="block break-words font-semibold [overflow-wrap:anywhere]">
                                {entry.title}
                              </span>
                              <span className="block text-xs tabular-nums text-muted-foreground">
                                {entry.start}–{entry.end}
                              </span>
                            </span>
                            {status === "running" ? (
                              <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                                Jetzt
                              </span>
                            ) : null}
                            <ChevronDown
                              aria-hidden="true"
                              className="size-4 shrink-0 text-muted-foreground motion-safe:transition-transform group-open:rotate-180"
                            />
                          </summary>
                          <div className="space-y-1 px-3 pb-3 text-xs text-muted-foreground">
                            <p>
                              {date.toLocaleDateString("de-DE", {
                                weekday: "long",
                                day: "numeric",
                                month: "long",
                                year: "numeric",
                              })}
                            </p>
                            {entry.room ? (
                              <p className="break-words [overflow-wrap:anywhere]">
                                Raum / Ort: {entry.room}
                              </p>
                            ) : null}
                            {entry.teacher ? (
                              <p className="break-words [overflow-wrap:anywhere]">
                                Lehrkraft: {entry.teacher}
                              </p>
                            ) : null}
                            <p className="sr-only">{describeTimetableEntry(entry)}</p>
                            <p>Wöchentliche Stundenplanvorlage</p>
                            <button
                              type="button"
                              onClick={() => {
                                try {
                                  downloadTimetableCalendarFile({ entry, date }, new Date());
                                  setCalendarMessage("Kalenderdatei zum Download vorbereitet.");
                                } catch (error) {
                                  setCalendarMessage(
                                    error instanceof Error
                                      ? error.message
                                      : "Export fehlgeschlagen.",
                                  );
                                }
                              }}
                              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-3 font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <Download aria-hidden="true" className="size-4" />
                              Termin als Kalenderdatei
                            </button>
                            <p>
                              Nur dieses Datum, Titel, Uhrzeit und ggf. Raum. Keine Lehrkraft.
                              Ferien und Ausfälle sind nicht berücksichtigt.
                            </p>
                          </div>
                        </details>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {hidden > 0 && !showAll ? (
                // Alo 1.294: Ehrlicher Aufklapp-Button statt stillem Abschneiden.
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  aria-expanded={false}
                  className="inline-flex min-h-9 items-center self-start rounded-full border border-border/70 px-3 text-xs text-muted-foreground transition hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  +{hidden} {hidden === 1 ? "weiteren Termin anzeigen" : "weitere Termine anzeigen"}
                </button>
              ) : null}
              {showAll && scopedSlots.length > MAX_VISIBLE ? (
                <button
                  type="button"
                  onClick={() => setShowAll(false)}
                  aria-expanded={true}
                  className="inline-flex min-h-9 items-center self-start rounded-full border border-border/70 px-3 text-xs text-muted-foreground transition hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  Weniger anzeigen
                </button>
              ) : null}
            </div>
          )}

          {todayWindow !== null && (
            // Alo 1.316: Echtes heutiges Zeitfenster — nur bei heutigen Terminen.
            <p className="mt-1 text-[11px] text-muted-foreground">
              Heute: {todayWindow.start}–{todayWindow.end} Uhr
            </p>
          )}

          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-background/40 p-3">
            <span className="inline-flex items-center gap-2 text-sm">
              <ListTodo aria-hidden="true" className="size-4 text-muted-foreground" />
              <span className="font-semibold">{counts.done}</span> von {counts.total} Aufgaben
              erledigt
            </span>
            <span className="text-[11px] text-muted-foreground">
              {counts.total === 0 ? "Noch nichts eingetragen" : `${counts.open} offen`}
            </span>
          </div>
          {counts.total > 0 && (
            // Alo 1.312: Ehrlicher Fortschritt im Wochenblick — echte Zählung.
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={counts.total}
              aria-valuenow={counts.done}
              aria-label={`${counts.done} von ${counts.total} Aufgaben erledigt`}
              className="mt-2"
            >
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/50">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300"
                  style={{ width: `${Math.round((counts.done / counts.total) * 100)}%` }}
                />
              </div>
            </div>
          )}
          {due.dueToday > 0 && (
            <p className="mt-2 text-xs font-semibold text-primary">{due.dueToday} heute fällig</p>
          )}
          {doneToday > 0 && (
            <p className="mt-2 text-xs font-semibold text-primary">Heute erledigt: {doneToday}</p>
          )}
          {doneWeek > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">
              In den letzten 7 Tagen erledigt: {doneWeek}
            </p>
          )}
          {dueWeek > 0 && (
            // Alo 1.310: Ehrliche 7-Tage-Vorausschau — überfällige zählen nicht mit.
            <p className="mt-1 text-xs text-muted-foreground">
              Fällig in den nächsten 7 Tagen: {dueWeek}
            </p>
          )}
        </>
      )}

      <p className="mt-1 text-[11px] text-muted-foreground">
        Lokal auf diesem Gerät gespeichert — Stundenplan & Aufgaben, keine Cloud-Synchronisation.
      </p>
    </section>
  );
}
