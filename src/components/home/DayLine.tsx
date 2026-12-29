import { useEffect, useState, type ComponentType, type CSSProperties } from "react";
import {
  CalendarDays,
  Dumbbell,
  GraduationCap,
  Hourglass,
  ListTodo,
  Plus,
  Sofa,
} from "lucide-react";
import { ALO_CALENDAR_CHANGED, calendarDate, readCalendar } from "@/lib/alo-calendar";
import { ALO_LISTS_EVENT, readAloList } from "@/lib/alo-lists";
import { ALO_EVENT, ALO_REMOTE_EVENT, listAlo } from "@/lib/alo-store";
import { taskDay, taskGroup } from "@/lib/alo-task-groups";
import { openAloTool } from "@/lib/alo-tools";
import { dayLine, nextUp, untilTime, type DayItem, type DayKind } from "@/lib/day-line";
import { readTimetable, timetableDayIndex, timetableEntriesForDay } from "@/lib/timetable";
import "./day-line.css";

const PICTURES: Record<DayKind, ComponentType<{ "aria-hidden": "true" }>> = {
  lesson: GraduationCap,
  appointment: CalendarDays,
  training: Dumbbell,
  free: Sofa,
  task: ListTodo,
  countdown: Hourglass,
};
/** More than this belongs into the calendar, not on the first page. */
const SHOWN = 6;

const clockOf = (date: Date) =>
  `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

/** What can be read is shown; `gap` says that a part of the day is missing. */
function readDay(userId: string, now: Date): { items: DayItem[]; gap: boolean } {
  const today = calendarDate(now);
  let gap = false;
  const part = <T,>(read: () => T[]): T[] => {
    try {
      return read();
    } catch {
      gap = true;
      return [];
    }
  };
  const items = dayLine(
    {
      lessons: part(() =>
        timetableEntriesForDay(readTimetable(window.localStorage, userId), timetableDayIndex(now)),
      ),
      appointments: part(() => readCalendar(userId).filter((one) => one.date === today)),
      countdowns: part(() => readAloList("countdown", userId).filter((one) => one.date === today)),
      tasks: part(() =>
        listAlo("task", userId)
          .filter((row) => taskGroup(row.body, today) === "today")
          .map(({ id, body }) => {
            const day = taskDay(body)!;
            const exact = String(body.due).length > 10 && day === today;
            return {
              id,
              title: String(body.title || "Ohne Titel"),
              late: day < today,
              time: exact ? clockOf(new Date(String(body.due))) : undefined,
            };
          }),
      ),
    },
    clockOf(now),
  );
  return { items, gap };
}

/** Today from morning to evening, with a mark for now. Every row opens the place it comes from. */
export function DayLine({ userId }: { userId: string }) {
  const [now, setNow] = useState(() => new Date());
  const [day, setDay] = useState<ReturnType<typeof readDay> | null>(null);
  const [showOver, setShowOver] = useState(false);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      const moment = new Date();
      setNow(moment);
      setDay(readDay(userId, moment));
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    const events = [
      ALO_CALENDAR_CHANGED,
      ALO_LISTS_EVENT,
      ALO_EVENT,
      ALO_REMOTE_EVENT,
      "storage",
      "focus",
    ];
    for (const name of events) window.addEventListener(name, refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      for (const name of events) window.removeEventListener(name, refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [userId]);

  if (!day) return null;
  const openToday = () =>
    window.dispatchEvent(
      new CustomEvent("alo-open-workspace", { cancelable: true, detail: { userId, tab: "today" } }),
    );
  const openItem = ({ id, kind }: DayItem) => {
    if (kind === "countdown") openAloTool("countdown");
    else if (kind === "lesson") openAloTool("freetime");
    else if (kind === "task")
      window.dispatchEvent(
        new CustomEvent("alo-open-task", {
          cancelable: true,
          detail: { userId, id: id.slice("task-".length) },
        }),
      );
    else openToday();
  };

  const over = day.items.filter((one) => one.over);
  const open = day.items.filter((one) => !one.over);
  const rows = [...(showOver ? over : []), ...open.slice(0, SHOWN)];
  const next = nextUp(day.items);
  const running = day.items.some((one) => one.now);
  const clock = clockOf(now);

  return (
    <section className="day-line" aria-labelledby="day-line-title">
      <header>
        <h3 id="day-line-title">Heute</h3>
        {next && !running && <p>Weiter {untilTime(next.time!, clock)}</p>}
        <button type="button" aria-label="Termin eintragen" onClick={openToday}>
          <Plus aria-hidden="true" />
        </button>
      </header>
      {over.length > 0 && (
        <button
          type="button"
          className="day-line-more"
          aria-expanded={showOver}
          onClick={() => setShowOver(!showOver)}
        >
          {showOver ? "Vorbei ausblenden" : `${over.length} schon vorbei`}
        </button>
      )}
      {rows.length > 0 && (
        <ol>
          {rows.map((one, index) => {
            const Picture = PICTURES[one.kind];
            return (
              <li
                key={one.id}
                data-kind={one.kind}
                data-over={one.over || undefined}
                data-now={one.now || undefined}
                style={{ "--turn": index } as CSSProperties}
              >
                <button type="button" onClick={() => openItem(one)}>
                  <time>{one.time ?? "Heute"}</time>
                  <i aria-hidden="true">
                    <Picture aria-hidden="true" />
                  </i>
                  <span>
                    <strong>{one.title}</strong>
                    {(one.now || one.note || one.end) && (
                      <small>
                        {[one.now ? "Jetzt" : "", one.end ? `bis ${one.end}` : "", one.note ?? ""]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {open.length > SHOWN && (
        <button type="button" className="day-line-more" onClick={openToday}>
          {open.length - SHOWN} weitere ansehen
        </button>
      )}
      {!open.length && !day.gap && (
        <p className="day-line-empty">
          {over.length ? "Für heute ist alles geschafft." : "Heute steht nichts an."}
        </p>
      )}
      {day.gap && <p role="alert">Ein Teil des Tages ist gerade nicht lesbar.</p>}
    </section>
  );
}
