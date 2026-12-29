// Alo 1.273: Aufgaben-Widget — anlegen, abhaken, entfernen.
// Ehrlich: lokal auf diesem Gerät gespeichert (user-scoped), keine Cloud-
// Synchronisation und keine erfundenen Aufgaben.

import { LineField } from "@/components/alo/AloLineField";
import { LoadPlace } from "@/components/alo/LoadProblem";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ListTodo, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  addTask,
  bestDoneWeekday,
  countTasksDoneOn,
  countTasksDue,
  countTasksDueTomorrow,
  countTasksDoneWithoutDoneAt,
  countTasksDueWeekend,
  countOpenTasksWithDue,
  countDuplicateTaskTitles,
  doneTimesToday,
  countTasksWithoutDue,
  dueGroups,
  dueDayChips,
  dueLabelForTask,
  dueTodayTitles,
  taskDueSpread,
  describeTasksSummary,
  doneDayChips,
  formatDoneTimeLocal,
  formatDueLong,
  loadTasks,
  oldestOverdueAgeDays,
  longestDoneStreak,
  nextDueTask,
  overdueTitles,
  removeDoneTasks,
  removeTask,
  renameTask,
  saveTasks,
  sortTasksForDisplay,
  taskStreak,
  toggleTask,
  type DashboardTask,
} from "@/lib/tasks";
import { formatDayKey } from "@/lib/timetable";

const INPUT_CLASS =
  "min-h-11 rounded-xl border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Alo 1.274: Ehrliche Ansichten der eigenen Liste — kein Filter erfindet Aufgaben. */
const TASK_FILTERS = [
  { id: "all", label: "Alle" },
  { id: "open", label: "Offen" },
  { id: "done", label: "Erledigt" },
] as const;

type TaskFilter = (typeof TASK_FILTERS)[number]["id"];

