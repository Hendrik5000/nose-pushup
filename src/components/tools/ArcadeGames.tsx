import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
} from "react";
import {
  chance,
  logicRows,
  memoryPoints,
  oddPoints,
  quizOf,
  reactPoints,
  sumOf,
  sumPoints,
  timingPoints,
  type ArcadeGameId,
  type Question,
} from "@/lib/arcade";
import { feedbackLose, feedbackPick, feedbackSuccess, feedbackTap } from "@/lib/feedback";

type GameProps = { seed: string; done: (score: number) => void };

/** Three times: wait for the light, then tap. Too early counts as slow. */
function React3({ seed, done }: GameProps) {
  const waits = useMemo(() => {
    const next = chance(`react ${seed}`);
    return [0, 1, 2].map(() => 1200 + next() * 2600);
  }, [seed]);
  const [times, setTimes] = useState<number[]>([]);
  const [state, setState] = useState<"wait" | "go" | "shown">("wait");
  const lit = useRef(0);
  const round = times.length - (state === "shown" ? 1 : 0);
  useEffect(() => {
    if (state !== "wait" || round > 2) return;
    const id = window.setTimeout(() => {
      lit.current = performance.now();
      setState("go");
    }, waits[round]);
    return () => window.clearTimeout(id);
  }, [state, round, waits]);
  const tap = () => {
    if (state === "shown") {
      if (times.length === 3) done(reactPoints(times));
      else setState("wait");
      return;
    }
    const time = state === "go" ? Math.round(performance.now() - lit.current) : 999;
    if (time < 999) feedbackPick();
    else feedbackLose();
    setTimes([...times, time]);
    setState("shown");
  };
  const last = times.at(-1);
  return (
    <button
      type="button"
      className="arcade-pad"
      data-state={state}
      data-alo-still=""
      onPointerDown={(event) => {
        event.preventDefault();
        tap();
      }}
      onKeyDown={(event) => {
        if (event.repeat || (event.key !== " " && event.key !== "Enter")) return;
        event.preventDefault();
        tap();
      }}
    >
      <strong aria-live="assertive">
        {state === "wait"
          ? "Warte …"
          : state === "go"
            ? "Jetzt!"
            : last === 999
              ? "Zu früh"
              : `${last} ms`}
      </strong>
      <span>
        {state === "shown"
          ? times.length === 3
            ? "Tippe für dein Ergebnis"
            : "Tippe für die nächste Runde"
          : `Runde ${round + 1} von 3`}
      </span>
    </button>
  );
}

