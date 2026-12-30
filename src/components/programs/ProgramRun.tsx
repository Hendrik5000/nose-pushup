import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Ellipsis, Leaf, Play, SkipForward, Timer, Trophy, X } from "lucide-react";
import { ContentActions } from "@/components/alo/ContentActions";
import { ExerciseFigure, hasFigure } from "@/components/training/ExerciseFigure";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { feedbackRep } from "@/lib/feedback";
import { recallPage, rememberPage } from "@/lib/page-memory";
import {
  dayFocus,
  dayPlan,
  isRestDay,
  programText,
  secondsLeft,
  setSize,
  type Program,
  type ProgramDay,
} from "@/lib/programs";
import "./programs.css";

/** The figure of a day, or a leaf for a day without an exercise. */
export function DayFigure({ day }: { day: ProgramDay | undefined }) {
  const id = day?.exercise_id;
  return id && hasFigure(id) ? <ExerciseFigure id={id} /> : <Leaf aria-hidden="true" />;
}

/** A break that ends when it should, even if the page slept in the meantime. */
function useRest() {
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!rest) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (time < rest.until) return;
      setRest(null);
      feedbackRep();
    };
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [rest]);
  return {
    left: rest ? secondsLeft(rest.until, now) : null,
    total: rest?.total ?? 0,
    start: (total: number) => {
      const time = Date.now();
      setNow(time);
      setRest({ until: time + total * 1000, total });
    },
    stop: () => setRest(null),
  };
}

function TodaySets({ day, slot }: { day: ProgramDay; slot: string }) {
  const [done, setDone] = useState(() => {
    const last = recallPage<{ day: string; done: number }>(slot);
    return last?.day === day.id ? last.done : 0;
  });
  const rest = useRest();
  const { value, unit } = setSize(day);

  const tick = (set: number) => {
    // The last ticked set can be taken back; any other tap means "up to here".
    const next = set === done ? set - 1 : set;
    setDone(next);
    rememberPage(slot, { day: day.id, done: next });
    if (next > done && next < day.sets && day.rest_s > 0) rest.start(day.rest_s);
    else rest.stop();
  };

  return (
    <div className="program-sets">
      <div role="group" aria-label="Sätze abhaken">
        {Array.from({ length: day.sets }, (_, index) => index + 1).map((set) => (
          <button
            key={set}
            type="button"
            aria-pressed={set <= done}
            aria-label={`Satz ${set} von ${day.sets}, ${value} ${unit}`}
            data-next={set === done + 1 || undefined}
            onClick={() => tick(set)}
          >
            {set <= done ? <Check aria-hidden="true" /> : value}
          </button>
        ))}
      </div>
      {day.rest_s > 0 && (
        <button
          type="button"
          className="program-rest"
          data-running={rest.left !== null || undefined}
          onClick={() => (rest.left === null ? rest.start(day.rest_s) : rest.stop())}
        >
          {rest.left !== null && (
            <i
              aria-hidden="true"
              style={{ inlineSize: `${(100 * rest.left) / Math.max(1, rest.total)}%` }}
            />
          )}
          <Timer aria-hidden="true" />
          {rest.left === null ? (
            <span>Pause · {day.rest_s}&nbsp;s</span>
          ) : (
            <>
              <span>Noch {rest.left}&nbsp;s</span>
              <X aria-label="Pause beenden" />
            </>
          )}
        </button>
      )}
      <p className="sr-only" role="status">
        {rest.left !== null ? "Pause läuft" : done === day.sets ? "Alle Sätze geschafft" : ""}
      </p>
    </div>
  );
}

