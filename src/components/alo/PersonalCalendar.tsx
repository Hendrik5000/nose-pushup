import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { ChevronLeft, ChevronRight, GripVertical, Plus, Trash2 } from "lucide-react";
import { LineField } from "@/components/alo/AloLineField";
import {
  ALO_CALENDAR_CHANGED,
  calendarDate,
  calendarKey,
  calendarWeekDates,
  deleteCalendarEntry,
  readCalendar,
  saveCalendarEntry,
  type CalendarCategory,
  type CalendarEntry,
} from "@/lib/alo-calendar";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner, type AloRecord } from "@/lib/alo-store";
import { taskDay } from "@/lib/alo-task-groups";
import {
  minutesOf,
  monthDates,
  placeInDay,
  shiftDate,
  snapMinutes,
  timeOf,
  type CalendarView,
} from "@/lib/calendar-view";
import { feedbackPick, feedbackSuccess } from "@/lib/feedback";
import { readTimetable, timetableDayIndex, timetableEntriesForDay } from "@/lib/timetable";
import { offerUndo } from "@/lib/undo";
import "./personal-calendar.css";

const CATEGORIES: Record<CalendarCategory, string> = {
  appointment: "Termin",
  training: "Training",
  "free-time": "Freizeit",
  task: "Aufgabenzeit",
};
const VIEWS: Record<CalendarView, string> = { day: "Tag", week: "Woche", month: "Monat" };
const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const HOUR = 52;
const local = (date: string) => new Date(`${date}T12:00:00`);
const longDay = (date: string) =>
  local(date).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });

type Draft = { id?: string; title: string; date: string; time: string; category: CalendarCategory };
type Lesson = { id: string; title: string; start: string; end: string };

export function PersonalCalendar({ userId, tasks }: { userId: string; tasks: AloRecord[] }) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (getAloOwner() !== userId) return null;
  return <AccountCalendar key={userId + ":" + epoch} userId={userId} tasks={tasks} />;
}