/** A pointer swings; the closer to the middle it is stopped, the better. */
function Timing({ seed, done }: GameProps) {
  const speeds = useMemo(() => {
    const next = chance(`timing ${seed}`);
    return [0, 1, 2].map((round) => 1500 - round * 260 - next() * 250);
  }, [seed]);
  const [stops, setStops] = useState<number[]>([]);
  const [held, setHeld] = useState(false);
  const pointer = useRef<HTMLElement>(null);
  const at = useRef(0);
  const round = stops.length - (held ? 1 : 0);
  useEffect(() => {
    if (held || round > 2) return;
    const start = performance.now();
    let frame = 0;
    const move = (now: number) => {
      const way = ((now - start) / speeds[round]) % 2;
      at.current = way > 1 ? 2 - way : way;
      if (pointer.current) pointer.current.style.insetInlineStart = `${at.current * 100}%`;
      frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [held, round, speeds]);
  const off = stops.at(-1) ?? 1;
  return (
    <>
      <div className="arcade-track" aria-hidden="true">
        <i ref={pointer} />
      </div>
      <p className="arcade-say" role="status">
        {held
          ? off < 0.06
            ? "Volltreffer!"
            : off < 0.25
              ? "Knapp daneben"
              : "Ein gutes Stück daneben"
          : `Runde ${round + 1} von 3`}
      </p>
      <button
        type="button"
        className="tool-main"
        onClick={() => {
          if (held) {
            if (stops.length === 3) done(timingPoints(stops));
            else setHeld(false);
            return;
          }
          const missed = Math.abs(at.current - 0.5) * 2;
          if (missed < 0.06) feedbackSuccess();
          else feedbackPick();
          setStops([...stops, missed]);
          setHeld(true);
        }}
      >
        {held ? (stops.length === 3 ? "Ergebnis zeigen" : "Weiter") : "Stopp"}
      </button>
    </>
  );
}

const PAD_NAMES = ["Oben links", "Oben rechts", "Unten links", "Unten rechts"];
function Memory({ seed, done }: GameProps) {
  const row = useMemo(() => {
    const next = chance(`memory ${seed}`);
    return Array.from({ length: 10 }, () => Math.floor(next() * 4));
  }, [seed]);
  const [length, setLength] = useState(3);
  const [shown, setShown] = useState(0);
  const [typed, setTyped] = useState(0);
  const [lit, setLit] = useState(false);
  const showing = shown < length;
  useEffect(() => {
    if (!showing) return;
    const on = window.setTimeout(() => setLit(true), 260);
    const off = window.setTimeout(() => {
      setLit(false);
      setShown(shown + 1);
    }, 720);
    return () => {
      window.clearTimeout(on);
      window.clearTimeout(off);
    };
  }, [showing, shown, length]);
  return (
    <>
      <p className="arcade-say" role="status">
        {showing ? `Schau zu: ${length} Lichter` : `Jetzt du: ${typed} von ${length}`}
      </p>
      <div className="arcade-pads" data-alo-still="">
        {PAD_NAMES.map((name, pad) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            disabled={showing}
            data-lit={(showing && lit && row[shown] === pad) || undefined}
            style={{ "--pad": pad * 90 } as CSSProperties}
            onClick={() => {
              if (row[typed] !== pad) {
                feedbackLose();
                done(memoryPoints(length === 3 ? 0 : length - 1));
              } else if (typed + 1 < length) {
                feedbackTap();
                setTyped(typed + 1);
              } else if (length === row.length) done(memoryPoints(length));
              else {
                feedbackSuccess();
                setTyped(0);
                setShown(0);
                setLength(length + 1);
              }
            }}
          />
        ))}
      </div>
      {showing && lit && <span className="sr-only">{PAD_NAMES[row[shown]]}</span>}
    </>
  );
}

const ROUND_SECONDS = 30;
/** Seconds that are left, from the clock, so a paused tab gains nothing. */
function useSecondsLeft(end: () => void): number {
  const [left, setLeft] = useState(ROUND_SECONDS);
  const ending = useRef(end);
  useEffect(() => {
    ending.current = end;
  });
  useEffect(() => {
    const until = Date.now() + ROUND_SECONDS * 1000;
    const id = window.setInterval(() => {
      const now = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(now);
      if (now > 0) return;
      window.clearInterval(id);
      ending.current();
    }, 200);
    return () => window.clearInterval(id);
  }, []);
  return left;
}
function Clock({ left, found }: { left: number; found: string }) {
  return (
    <p className="arcade-clock">
      <strong>{found}</strong>
      <span>noch {left} s</span>
      <i style={{ "--left": left / ROUND_SECONDS } as CSSProperties} aria-hidden="true" />
    </p>
  );
}

function Sums({ seed, done }: GameProps) {
  const next = useMemo(() => chance(`sums ${seed}`), [seed]);
  const [right, setRight] = useState(0);
  const [task, setTask] = useState(() => sumOf(chance(`sums start ${seed}`), 0));
  const [typed, setTyped] = useState("");
  const left = useSecondsLeft(() => done(sumPoints(right)));
  return (
    <>
      <Clock left={left} found={`${right} richtig`} />
      <label className="arcade-sum">
        <span>{task.text} =</span>
        <input
          autoFocus
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={typed}
          onChange={(event) => {
            const value = event.target.value.replace(/\D/g, "");
            setTyped(value);
            if (Number(value) !== task.result || !value) return;
            feedbackTap();
            setRight(right + 1);
            setTask(sumOf(next, right + 1));
            setTyped("");
          }}
        />
      </label>
      <button
        type="button"
        onClick={() => {
          setTask(sumOf(next, right));
          setTyped("");
        }}
      >
        Andere Aufgabe
      </button>
    </>
  );
}

function Odd({ seed, done }: GameProps) {
  const next = useMemo(() => chance(`odd ${seed}`), [seed]);
  const make = (found: number) => {
    const wide = Math.min(6, 2 + Math.floor(found / 3));
    return {
      wide,
      odd: Math.floor(next() * wide * wide),
      turn: Math.floor(next() * 360),
      off: Math.max(0.05, 0.2 - found * 0.009),
    };
  };
  const [found, setFound] = useState(0);
  const [board, setBoard] = useState(() => make(0));
  const left = useSecondsLeft(() => done(oddPoints(found)));
  return (
    <>
      <Clock left={left} found={`${found} gefunden`} />
      <div
        className="arcade-odd"
        data-alo-still=""
        style={{ "--wide": board.wide, "--tone": board.turn, "--off": board.off } as CSSProperties}
      >
        {Array.from({ length: board.wide ** 2 }, (_, index) => (
          <button
            key={index}
            type="button"
            aria-label={`Feld ${index + 1}`}
            data-odd={index === board.odd || undefined}
            onClick={() => {
              if (index !== board.odd) return feedbackLose();
              feedbackTap();
              setFound(found + 1);
              setBoard(make(found + 1));
            }}
          />
        ))}
      </div>
    </>
  );
}

/** Five questions, 20 points each. The right answer is shown before the next one. */
function Questions({ questions, done }: { questions: Question[]; done: (score: number) => void }) {
  const [turn, setTurn] = useState(0);
  const [right, setRight] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const question = questions[turn];
  const last = turn === questions.length - 1;
  return (
    <>
      <p className="arcade-say">
        Frage {turn + 1} von {questions.length}
      </p>
      <h3 className="arcade-question">{question.text}</h3>
      <div className="arcade-answers">
        {question.answers.map((answer, index) => (
          <button
            key={answer}
            type="button"
            disabled={picked !== null}
            data-right={(picked !== null && index === question.right) || undefined}
            data-wrong={(picked === index && index !== question.right) || undefined}
            onClick={() => {
              setPicked(index);
              if (index === question.right) {
                feedbackSuccess();
                setRight(right + 1);
              } else feedbackLose();
            }}
          >
            {answer}
          </button>
        ))}
      </div>
      {picked !== null && (
        <>
          <p role="status">
            {picked === question.right
              ? "Richtig!"
              : `Richtig wäre: ${question.answers[question.right]}`}
          </p>
          <button
            type="button"
            className="tool-main"
            onClick={() => {
              if (last) return done((right * 100) / questions.length);
              setPicked(null);
              setTurn(turn + 1);
            }}
          >
            {last ? "Ergebnis zeigen" : "Weiter"}
          </button>
        </>
      )}
    </>
  );
}
function Quiz({ seed, done }: GameProps) {
  const questions = useMemo(() => quizOf(seed), [seed]);
  return <Questions questions={questions} done={done} />;
}
function Logic({ seed, done }: GameProps) {
  const questions = useMemo(() => logicRows(seed), [seed]);
  return <Questions questions={questions} done={done} />;
}

export const GAME_PARTS: Record<ArcadeGameId, ComponentType<GameProps>> = {
  react: React3,
  timing: Timing,
  memory: Memory,
  sums: Sums,
  logic: Logic,
  odd: Odd,
  quiz: Quiz,
};
