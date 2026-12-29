import {
  ALO_CALENDAR_CHANGED,
  calendarKey,
  upcomingCalendarEntries,
  readCalendar,
  type CalendarEntry,
} from "@/lib/alo-calendar";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarDays, ListTodo, Target } from "lucide-react";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { readTimetable, timetableStorageKey, type TimetableEntry } from "@/lib/timetable";
import { useHomeDayData } from "@/hooks/useHomeDayData";
import { remainingTodayAppointments, todayTrainingGoal } from "@/lib/alo-today-overview";

type Props = {
  userId: string;
  now: number;
  openTasks: number;
  dueTasks: number;
  onTasks: () => void;
  onNavigate: () => void;
};

export function TodayOverviewCard(props: Props) {
  return <AccountTodayOverview key={props.userId + ":" + getAloOwnerEpoch()} {...props} />;
}
function AccountTodayOverview({ userId, now, openTasks, dueTasks, onTasks, onNavigate }: Props) {
  const [appointments, setAppointments] = useState<CalendarEntry[] | null>([]);
  const [epoch] = useState(getAloOwnerEpoch);
  const [schedule, setSchedule] = useState<{
    state: "loading" | "ready" | "error";
    entries: TimetableEntry[];
  }>({ state: "loading", entries: [] });
  const day = useHomeDayData(userId);
  useEffect(() => {
    const key = timetableStorageKey(userId);
    const refresh = () => {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
      try {
        setAppointments(readCalendar(userId, epoch));
      } catch {
        setAppointments(null);
      }
      try {
        setSchedule({ state: "ready", entries: readTimetable(window.localStorage, userId) });
      } catch {
        setSchedule({ state: "error", entries: [] });
      }
    };
    refresh();
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === calendarKey(userId) || event.key === null) refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(ALO_CALENDAR_CHANGED, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(ALO_CALENDAR_CHANGED, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [userId, epoch]);
  if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return null;
  const next = [
    ...remainingTodayAppointments(schedule.entries, new Date(now)),
    ...upcomingCalendarEntries(appointments ?? [], new Date(now)).map((e) => ({
      id: "calendar-" + e.id,
      start: e.time,
      end: "",
      title: e.title,
    })),
  ].sort((a, b) => a.start.localeCompare(b.start));
  const goal = todayTrainingGoal(day.dailyReps, day.dailyGoal);
  return (
    <section className="alo-card min-w-0 space-y-3" aria-labelledby="alo-today-overview-heading">
      <h3 id="alo-today-overview-heading" className="font-semibold">
        Heute auf einen Blick
      </h3>
      <div className="space-y-2">
        <div className="flex items-start gap-3">
          <CalendarDays aria-hidden="true" size={18} className="mt-1 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Kalender und Stundenplan · heute</p>
            {appointments === null && <p role="status">Kalender nicht verfügbar.</p>}
            {schedule.state !== "ready" && (
              <p className="text-xs text-muted-foreground">
                {schedule.state === "loading" ? "Wird geladen …" : "Stundenplan nicht verfügbar."}
              </p>
            )}
            {next.length === 0 && schedule.state === "ready" ? (
              <p className="text-xs text-muted-foreground">
                Keine weiteren eingetragenen Termine heute.
              </p>
            ) : (
              <>
                <ul className="space-y-1 text-sm">
                  {next.slice(0, 3).map((entry) => (
                    <li key={entry.id} className="break-words">
                      {entry.start}
                      {entry.end && "–" + entry.end} · {entry.title}
                    </li>
                  ))}
                </ul>
                {next.length > 3 && (
                  <details className="text-xs text-muted-foreground">
                    <summary className="min-h-11 cursor-pointer py-3">
                      Weitere {next.length - 3} Termine
                    </summary>
                    <ul>
                      {next.slice(3).map((entry) => (
                        <li key={entry.id} className="break-words">
                          {entry.start}
                          {entry.end && "–" + entry.end} · {entry.title}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          className="flex min-h-11 w-full items-center gap-3 text-left"
          onClick={onTasks}
        >
          <ListTodo aria-hidden="true" size={18} className="shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Aufgaben im Arbeitsbereich</span>
            <span className="block text-xs text-muted-foreground">
              {openTasks} offen · {dueTasks} fällig
            </span>
          </span>
        </button>
        <Link to="/training" onClick={onNavigate} className="flex min-h-11 items-center gap-3">
          <Target aria-hidden="true" size={18} className="shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Trainingsziel heute</span>
            <span className="block text-xs text-muted-foreground">
              {goal
                ? `${goal.reps} / ${goal.goal} Liegestütze · ${goal.percent} %`
                : !day.ready
                  ? "Trainingsdaten noch nicht verfügbar."
                  : "Kein auswertbares Tagesziel geladen."}
            </span>
          </span>
        </Link>
      </div>
    </section>
  );
}