function AccountCalendar({ userId, tasks }: { userId: string; tasks: AloRecord[] }) {
  const [epoch] = useState(getAloOwnerEpoch);
  const [today] = useState(calendarDate);
  const [date, setDate] = useState(today);
  const [view, setView] = useState<CalendarView>("week");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [entries, setEntries] = useState<CalendarEntry[] | null>(null);
  const [status, setStatus] = useState("");
  /** The day under a finger that carries an entry. */
  const [over, setOver] = useState<string | null>(null);
  useEffect(() => {
    const refresh = () => {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
      try {
        setEntries(readCalendar(userId, epoch));
      } catch {
        setEntries(null);
        setStatus("Kalender konnte nicht geladen werden.");
      }
    };
    const storage = (event: StorageEvent) => {
      if (event.key === calendarKey(userId) || event.key === null) refresh();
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
  if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return null;
  if (!entries)
    return (
      <section className="alo-calendar" aria-label="Persönlicher Kalender">
        <p role="status">{status || "Kalender wird geladen…"}</p>
      </section>
    );

  const due = tasks.filter((row) => row.kind === "task" && !row.deleted && !row.body.done);
  const dueOn = (day: string) => due.filter((row) => taskDay(row.body) === day);
  const dayEntries = entries.filter((entry) => entry.date === date);
  const choose = (next: string) => {
    setDate(next);
    setDraft(null);
    setStatus("");
  };
  const attempt = (action: () => void) => {
    try {
      action();
      setStatus("");
      return true;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Nicht gespeichert.");
      return false;
    }
  };
  const move = (entry: CalendarEntry, change: Partial<Pick<Draft, "date" | "time">>) => {
    const { id, ...before } = entry;
    const next = { ...before, ...change };
    if (next.date === entry.date && next.time === entry.time) return;
    if (!attempt(() => saveCalendarEntry(userId, epoch, next, id))) return;
    feedbackPick();
    const place =
      next.date === entry.date ? `${next.time} Uhr` : `${longDay(next.date)}, ${next.time} Uhr`;
    offerUndo(`${entry.title}: ${place}`, () => saveCalendarEntry(userId, epoch, before, id));
  };
  const remove = (entry: CalendarEntry) => {
    const { id, ...before } = entry;
    if (!attempt(() => deleteCalendarEntry(userId, epoch, id))) return;
    setDraft(null);
    offerUndo(`${entry.title} gelöscht`, () => void saveCalendarEntry(userId, epoch, before));
  };
  const days = view === "month" ? monthDates(date) : calendarWeekDates(date);
  const heading =
    view === "day"
      ? longDay(date)
      : local(date).toLocaleDateString("de-DE", { month: "long", year: "numeric" });

  return (
    <section className="alo-calendar" aria-label="Persönlicher Kalender">
      <header>
        <h3 aria-live="polite">{heading}</h3>
        <div>
          {date !== today && (
            <button type="button" onClick={() => choose(today)}>
              Heute
            </button>
          )}
          <button
            type="button"
            aria-label={`${VIEWS[view]} davor`}
            onClick={() => choose(shiftDate(date, view, -1))}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`${VIEWS[view]} danach`}
            onClick={() => choose(shiftDate(date, view, 1))}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className="alo-calendar-views" role="group" aria-label="Ansicht">
        {(Object.keys(VIEWS) as CalendarView[]).map((id) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>
            {VIEWS[id]}
          </button>
        ))}
      </div>
      {view !== "day" && (
        <div className="alo-calendar-days" data-view={view} key={days[0] + view}>
          {WEEKDAYS.map((day) => (
            <span key={day} aria-hidden="true">
              {day}
            </span>
          ))}
          {days.map((day) => {
            const own = entries.filter((entry) => entry.date === day);
            const tasksThen = dueOn(day).length;
            const count = own.length + tasksThen;
            return (
              <button
                key={day}
                type="button"
                data-date={day}
                data-over={over === day || undefined}
                data-outside={
                  (view === "month" && day.slice(0, 7) !== date.slice(0, 7)) || undefined
                }
                aria-pressed={day === date}
                aria-current={day === today ? "date" : undefined}
                aria-label={`${longDay(day)}, ${count === 0 ? "nichts geplant" : count === 1 ? "1 Eintrag" : `${count} Einträge`}`}
                onClick={() => choose(day)}
              >
                <strong>{Number(day.slice(8))}</strong>
                <span aria-hidden="true">
                  {own.slice(0, 3).map((entry) => (
                    <i key={entry.id} data-category={entry.category ?? "appointment"} />
                  ))}
                  {tasksThen > 0 && own.length < 4 && <i data-category="task" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {view === "day" ? (
        <DayPlan
          date={date}
          entries={dayEntries}
          lessons={lessonsOn(userId, date)}
          onMove={move}
          onEdit={(entry) => setDraft(draftOf(entry))}
          onAdd={(time) => setDraft({ title: "", date, time, category: "appointment" })}
        />
      ) : (
        <>
          <h4>{longDay(date)}</h4>
          {dayEntries.length > 0 && (
            <ul className="alo-calendar-list">
              {dayEntries.map((entry) => (
                <DayRow
                  key={entry.id}
                  entry={entry}
                  onOver={setOver}
                  onDrop={(day) => move(entry, { date: day })}
                  onEdit={() => setDraft(draftOf(entry))}
                />
              ))}
            </ul>
          )}
        </>
      )}
      {dueOn(date).length > 0 && (
        <ul className="alo-calendar-due" aria-label="Fällige Aufgaben">
          {dueOn(date).map((task) => (
            <li key={task.id}>{String(task.body.title ?? "Ohne Titel")}</li>
          ))}
        </ul>
      )}
      {view !== "day" && dayEntries.length === 0 && dueOn(date).length === 0 && (
        <p>An diesem Tag ist nichts geplant.</p>
      )}
      {draft ? (
        <EntryForm
          key={draft.id ?? "new"}
          first={draft}
          onCancel={() => setDraft(null)}
          onDelete={() => {
            const entry = entries.find(({ id }) => id === draft.id);
            if (entry) remove(entry);
          }}
          onSave={({ id, ...values }) => {
            if (!attempt(() => void saveCalendarEntry(userId, epoch, values, id))) return;
            feedbackSuccess();
            setDraft(null);
            setDate(values.date);
          }}
        />
      ) : (
        <button
          type="button"
          className="alo-calendar-add"
          onClick={() => setDraft({ title: "", date, time: "09:00", category: "appointment" })}
        >
          <Plus aria-hidden="true" /> Neuer Termin
        </button>
      )}
      {status && <p role="alert">{status}</p>}
    </section>
  );
}

const draftOf = (entry: CalendarEntry): Draft => ({ category: "appointment", ...entry });
function lessonsOn(userId: string, date: string): Lesson[] {
  try {
    return timetableEntriesForDay(
      readTimetable(window.localStorage, userId),
      timetableDayIndex(local(date)),
    );
  } catch {
    return [];
  }
}

/** Follows a finger or mouse from a handle. A second touch or Escape by the browser cancels. */
function useCarry(onMove: (x: number, y: number, dx: number, dy: number) => void) {
  const from = useRef<{ id: number; x: number; y: number } | null>(null);
  const [carried, setCarried] = useState<{ x: number; y: number } | null>(null);
  const stop = () => {
    from.current = null;
    setCarried(null);
  };
  const handlers = (onDrop: (dx: number, dy: number) => void, onStop?: () => void) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0 || from.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      from.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const start = from.current;
      if (!start || start.id !== event.pointerId) return;
      const x = event.clientX - start.x;
      const y = event.clientY - start.y;
      if (!carried && Math.hypot(x, y) < 6) return;
      setCarried({ x, y });
      onMove(event.clientX, event.clientY, x, y);
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const start = from.current;
      if (!start || start.id !== event.pointerId) return;
      const was = carried;
      stop();
      if (was) onDrop(event.clientX - start.x, event.clientY - start.y);
      onStop?.();
    },
    onPointerCancel: () => {
      stop();
      onStop?.();
    },
  });
  return { carried, handlers };
}

function DayRow({
  entry,
  onOver,
  onDrop,
  onEdit,
}: {
  entry: CalendarEntry;
  onOver: (day: string | null) => void;
  onDrop: (day: string) => void;
  onEdit: () => void;
}) {
  const under = useRef<string | null>(null);
  const { carried, handlers } = useCarry((x, y) => {
    const day =
      document
        .elementsFromPoint(x, y)
        .find((one) => one instanceof HTMLElement && one.dataset.date)
        ?.getAttribute("data-date") ?? null;
    if (day === under.current) return;
    under.current = day;
    onOver(day);
    if (day) feedbackPick();
  });
  return (
    <li
      data-category={entry.category ?? "appointment"}
      data-carried={!!carried || undefined}
      style={carried ? { translate: `${carried.x}px ${carried.y}px` } : undefined}
    >
      <button
        type="button"
        onClick={onEdit}
        aria-label={`${entry.title} um ${entry.time} bearbeiten`}
      >
        <time>{entry.time}</time>
        <span>
          <strong>{entry.title}</strong>
          <small>{CATEGORIES[entry.category ?? "appointment"]}</small>
        </span>
      </button>
      {/* For fingers and mice only; the form moves an entry with the keyboard. */}
      <span
        className="alo-calendar-grip"
        aria-hidden="true"
        {...handlers(
          () => {
            const day = under.current;
            if (day) onDrop(day);
          },
          () => {
            under.current = null;
            onOver(null);
          },
        )}
      >
        <GripVertical />
      </span>
    </li>
  );
}

function DayPlan({
  date,
  entries,
  lessons,
  onMove,
  onEdit,
  onAdd,
}: {
  date: string;
  entries: CalendarEntry[];
  lessons: Lesson[];
  onMove: (entry: CalendarEntry, change: { time: string }) => void;
  onEdit: (entry: CalendarEntry) => void;
  onAdd: (time: string) => void;
}) {
  const rows = placeInDay([
    ...lessons.map((lesson) => ({
      entry: null as CalendarEntry | null,
      id: lesson.id,
      title: lesson.title,
      start: minutesOf(lesson.start),
      end: minutesOf(lesson.end),
    })),
    ...entries.map((entry) => ({
      entry,
      id: entry.id,
      title: entry.title,
      start: minutesOf(entry.time),
      end: minutesOf(entry.time) + 60,
    })),
  ]);
  const first = Math.min(7, ...rows.map(({ start }) => Math.floor(start / 60)));
  const last = Math.max(22, ...rows.map(({ end }) => Math.min(24, Math.ceil(end / 60))));
  const [now] = useState(() => new Date());
  const minute = now.getHours() * 60 + now.getMinutes();
  return (
    <div
      className="alo-calendar-plan"
      style={{ "--hours": last - first, "--hour": `${HOUR}px` } as CSSProperties}
    >
      {Array.from({ length: last - first }, (_, index) => {
        const time = timeOf((first + index) * 60);
        return (
          <button
            key={time}
            type="button"
            aria-label={`Termin um ${time}`}
            onClick={() => onAdd(time)}
          >
            {time}
          </button>
        );
      })}
      <div>
        {rows.map((row) => (
          <PlanBlock
            key={row.id}
            row={row}
            first={first}
            onMove={(time) => row.entry && onMove(row.entry, { time })}
            onEdit={() => row.entry && onEdit(row.entry)}
          />
        ))}
        {date === calendarDate(now) && minute >= first * 60 && minute <= last * 60 && (
          <i style={{ insetBlockStart: ((minute - first * 60) / 60) * HOUR }} aria-hidden="true" />
        )}
      </div>
    </div>
  );
}
function PlanBlock({
  row,
  first,
  onMove,
  onEdit,
}: {
  row: {
    entry: CalendarEntry | null;
    title: string;
    start: number;
    end: number;
    lane: number;
    lanes: number;
  };
  first: number;
  onMove: (time: string) => void;
  onEdit: () => void;
}) {
  const [shift, setShift] = useState(0);
  const { carried, handlers } = useCarry((_x, _y, _dx, dy) => {
    const next = snapMinutes(row.start + (dy / HOUR) * 60) - row.start;
    if (next === shift) return;
    setShift(next);
    feedbackPick();
  });
  const start = row.start + (carried ? shift : 0);
  const style: CSSProperties = {
    insetBlockStart: ((start - first * 60) / 60) * HOUR,
    blockSize: Math.max(44, ((row.end - row.start) / 60) * HOUR - 3),
    insetInlineStart: `${(row.lane / row.lanes) * 100}%`,
    inlineSize: `calc(${100 / row.lanes}% - 4px)`,
  };
  if (!row.entry)
    return (
      <p style={style} data-lesson="">
        <strong>{row.title}</strong> <small>{timeOf(row.start)}</small>
      </p>
    );
  return (
    <div
      style={style}
      data-narrow={row.lanes > 1 || undefined}
      data-category={row.entry.category ?? "appointment"}
      data-carried={!!carried || undefined}
    >
      <button
        type="button"
        onClick={onEdit}
        aria-label={`${row.title} um ${timeOf(row.start)}`}
        aria-description="Pfeiltasten verschieben um 15 Minuten"
        onKeyDown={(event) => {
          const by = event.key === "ArrowDown" ? 15 : event.key === "ArrowUp" ? -15 : 0;
          if (!by) return;
          event.preventDefault();
          onMove(timeOf(snapMinutes(row.start + by)));
        }}
      >
        <strong>{row.title}</strong> <small>{timeOf(start)}</small>
      </button>
      <span
        className="alo-calendar-grip"
        aria-hidden="true"
        {...handlers(
          () => onMove(timeOf(snapMinutes(row.start + shift))),
          () => setShift(0),
        )}
      >
        <GripVertical />
      </span>
    </div>
  );
}

function EntryForm({
  first,
  onSave,
  onCancel,
  onDelete,
}: {
  first: Draft;
  onSave: (draft: Draft) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState(first);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus(), []);
  const change = (values: Partial<Draft>) => setDraft((before) => ({ ...before, ...values }));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave(draft);
      }}
    >
      <label data-wide="">
        {draft.id ? "Termin bearbeiten" : "Neuer Termin"}
        <LineField
          ref={field}
          required
          maxLength={100}
          value={draft.title}
          placeholder="Zahnarzt"
          onChange={(event) => change({ title: event.target.value })}
        />
      </label>
      <label>
        Tag
        <input
          required
          type="date"
          value={draft.date}
          onChange={(event) => change({ date: event.target.value })}
        />
      </label>
      <label>
        Uhrzeit
        <input
          required
          type="time"
          value={draft.time}
          onChange={(event) => change({ time: event.target.value })}
        />
      </label>
      <div data-wide="" role="group" aria-label="Art" className="alo-calendar-kinds">
        {(Object.keys(CATEGORIES) as CalendarCategory[]).map((id) => (
          <button
            key={id}
            type="button"
            data-category={id}
            aria-pressed={draft.category === id}
            onClick={() => change({ category: id })}
          >
            {CATEGORIES[id]}
          </button>
        ))}
      </div>
      <div data-wide="">
        <button type="submit">Speichern</button>
        <button type="button" onClick={onCancel}>
          Abbrechen
        </button>
        {draft.id && (
          <button type="button" aria-label="Termin löschen" onClick={onDelete}>
            <Trash2 aria-hidden="true" />
          </button>
        )}
      </div>
    </form>
  );
}