export function ProgramRun({
  userId,
  program,
  days,
  current,
  doneDays,
  busy,
  problem,
  certificate,
  onDone,
  onSkip,
  onQuit,
}: {
  userId: string;
  program: Program;
  days: ProgramDay[];
  current: number;
  doneDays: number[];
  busy: boolean;
  problem: ReactNode;
  certificate: ReactNode;
  onDone: (reps: number) => void;
  onSkip: () => void;
  onQuit: () => void;
}) {
  const today = days.find((day) => day.day_index === current);
  const [shownId, setShownId] = useState<string | null>(null);
  const shown = days.find((day) => day.id === shownId);
  const ticked = !!today && doneDays.includes(today.day_index);
  const complete = days.length > 0 && doneDays.length >= days.length;
  const path = useRef<HTMLOListElement>(null);

  // A long plan opens where it stands. Only the row itself moves, never the page.
  useEffect(() => {
    const row = path.current;
    const here = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && here) row.scrollLeft = here.offsetLeft - row.clientWidth / 2 + here.offsetWidth / 2;
  }, [current]);

  return (
    <section className="program-run" aria-label={`${program.title}, läuft gerade`}>
      <header>
        <div>
          <p>Läuft gerade</p>
          <h2>{program.title}</h2>
        </div>
        <ContentActions
          userId={userId}
          title={program.title}
          text={programText(program, days)}
          source="Training"
          triggerLabel="Programm speichern oder teilen"
          iconOnly
        />
        <DropdownMenu>
          <DropdownMenuTrigger aria-label="Mehr zum Programm" className="program-more">
            <Ellipsis aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {today && (
              <DropdownMenuItem disabled={busy} onSelect={onSkip}>
                <SkipForward aria-hidden="true" /> Tag überspringen
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              disabled={busy}
              onSelect={onQuit}
              className="text-[color:var(--danger-text)]"
            >
              <X aria-hidden="true" /> Programm beenden
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {today && !complete ? (
        <div className="program-today" data-figure-card>
          <div>
            <div className="program-stage">
              <DayFigure day={today} />
            </div>
            <div className="program-plan">
              <p>
                Tag {today.day_index} · {dayFocus(today)}
              </p>
              <strong>{dayPlan(today)}</strong>
              {today.note && <p>{today.note}</p>}
            </div>
          </div>
          {!isRestDay(today) && (
            <TodaySets key={today.id} day={today} slot={`program-sets:${userId}`} />
          )}
          <div className="program-actions">
            {today.exercise_id && (
              <Link
                to="/workout/$exerciseId"
                params={{ exerciseId: today.exercise_id }}
                data-primary
              >
                <Play aria-hidden="true" /> Session starten
              </Link>
            )}
            <button
              type="button"
              data-primary={!today.exercise_id || undefined}
              onClick={() => onDone(today.sets * today.reps)}
              disabled={busy}
            >
              <Check aria-hidden="true" />
              {/* Ticked, but the plan did not move on: the connection broke in between. */}
              {ticked ? "Nächster Tag" : today.exercise_id ? "Tag erledigt" : "Ruhetag abhaken"}
            </button>
          </div>
          {problem}
        </div>
      ) : (
        <div className="program-finished">
          <Trophy aria-hidden="true" />
          <strong>Programm abgeschlossen!</strong>
          {certificate}
          {today && (
            <button type="button" disabled={busy} onClick={() => onDone(0)}>
              Neues Programm wählen
            </button>
          )}
          {problem}
        </div>
      )}

      <div className="program-path">
        <h3>
          Dein Weg{" "}
          <small>
            {doneDays.length} von {days.length} Tagen erledigt
          </small>
        </h3>
        <ol ref={path}>
          {days.map((day) => {
            const done = doneDays.includes(day.day_index);
            return (
              <li key={day.id} data-done={done || undefined}>
                <button
                  type="button"
                  data-fit-day=""
                  aria-current={day.day_index === current ? "date" : undefined}
                  aria-label={`Tag ${day.day_index}, ${dayFocus(day)}${done ? ", erledigt" : ""}`}
                  aria-pressed={shownId === day.id}
                  onClick={() => setShownId(shownId === day.id ? null : day.id)}
                >
                  {done ? (
                    <Check aria-hidden="true" />
                  ) : isRestDay(day) ? (
                    <Leaf aria-hidden="true" />
                  ) : (
                    day.day_index
                  )}
                </button>
              </li>
            );
          })}
        </ol>
        {shown && (
          <div className="program-shown" role="status">
            <strong>
              Tag {shown.day_index} · {dayFocus(shown)}
            </strong>
            <span>
              {dayPlan(shown)}
              {shown.rest_s > 0 && ` · ${shown.rest_s}\u00a0s Pause`}
            </span>
            {shown.note && <p>{shown.note}</p>}
          </div>
        )}
      </div>
    </section>
  );
}