export function DashboardTasksCard({ userId }: { userId: string }) {
  const [tasks, setTasks] = useState<DashboardTask[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [filter, setFilter] = useState<TaskFilter>("all");
  // Alo 1.278: Inline-Umbenennen — nur eine Aufgabe gleichzeitig, ehrlich
  // abgebrochen (Escape/leerer Titel ändert nichts).
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  // Echtes heutiges Datum (YYYY-MM-DD, lokal) für ehrliche Fälligkeits-Anzeige.
  const [today, setToday] = useState("");
  useEffect(() => {
    const updateToday = () => setToday(formatDayKey(new Date()));
    let midnightTimer: number | null = null;
    const scheduleNextMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(now);
      nextMidnight.setHours(24, 0, 0, 0);
      midnightTimer = window.setTimeout(
        () => {
          updateToday();
          scheduleNextMidnight();
        },
        Math.max(0, nextMidnight.getTime() - now.getTime()),
      );
    };
    const refreshLocalDay = () => {
      if (document.visibilityState === "hidden") return;
      if (midnightTimer !== null) window.clearTimeout(midnightTimer);
      updateToday();
      scheduleNextMidnight();
    };
    updateToday();
    scheduleNextMidnight();
    window.addEventListener("focus", refreshLocalDay);
    document.addEventListener("visibilitychange", refreshLocalDay);
    return () => {
      if (midnightTimer !== null) window.clearTimeout(midnightTimer);
      window.removeEventListener("focus", refreshLocalDay);
      document.removeEventListener("visibilitychange", refreshLocalDay);
    };
  }, []);

  useEffect(() => {
    setTasks(loadTasks(window.localStorage, userId));
    setLoaded(true);
  }, [userId]);

  const open = useMemo(() => tasks.filter((task) => !task.done).length, [tasks]);
  const done = useMemo(() => tasks.filter((task) => task.done).length, [tasks]);
  // Alo 1.282: Echte Fälligkeits-Zählung im Kopf — nur wahre Anteile, ehrlich.
  const dueCounts = useMemo(() => countTasksDue(tasks, today), [tasks, today]);
  // Alo 1.317: Echte Morgen-Vorschau im Kopf.
  const dueTomorrow = useMemo(() => countTasksDueTomorrow(tasks, today), [tasks, today]);
  // Alo 1.318: Ehrliche Heute-Vorschau mit echten Titeln.
  const dueTodayList = useMemo(() => dueTodayTitles(tasks, today), [tasks, today]);
  // Alo 1.319: Ehrliche Verteilung aller offenen Aufgaben.
  const groups = useMemo(() => dueGroups(tasks, today), [tasks, today]);
  const groupParts = useMemo(() => {
    const parts: string[] = [];
    if (groups.overdue > 0) parts.push(`${groups.overdue} überfällig`);
    if (groups.today > 0) parts.push(`${groups.today} heute`);
    if (groups.tomorrow > 0) parts.push(`${groups.tomorrow} morgen`);
    if (groups.later > 0) parts.push(`${groups.later} später`);
    if (groups.none > 0) parts.push(`${groups.none} ohne Datum`);
    return parts;
  }, [groups]);
  // Alo 1.320: Echte Fälligkeits-Spannweite (null wenn < 2 verschiedene Daten).
  const dueSpread = useMemo(() => taskDueSpread(tasks, today), [tasks, today]);
  // Alo 1.321: Ehrliche Datenqualität — erledigt ohne echten Zeitstempel.
  const doneWithoutStamp = useMemo(() => countTasksDoneWithoutDoneAt(tasks), [tasks]);
  // Alo 1.344: Echte „heute erledigt“-Zählung für den Kopf aus echten Stempeln.
  const doneTodayCount = useMemo(() => countTasksDoneOn(tasks, today), [tasks, today]);
  // Alo 1.323: Echte Wochenend-Fälligkeiten (heute oder später, Sa/So).
  const dueWeekend = useMemo(() => countTasksDueWeekend(tasks, today), [tasks, today]);
  // Alo 1.324: Ehrliche Abdeckung — offene mit echter Fälligkeit.
  const openWithDue = useMemo(() => countOpenTasksWithDue(tasks), [tasks]);
  // Alo 1.325: Echte Uhrzeiten der heute Erledigten.
  const doneTimes = useMemo(() => doneTimesToday(tasks, today), [tasks, today]);
  // Alo 1.326: Ehrlicher Duplikat-Hinweis aus der echten Liste.
  const duplicateTitles = useMemo(() => countDuplicateTaskTitles(tasks), [tasks]);
  // Alo 1.284: Echte Erledigt-Chips der letzten 7 Tage — nur aus echten
  // doneAt-Zeitstempeln; ohne `today` (erster Render) ehrlich leer.
  const doneChips = useMemo(() => doneDayChips(tasks, today), [tasks, today]);
  const doneChipsTotal = useMemo(
    () => doneChips.reduce((sum, chip) => sum + chip.count, 0),
    [doneChips],
  );
  const doneChipsMax = Math.max(1, ...doneChips.map((chip) => chip.count));
  // Ehrliche Fälligkeitsvorschau heute plus sechs lokale Kalendertage.
  const dueChips = useMemo(() => dueDayChips(tasks, today), [tasks, today]);
  const dueChipsTotal = useMemo(
    () => dueChips.reduce((sum, chip) => sum + chip.count, 0),
    [dueChips],
  );
  const dueChipsMax = Math.max(1, ...dueChips.map((chip) => chip.count));
  // Alo 1.287: Echter Erledigt-Streak — nur aus echten doneAt-Zeitstempeln.
  const streak = useMemo(() => taskStreak(tasks, today), [tasks, today]);
  // Alo 1.288: Bester Erledigt-Wochentag der letzten 30 Tage (echte Stempel).
  const bestWeekday = useMemo(() => bestDoneWeekday(tasks, today), [tasks, today]);
  // Alo 1.291: Ehrliches Alter der ältesten überfälligen Aufgabe.
  const oldestOverdue = useMemo(() => oldestOverdueAgeDays(tasks, today), [tasks, today]);
  // Alo 1.297–1.299: Echte Vorausblicke — nächste Fälligkeit, Lückenzähler,
  // ehrliche Screenreader-Zusammenfassung.
  const nextDue = useMemo(() => nextDueTask(tasks, today), [tasks, today]);
  const withoutDue = useMemo(() => countTasksWithoutDue(tasks), [tasks]);
  const tasksSummary = useMemo(() => describeTasksSummary(tasks, today), [tasks, today]);
  // Alo 1.274: Gefilterte Ansicht — leere Ansichten werden ehrlich benannt.
  const filtered = useMemo(
    () =>
      filter === "all"
        ? tasks
        : tasks.filter((task) => (filter === "done" ? task.done : !task.done)),
    [tasks, filter],
  );
  // Alo 1.300–1.302: Ehrliche Anzeige-Reihenfolge (reine Optik), Überfällig-
  // Vorschau und echte Best-Serie.
  const displayTasks = useMemo(() => sortTasksForDisplay(filtered), [filtered]);
  const overdue = useMemo(() => overdueTitles(tasks, today), [tasks, today]);
  const bestStreak = useMemo(() => longestDoneStreak(tasks, today), [tasks, today]);

  const persist = (next: DashboardTask[]) => {
    try {
      setTasks(saveTasks(window.localStorage, userId, next));
      setError(null);
    } catch {
      setError("Aufgaben konnten nicht lokal gespeichert werden.");
    }
  };

  const startEdit = (task: DashboardTask) => {
    setEditingId(task.id);
    setEditingTitle(task.title);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingTitle("");
  };

  const saveEdit = () => {
    if (!editingId) return;
    const { tasks: next, renamed } = renameTask(tasks, editingId, editingTitle);
    if (!renamed) {
      // Leerer/ungeänderter Titel ändert nichts — ehrlich abbrechen statt
      // die Aufgabe zu zerstören.
      cancelEdit();
      return;
    }
    persist(next);
    cancelEdit();
  };

  const submit = () => {
    const { tasks: next, task } = addTask(tasks, { title, due: due || undefined });
    if (!task) {
      setFormError(
        tasks.length >= 50
          ? "Die Liste ist voll (50 Aufgaben). Bitte erst etwas erledigen oder entfernen."
          : "Bitte einen Titel angeben.",
      );
      return;
    }
    setFormError(null);
    setTitle("");
    setDue("");
    persist(next);
  };

  return (
    <section
      className="rounded-3xl border border-border bg-card/60 p-4"
      aria-label="Aufgaben — deine eigene To-do-Liste"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
          <ListTodo aria-hidden="true" className="size-4" />
          Aufgaben
        </h2>
        <span className="rounded-full border border-border/70 bg-background/60 px-2.5 py-1 text-xs font-medium tabular-nums text-muted-foreground">
          {open} offen
        </span>
      </div>
      {loaded && <p className="sr-only">{tasksSummary}</p>}

      {loaded && tasks.length > 0 && (
        <div
          role="group"
          aria-label="Aufgaben-Kennzahlen"
          className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          <div className="min-h-[84px] rounded-2xl border border-border/70 bg-background/50 p-3">
            <span className="text-[11px] font-medium text-muted-foreground">Offen</span>
            <span className="mt-1 block text-2xl font-semibold tabular-nums text-foreground">
              {open}
            </span>
          </div>
          <div className="min-h-[84px] rounded-2xl border border-border/70 bg-background/50 p-3">
            <span className="text-[11px] font-medium text-muted-foreground">Erledigt</span>
            <span className="mt-1 block text-2xl font-semibold tabular-nums text-primary">
              {done}
            </span>
            {doneTodayCount > 0 && (
              <span className="block text-[10px] text-muted-foreground">
                {doneTodayCount} heute
              </span>
            )}
          </div>
          <div className="min-h-[84px] rounded-2xl border border-border/70 bg-background/50 p-3">
            <span className="text-[11px] font-medium text-muted-foreground">Heute fällig</span>
            <span
              className={`mt-1 block text-2xl font-semibold tabular-nums ${dueCounts.dueToday > 0 ? "text-primary" : "text-foreground"}`}
            >
              {dueCounts.dueToday}
            </span>
          </div>
          <div className="min-h-[84px] rounded-2xl border border-border/70 bg-background/50 p-3">
            <span className="text-[11px] font-medium text-muted-foreground">Überfällig</span>
            <span
              className={`mt-1 block text-2xl font-semibold tabular-nums ${dueCounts.overdue > 0 ? "text-destructive" : "text-foreground"}`}
            >
              {dueCounts.overdue}
            </span>
          </div>
        </div>
      )}

      {loaded && tasks.length > 0 && (
        <details className="mt-3 rounded-2xl border border-border/70 bg-background/40 px-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-xs font-semibold text-foreground [&::-webkit-details-marker]:hidden">
            Weitere Einblicke
            <span className="text-[10px] font-medium text-muted-foreground">
              {streak.days > 0
                ? `${streak.days} Tage Serie`
                : dueTomorrow > 0
                  ? `${dueTomorrow} morgen fällig`
                  : "Details"}
            </span>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </summary>
          <div className="space-y-1 border-t border-border/60 py-3">
            {loaded && dueTodayList.titles.length > 0 && (
              // Alo 1.318: Ehrliche Heute-Vorschau — echte Titel, Rest benannt.
              <p className="mt-2 text-[11px] text-primary">
                Heute fällig:{" "}
                <span className="font-semibold">{dueTodayList.titles.join(", ")}</span>
                {dueTodayList.hidden > 0 ? ` (+${dueTodayList.hidden} weitere)` : ""}
              </p>
            )}

            {loaded && open > 0 && groupParts.length > 0 && (
              // Alo 1.319: Ehrliche Verteilung — nur wahre Anteile werden genannt.
              <p className="mt-1 text-[11px] text-muted-foreground">
                Verteilung: {groupParts.join(" · ")}
              </p>
            )}

            {loaded && dueSpread !== null && (
              // Alo 1.320: Ehrliche Spannweite nur mit zwei echten Daten.
              <p className="mt-1 text-[11px] text-muted-foreground">
                Fälligkeiten zwischen {dueSpread.earliest.split("-").reverse().join(".")} und{" "}
                {dueSpread.latest.split("-").reverse().join(".")}
              </p>
            )}

            {loaded && dueWeekend > 0 && (
              // Alo 1.323: Echte Wochenend-Vorschau aus echten Fälligkeiten.
              <p className="mt-1 text-[11px] text-muted-foreground">
                {dueWeekend} {dueWeekend === 1 ? "Aufgabe fällt" : "Aufgaben fallen"} am Wochenende
                fällig
              </p>
            )}

            {loaded && open > 0 && (
              // Alo 1.324: Ehrliche Abdeckung — wie viel ist wirklich terminiert.
              <p className="mt-1 text-[11px] text-muted-foreground">
                {openWithDue} von {open} offenen {open === 1 ? "Aufgabe hat" : "Aufgaben haben"}{" "}
                eine Fälligkeit
              </p>
            )}

            {loaded && doneTimes.times.length > 0 && (
              // Alo 1.325: Echte Uhrzeiten aus echten doneAt-Zeitstempeln.
              <p className="mt-1 text-[11px] text-muted-foreground">
                Heute erledigt: {doneTimes.times.join(", ")} Uhr
                {doneTimes.hidden > 0 ? ` (+${doneTimes.hidden} weitere)` : ""}
              </p>
            )}

            {loaded && duplicateTitles > 0 && (
              // Alo 1.326: Ehrlicher Datenqualitäts-Hinweis — keine stillen Duplikate.
              <p className="mt-1 text-[11px] text-muted-foreground">
                {duplicateTitles}{" "}
                {duplicateTitles === 1 ? "offene Aufgabe hat" : "offene Aufgaben haben"} denselben
                Titel
              </p>
            )}

            {loaded && doneWithoutStamp > 0 && (
              // Alo 1.321: Ehrlicher Datenqualitäts-Hinweis — nichts erfunden.
              <p className="mt-1 text-[11px] text-muted-foreground">
                {doneWithoutStamp}{" "}
                {doneWithoutStamp === 1 ? "erledigte Aufgabe ohne" : "erledigte Aufgaben ohne"}{" "}
                Zeitstempel
              </p>
            )}

            {loaded && nextDue !== null && nextDue.due ? (
              // Alo 1.297: Ehrlicher Vorausblick — die nächste offene Fälligkeit.
              <p className="mt-2 text-[11px] text-muted-foreground">
                Nächste fällig:{" "}
                <span className="font-semibold text-foreground">{nextDue.title}</span> (
                {formatDueLong(nextDue.due)})
              </p>
            ) : null}

            {loaded && withoutDue > 0 && (
              // Alo 1.298: Ehrliche Lückenzählung — offene Aufgaben ohne Datum.
              <p className="mt-1 text-[11px] text-muted-foreground">
                {withoutDue} {withoutDue === 1 ? "offene Aufgabe ohne" : "offene Aufgaben ohne"}{" "}
                Fälligkeit
              </p>
            )}

            {loaded && overdue.titles.length > 0 && (
              // Alo 1.301: Ehrliche Überfällig-Vorschau — älteste zuerst, Rest benannt.
              <p className="mt-1 text-[11px] text-destructive">
                Überfällig: {overdue.titles.join(", ")}
                {overdue.hidden > 0 ? ` (+${overdue.hidden} weitere)` : ""}
              </p>
            )}

            {loaded && oldestOverdue !== null && (
              // Alo 1.291: Ehrliche Dauer der längsten echten Überfälligkeit.
              <p className="mt-1 text-[11px] text-destructive">
                Längste Überfälligkeit: {oldestOverdue} {oldestOverdue === 1 ? "Tag" : "Tage"}
              </p>
            )}

            {loaded && bestStreak > 0 && (
              // Alo 1.302: Echte Best-Serie aus dem ganzen verfügbaren Verlauf.
              <p className="mt-1 text-[11px] text-muted-foreground">
                Beste Serie:{" "}
                <span className="font-semibold tabular-nums text-primary">{bestStreak}</span>{" "}
                {bestStreak === 1 ? "Tag" : "Tage"} in Folge
              </p>
            )}
            {loaded && streak.days > 0 && (
              // Alo 1.287: Echter Erledigt-Streak — ehrlich benannt, auch wenn heute
              // noch nichts erledigt wurde (dann läuft er "bis gestern").
              <p className="mt-1 text-[11px] text-muted-foreground">
                <span className="font-semibold tabular-nums text-primary">
                  {streak.days} {streak.days === 1 ? "Tag" : "Tage"} in Folge erledigt
                </span>
                {!streak.endedToday ? " (zuletzt gestern)" : ""}
              </p>
            )}
            {loaded && bestWeekday.weekday !== null && (
              // Alo 1.288: Ehrlicher Rückblick aus echten Zeitstempeln — nichts geschätzt.
              <p className="mt-1 text-[11px] text-muted-foreground">
                Meist erledigt am:{" "}
                <span className="font-semibold tabular-nums text-foreground">
                  {
                    [
                      "Sonntag",
                      "Montag",
                      "Dienstag",
                      "Mittwoch",
                      "Donnerstag",
                      "Freitag",
                      "Samstag",
                    ][bestWeekday.weekday]
                  }
                </span>{" "}
                ({bestWeekday.count}× in 30 Tagen)
              </p>
            )}
          </div>
        </details>
      )}

      {loaded && tasks.length > 0 && (
        // Alo 1.293: Ehrlicher Fortschritt — echte Zählung, reine Optik.
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={tasks.length}
          aria-valuenow={done}
          aria-label={`${done} von ${tasks.length} Aufgaben erledigt`}
          className="mt-2"
        >
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/50">
            <div
              data-fill
              className="h-full rounded-full bg-primary transition-[width] duration-300"
              style={{ width: `${Math.round((done / tasks.length) * 100)}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
            {done} von {tasks.length} erledigt
          </p>
        </div>
      )}

      {loaded && done > 0 && (
        <button
          type="button"
          onClick={() => persist(removeDoneTasks(tasks))}
          aria-label={`${done} erledigte Aufgaben aus der Liste entfernen`}
          className="mt-2 inline-flex min-h-11 items-center rounded-full border border-border/70 px-3 text-xs text-muted-foreground transition hover:bg-accent hover:text-foreground active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Erledigte aufräumen ({done})
        </button>
      )}

      {loaded && dueChipsTotal > 0 && (
        <div role="group" aria-label="Fälligkeiten in den nächsten 7 Tagen" className="mt-3">
          <div className="mb-1 flex items-center justify-between gap-2">
            <p className="text-[10px] font-medium text-muted-foreground">Fällig · nächste 7 Tage</p>
            <span className="text-[10px] font-semibold tabular-nums text-foreground">
              {dueChipsTotal} gesamt
            </span>
          </div>
          <ul className="grid grid-cols-7 gap-1.5">
            {dueChips.map((chip) => {
              const barHeight = Math.round((chip.count / dueChipsMax) * 100);
              const taskLabel = chip.count === 1 ? "Aufgabe" : "Aufgaben";
              return (
                <li
                  key={chip.day}
                  title={`${chip.label}: ${chip.count} ${taskLabel} fällig${
                    chip.isToday ? " (heute)" : ""
                  }`}
                  className="flex min-w-0 flex-col items-center gap-1"
                >
                  <span className="sr-only">
                    {chip.label}: {chip.count} {taskLabel} fällig{chip.isToday ? ", heute" : ""}
                  </span>
                  <span aria-hidden="true" className="text-[10px] font-semibold tabular-nums">
                    {chip.count}
                  </span>
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-full max-w-5 items-end overflow-hidden rounded-full bg-muted/70"
                  >
                    {chip.count > 0 && (
                      <span
                        data-grow
                        className={`block min-h-[2px] w-full rounded-full ${
                          chip.isToday ? "bg-primary" : "bg-chart-accent"
                        }`}
                        style={{ height: `${barHeight}%` }}
                      />
                    )}
                  </span>
                  <span
                    aria-hidden="true"
                    className={
                      chip.isToday
                        ? "text-[9px] font-semibold text-primary"
                        : "text-[9px] text-muted-foreground"
                    }
                  >
                    {chip.isToday ? "Heute" : chip.label.slice(0, 2)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {loaded && tasks.length > 0 && doneChips.length > 0 && (
        <div role="group" aria-label="Erledigt in den letzten 7 Tagen" className="mt-3">
          <div className="mb-1 flex items-center justify-between gap-2">
            <p className="text-[10px] font-medium text-muted-foreground">
              Erledigt · letzte 7 Tage
            </p>
            <span className="text-[10px] font-semibold tabular-nums text-foreground">
              {doneChipsTotal} gesamt
            </span>
          </div>
          <ul className="grid grid-cols-7 gap-1.5">
            {doneChips.map((chip) => {
              const barHeight = Math.round((chip.count / doneChipsMax) * 100);
              return (
                <li
                  key={chip.day}
                  title={`${chip.label}: ${chip.count} erledigt${chip.isToday ? " (heute)" : ""}`}
                  className="flex min-w-0 flex-col items-center gap-1"
                >
                  <span className="sr-only">
                    {chip.label}: {chip.count} erledigt{chip.isToday ? ", heute" : ""}
                  </span>
                  <span aria-hidden="true" className="text-[10px] font-semibold tabular-nums">
                    {chip.count}
                  </span>
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-full max-w-5 items-end overflow-hidden rounded-full bg-muted/70"
                  >
                    {chip.count > 0 && (
                      <span
                        data-grow
                        className={`block min-h-[2px] w-full rounded-full ${
                          chip.isToday ? "bg-primary" : "bg-chart-accent"
                        }`}
                        style={{ height: `${barHeight}%` }}
                      />
                    )}
                  </span>
                  <span
                    aria-hidden="true"
                    className={
                      chip.isToday
                        ? "text-[9px] font-semibold text-primary"
                        : "text-[9px] text-muted-foreground"
                    }
                  >
                    {chip.isToday ? "Heute" : chip.label.slice(0, 2)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {!loaded && <LoadPlace count={2}>Lade Aufgaben…</LoadPlace>}

      {loaded && tasks.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          Noch keine Aufgabe. Trage unten etwas ein, das du erledigen willst — abhaken inklusive.
        </p>
      )}

      {loaded && tasks.length > 0 && open === 0 && (
        // Alo 1.313: Ehrlicher Alles-erledigt-Zustand — mit echter Gesamtzahl.
        <p
          role="status"
          className="mt-3 rounded-xl border border-primary/40 bg-primary/10 p-3 text-sm font-semibold text-primary"
        >
          Alles abgehakt! Alle {tasks.length} {tasks.length === 1 ? "Aufgabe" : "Aufgaben"}{" "}
          erledigt.
        </p>
      )}

      {loaded && tasks.length > 0 && (
        <div role="group" aria-label="Aufgaben-Ansicht filtern" className="mt-3 flex gap-2">
          {TASK_FILTERS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={filter === option.id}
              aria-label={
                // Alo 1.346: Echte Anzahl im zugänglichen Namen.
                `${option.label} (${option.id === "all" ? tasks.length : option.id === "open" ? open : done} ${option.id === "done" ? "erledigte" : "Aufgaben"})`
              }
              onClick={() => setFilter(option.id)}
              className={
                filter === option.id
                  ? "inline-flex min-h-11 items-center rounded-full border border-primary bg-primary/10 px-3 text-xs font-semibold text-primary transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  : "inline-flex min-h-11 items-center rounded-full border border-border/70 px-3 text-xs text-muted-foreground transition hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              }
            >
              {/* Alo 1.295: Ehrliche Zähler je Filter — aus der echten Liste. */}
              {option.label}{" "}
              <span className="tabular-nums opacity-70">
                ({option.id === "all" ? tasks.length : option.id === "open" ? open : done})
              </span>
            </button>
          ))}
        </div>
      )}

      {loaded && tasks.length > 0 && filtered.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          {filter === "done"
            ? "Noch nichts erledigt — hake eine Aufgabe ab, wenn sie fertig ist."
            : "Alles abgehakt! Keine offenen Aufgaben."}
        </p>
      )}

      {loaded && filtered.length > 0 && (
        // Alo 1.300: Anzeige in ehrlicher Reihenfolge (offen zuerst, nach
        // Fälligkeit) — die gespeicherte Liste selbst bleibt unangetastet.
        <ul className="mt-3 flex flex-col gap-2">
          {displayTasks.map((task) => (
            <li
              key={task.id}
              className={
                task.done
                  ? "rounded-xl border border-border/50 bg-background/30 p-3"
                  : "rounded-xl border border-primary/30 bg-primary/5 p-3"
              }
            >
              <div className="flex items-center gap-3">
                <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                  <input
                    type="checkbox"
                    checked={task.done}
                    onChange={() => persist(toggleTask(tasks, task.id))}
                    aria-label={`Aufgabe "${task.title}" als ${task.done ? "offen" : "erledigt"} markieren`}
                    className="size-5 shrink-0 accent-primary"
                  />
                </label>
                {editingId === task.id ? (
                  <span className="min-w-0 flex-1">
                    <LineField
                      value={editingTitle}
                      onChange={(event) => setEditingTitle(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") saveEdit();
                        if (event.key === "Escape") cancelEdit();
                      }}
                      maxLength={80}
                      autoFocus
                      className={`${INPUT_CLASS} w-full`}
                      aria-label="Aufgabentitel bearbeiten"
                    />
                    <span className="mt-1 flex gap-2">
                      <button
                        type="button"
                        onClick={saveEdit}
                        className="inline-flex min-h-11 items-center rounded-full border border-primary/40 bg-primary/10 px-3 text-xs font-semibold text-primary transition hover:bg-primary/20 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      >
                        Speichern
                      </button>
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="inline-flex min-h-11 items-center rounded-full border border-border/70 px-3 text-xs text-muted-foreground transition hover:bg-accent hover:text-foreground active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      >
                        Abbrechen
                      </button>
                    </span>
                  </span>
                ) : (
                  <span className="min-w-0 flex-1">
                    <span
                      className={
                        task.done
                          ? "block text-sm text-muted-foreground line-through"
                          : "block text-sm font-semibold"
                      }
                    >
                      {task.title}
                    </span>
                    {task.done ? (
                      <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <CheckCircle2 aria-hidden="true" className="size-3" />
                        {/* Alo 1.342: Zentrale, getestete Uhrzeit-Formatierung aus der Lib. */}
                        {task.doneAt
                          ? `erledigt · ${formatDoneTimeLocal(task.doneAt)} Uhr`
                          : "erledigt"}
                      </span>
                    ) : task.due ? (
                      <span
                        title={
                          // Alo 1.345: Echtes Langformat (Freitag, 11.12.2026) als Tooltip.
                          task.due && task.due < today
                            ? `Überfällig seit ${formatDueLong(task.due)}`
                            : task.due
                              ? `Fällig am ${formatDueLong(task.due)}`
                              : undefined
                        }
                        className={
                          task.due < today
                            ? "mt-0.5 block text-[11px] font-semibold text-destructive"
                            : task.due === today
                              ? "mt-0.5 block text-[11px] font-semibold text-primary"
                              : "mt-0.5 block text-[11px] text-muted-foreground"
                        }
                      >
                        {/* Alo 1.322: Gemeinsames ehrliches Label aus der Lib. */}
                        {dueLabelForTask(task, today)}
                      </span>
                    ) : null}
                    {!task.done && editingId === null ? (
                      <button
                        type="button"
                        onClick={() => startEdit(task)}
                        aria-label={`Aufgabe "${task.title}" umbenennen`}
                        className="mt-0.5 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-[11px] text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      >
                        <Pencil aria-hidden="true" className="size-3" />
                        Umbenennen
                      </button>
                    ) : null}
                  </span>
                )}
                {editingId === task.id ? (
                  <button
                    type="button"
                    onClick={cancelEdit}
                    aria-label="Bearbeiten abbrechen"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border/70 text-muted-foreground transition hover:bg-accent hover:text-foreground active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <X aria-hidden="true" className="size-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => persist(removeTask(tasks, task.id))}
                    aria-label={`Aufgabe "${task.title}" entfernen`}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border/70 text-muted-foreground transition hover:bg-accent hover:text-foreground active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 rounded-xl border border-border/70 bg-background/40 p-3">
        <p className="text-xs font-semibold">Aufgabe eintragen</p>
        <label className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
          Titel
          <LineField
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
            }}
            maxLength={80}
            className={INPUT_CLASS}
            placeholder="z. B. Mathe-Hausaufgabe, Laufplan prüfen"
            aria-label="Titel der Aufgabe"
          />
        </label>
        <label className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
          Fällig am (optional)
          <input
            type="date"
            value={due}
            onChange={(event) => setDue(event.target.value)}
            className={INPUT_CLASS}
            aria-label="Fälligkeitsdatum der Aufgabe (optional)"
          />
        </label>
        {formError && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {formError}
          </p>
        )}
        <button
          type="button"
          onClick={submit}
          className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold transition hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Plus aria-hidden="true" className="size-4" />
          Eintragen
        </button>
      </div>

      <p className="mt-1 text-[11px] text-muted-foreground">
        Lokal auf diesem Gerät gespeichert — keine Cloud-Synchronisation.
      </p>
    </section>
  );
}
