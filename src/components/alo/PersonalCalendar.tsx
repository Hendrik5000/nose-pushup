import { useEffect, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner, type AloRecord } from "@/lib/alo-store";
import {
  ALO_CALENDAR_CHANGED,
  calendarWeekSummary,
  type CalendarCategory,
  calendarDate,
  calendarKey,
  deleteCalendarEntry,
  readCalendar,
  saveCalendarEntry,
  type CalendarEntry,
} from "@/lib/alo-calendar";

export function PersonalCalendar({ userId, tasks }: { userId: string; tasks: AloRecord[] }) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (getAloOwner() !== userId) return null;
  return <AccountCalendar key={userId + ":" + epoch} userId={userId} tasks={tasks} />;
}
function AccountCalendar({ userId, tasks }: { userId: string; tasks: AloRecord[] }) {
  const [epoch] = useState(getAloOwnerEpoch);
  const [date, setDate] = useState(calendarDate);
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("09:00");
  const [category, setCategory] = useState<CalendarCategory>("appointment");
  const categoryLabels: Record<CalendarCategory, string> = {
    appointment: "Termin",
    training: "Training",
    "free-time": "Freizeit",
    task: "Aufgabenzeit",
  };
  const [editing, setEditing] = useState<string | undefined>();
  const [deleting, setDeleting] = useState<string | null>(null);
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("");
  const current = () => getAloOwner() === userId && getAloOwnerEpoch() === epoch;
  useEffect(() => {
    const refresh = () => {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
      try {
        setEntries(readCalendar(userId, epoch));
        setReady(true);
      } catch {
        setEntries([]);
        setReady(false);
        setStatus("Kalender konnte nicht geladen werden.");
      }
    };
    const storage = (e: StorageEvent) => {
      if (e.key === calendarKey(userId) || e.key === null) refresh();
    };
    refresh();
    window.addEventListener(ALO_CALENDAR_CHANGED, refresh);
    window.addEventListener("storage", storage);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(ALO_CALENDAR_CHANGED, refresh);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", refresh);
    };
  }, [userId, epoch]);
  if (!current()) return null;
  const dayEntries = entries.filter((entry) => entry.date === date);
  const week = calendarWeekSummary(date, entries, tasks);
  const dayTasks = tasks.filter(
    (row) => row.kind === "task" && !row.deleted && !row.body.done && row.body.due === date,
  );
  return (
    <section className="alo-card min-w-0 space-y-3" aria-label="Persönlicher Kalender">
      <div>
        <h3 className="font-semibold">Persönlicher Kalender</h3>
        <p className="text-xs text-muted-foreground">
          Termine und fällige Aufgaben · Termine bleiben auf diesem Gerät.
        </p>
      </div>
      <label className="block text-xs font-medium">
        Tag
        <input
          type="date"
          className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setEditing(undefined);
            setDeleting(null);
            setTitle("");
            setCategory("appointment");
            setStatus("");
          }}
        />
      </label>
      {!ready ? (
        <p className="text-sm text-muted-foreground">Kalender momentan nicht verfügbar.</p>
      ) : (
        <>
          <details className="border-b border-border pb-2">
            <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
              Wochenplanung
            </summary>
            <p className="text-xs text-muted-foreground">
              Geplante Einträge und echte fällige Aufgaben. Nicht eingetragene Zeiten gelten nicht
              automatisch als frei.
            </p>
            <ul className="mt-2 divide-y divide-border">
              {week.map((day) => (
                <li key={day.date}>
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left"
                    aria-pressed={day.date === date}
                    onClick={() => {
                      setDate(day.date);
                      setEditing(undefined);
                      setDeleting(null);
                      setTitle("");
                      setCategory("appointment");
                      setStatus("");
                    }}
                  >
                    <span className="shrink-0 text-sm font-medium">
                      {new Date(day.date + "T12:00:00").toLocaleDateString("de-DE", {
                        weekday: "short",
                        day: "numeric",
                        month: "numeric",
                      })}
                    </span>
                    <span className="text-right text-xs text-muted-foreground">
                      {day.appointments} Termine · {day.training} Training · {day.freeTime} Freizeit
                      · {day.plannedTasks} Aufgabenzeit · {day.dueTasks} fällig
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
          {dayEntries.length === 0 && dayTasks.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Keine Termine oder fälligen Aufgaben an diesem Tag.
            </p>
          )}
          <ul className="divide-y divide-border">
            {dayEntries.map((entry) => (
              <li className="py-2" key={entry.id}>
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 break-words text-sm">
                    <strong>{entry.time}</strong> · {entry.title}
                    <span className="block text-xs text-muted-foreground">
                      {categoryLabels[entry.category ?? "appointment"]}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="min-h-11 shrink-0 px-2 text-xs"
                    onClick={() => {
                      setEditing(entry.id);
                      setTitle(entry.title);
                      setTime(entry.time);
                      setCategory(entry.category ?? "appointment");
                      setDeleting(null);
                    }}
                  >
                    Bearbeiten
                  </button>
                </div>
                {deleting === entry.id ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="min-h-11 text-xs text-destructive"
                      onClick={() => {
                        try {
                          deleteCalendarEntry(userId, epoch, entry.id);
                          setDeleting(null);
                          if (editing === entry.id) {
                            setEditing(undefined);
                            setTitle("");
                          }
                          setStatus("Termin entfernt.");
                        } catch {
                          setStatus("Termin konnte nicht entfernt werden.");
                        }
                      }}
                    >
                      Entfernen bestätigen
                    </button>
                    <button
                      type="button"
                      className="min-h-11 text-xs"
                      onClick={() => setDeleting(null)}
                    >
                      Abbrechen
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="min-h-11 text-xs text-muted-foreground"
                    onClick={() => setDeleting(entry.id)}
                  >
                    Entfernen
                  </button>
                )}
              </li>
            ))}
            {dayTasks.map((task) => (
              <li className="py-3 text-sm break-words" key={task.id}>
                Aufgabe · {String(task.body.title ?? "Ohne Titel")}
              </li>
            ))}
          </ul>
          <form
            className="space-y-2 border-t border-border pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                saveCalendarEntry(userId, epoch, { title, date, time, category }, editing);
                setTitle("");
                setEditing(undefined);
                setCategory("appointment");
                setStatus("Termin gespeichert.");
              } catch (error) {
                setStatus(error instanceof Error ? error.message : "Nicht gespeichert.");
              }
            }}
          >
            <p className="text-sm font-medium">{editing ? "Termin bearbeiten" : "Neuer Termin"}</p>
            <p className="text-xs text-muted-foreground">
              In Mira: „Termin: Titel JJJJ-MM-TT HH:MM“, „Tagesplan“, „Morgenbericht“ oder
              „Abendbericht“.
            </p>
            <label className="block text-xs">
              Titel
              <input
                required
                maxLength={100}
                className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="block text-xs">
              Art
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CalendarCategory)}
                className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
              >
                {Object.entries(categoryLabels).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs">
              Uhrzeit
              <input
                required
                type="time"
                className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                className="min-h-11 rounded-xl bg-primary px-4 text-sm text-primary-foreground"
              >
                Speichern
              </button>
              {editing && (
                <button
                  type="button"
                  className="min-h-11 text-sm"
                  onClick={() => {
                    setEditing(undefined);
                    setTitle("");
                  }}
                >
                  Abbrechen
                </button>
              )}
            </div>
          </form>
        </>
      )}
      {status && (
        <p role="status" className="text-xs text-muted-foreground">
          {status}
        </p>
      )}
    </section>
  );
}
