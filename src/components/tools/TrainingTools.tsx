import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Hand, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { calendarDate } from "@/lib/alo-calendar";
import { aloAudio, playClick } from "@/lib/click-sound";
import { celebrate } from "@/lib/alo-alive";
import { feedbackSuccess, feedbackTap, isSoundEnabled } from "@/lib/feedback";
import { formatPlain } from "@/lib/format-number";
import { readLocal, writeLocal } from "@/lib/local-store";
import {
  BPM,
  clampBpm,
  loadsFor,
  oneRepMax,
  PLATES,
  platesFor,
  rampFor,
  tapBpm,
  WARMUPS,
  type WarmupId,
} from "@/lib/training-tools";
import {
  Big,
  Choice,
  NumberField,
  RemoveButton,
  shortDate,
  Trend,
  type ToolProps,
} from "./ToolKit";
import { useAloList } from "./use-alo-list";

const kg = (value: number) => `${formatPlain(value, 2)} kg`;
const LIFTS = ["Bankdrücken", "Kniebeuge", "Kreuzheben", "Schulterdrücken", "Klimmzug"];

export function MaxTool({ userId, start }: ToolProps) {
  const list = useAloList("lift", userId);
  const [exercise, setExercise] = useState(start || list.rows.at(-1)?.exercise || LIFTS[0]);
  const [weight, setWeight] = useState(60);
  const [reps, setReps] = useState(5);
  const max = oneRepMax(weight, reps)!;
  const names = [...new Set([...LIFTS, ...list.rows.map((row) => row.exercise)])];
  const rows = list.rows
    .filter((row) => row.exercise === exercise)
    .sort((a, b) => a.date.localeCompare(b.date));
  const best = Math.max(0, ...rows.map((row) => oneRepMax(row.kg, row.reps)!));
  return (
    <>
      <label className="tool-field">
        Übung
        <input
          list="tool-lifts"
          value={exercise}
          maxLength={60}
          onChange={(event) => setExercise(event.target.value)}
        />
        <datalist id="tool-lifts">
          {names.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </label>
      <div className="tool-pair">
        <NumberField
          label="Gewicht"
          unit="kg"
          value={weight}
          onChange={setWeight}
          step={2.5}
          min={1}
          max={1000}
        />
        <NumberField
          label="Wiederholungen"
          value={reps}
          onChange={(value) => setReps(Math.round(value))}
          step={1}
          min={1}
          max={12}
        />
      </div>
      <Big value={kg(Math.round(max * 2) / 2)} label="geschätztes Maximum für eine Wiederholung" />
      <ul className="tool-steps" aria-label="Gewicht für mehr Wiederholungen">
        {loadsFor(max)
          .slice(1)
          .map((load) => (
            <li key={load.reps}>
              <strong>{formatPlain(load.kg, 1)}</strong>
              <span>{load.reps} Wdh.</span>
            </li>
          ))}
      </ul>
      <button
        type="button"
        className="tool-main"
        disabled={!exercise.trim()}
        onClick={(event) => {
          const button = event.currentTarget;
          if (!list.add({ exercise: exercise.trim(), kg: weight, reps, date: calendarDate() }))
            return;
          if (best && max > best) celebrate(button);
          feedbackSuccess();
        }}
      >
        Satz merken
      </button>
      {list.error && <p role="alert">{list.error}</p>}
      <Trend
        label={exercise}
        format={(value) => kg(Math.round(value * 2) / 2)}
        points={rows.map((row) => ({ date: row.date, value: oneRepMax(row.kg, row.reps)! }))}
      />
      {rows.length > 0 && (
        <ul className="tool-rows">
          {[...rows].reverse().map((row) => (
            <li key={row.id}>
              <span>
                <strong>
                  {kg(row.kg)} × {row.reps}
                </strong>
                <small>
                  {shortDate(row.date, true)}, Maximum etwa{" "}
                  {kg(Math.round(oneRepMax(row.kg, row.reps)! * 2) / 2)}
                </small>
              </span>
              <RemoveButton
                label={`${kg(row.kg)} vom ${shortDate(row.date)}`}
                onClick={() => list.remove([row.id], "Satz")}
              />
            </li>
          ))}
        </ul>
      )}
      <p className="tool-note">
        Die Schätzung wird ab etwa zehn Wiederholungen ungenau. Teste ein echtes Maximum nur
        aufgewärmt und mit Hilfestellung.
      </p>
    </>
  );
}

const BARS = [
  ["20", "20 kg"],
  ["15", "15 kg"],
  ["10", "10 kg"],
  ["0", "Ohne Stange"],
] as const;
export function PlatesTool({ start }: ToolProps) {
  const [target, setTarget] = useState(() => {
    const value = Number(start?.replace(",", "."));
    return value >= 2.5 && value <= 1000 ? value : 60;
  });
  const [bar, setBar] = useState<(typeof BARS)[number][0]>("20");
  const [mine, setMine] = useState<number[]>(() => {
    const saved = readLocal<unknown>("plates", null);
    const known = Array.isArray(saved) ? PLATES.filter((plate) => saved.includes(plate)) : [];
    return known.length ? known : [...PLATES];
  });
  const result = platesFor(target, Number(bar), mine);
  const ramp = rampFor(target, Number(bar));
  const toggle = (plate: number) => {
    const next = mine.includes(plate) ? mine.filter((one) => one !== plate) : [...mine, plate];
    if (!next.length) return;
    setMine(next);
    writeLocal("plates", next);
  };
  return (
    <>
      <NumberField
        label="Zielgewicht"
        unit="kg"
        value={target}
        onChange={setTarget}
        step={2.5}
        min={1}
        max={1000}
      />
      <Choice label="Stange" value={bar} options={BARS} onChange={setBar} />
      {result ? (
        <>
          <div
            className="tool-bar"
            role="img"
            aria-label={
              result.side.length
                ? `Auf jede Seite: ${result.side.map((plate) => kg(plate)).join(", ")}`
                : "Keine Scheiben nötig"
            }
          >
            <i />
            {result.side.map((plate, index) => (
              <b key={index} style={{ "--plate": plate } as CSSProperties}>
                {formatPlain(plate, 2)}
              </b>
            ))}
            <i />
          </div>
          <p className="tool-line">
            {result.side.length
              ? `Auf jede Seite: ${counted(result.side)}`
              : "Die Stange allein reicht."}
            {result.rest > 0 &&
              ` Mit deinen Scheiben geht ${kg(result.total)}, es fehlen ${kg(result.rest)}.`}
          </p>
        </>
      ) : (
        <p className="tool-line">Das Ziel ist leichter als die Stange.</p>
      )}
      {ramp.length > 0 && (
        <section>
          <h3>Vorher zum Aufwärmen</h3>
          <ul className="tool-steps">
            {ramp.map((set) => (
              <li key={set.kg}>
                <strong>{formatPlain(set.kg, 1)}</strong>
                <span>{set.reps} Wdh.</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3>Deine Scheiben</h3>
        <div className="tool-choice" role="group" aria-label="Vorhandene Scheiben">
          {PLATES.map((plate) => (
            <button
              key={plate}
              type="button"
              aria-pressed={mine.includes(plate)}
              aria-label={kg(plate)}
              onClick={() => toggle(plate)}
            >
              {formatPlain(plate, 2)}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
function counted(side: number[]) {
  return [...new Set(side)]
    .map((plate) => `${side.filter((one) => one === plate).length} × ${kg(plate)}`)
    .join(", ");
}

export function WarmupTool({ start }: ToolProps) {
  const [id, setId] = useState<WarmupId>(
    start && Object.hasOwn(WARMUPS, start) ? (start as WarmupId) : "pushup",
  );
  const [index, setIndex] = useState(-1);
  const [left, setLeft] = useState(0);
  const [running, setRunning] = useState(false);
  const main = useRef<HTMLButtonElement>(null);
  const { moves } = WARMUPS[id];
  const move = index >= 0 ? moves[index] : null;
  const over = index >= moves.length;
  const total = moves.reduce((sum, { seconds }) => sum + seconds, 0);
  const go = (next: number) => {
    setIndex(next);
    setLeft(moves[next]?.seconds ?? 0);
    setRunning(next < moves.length);
    if (next >= moves.length) {
      feedbackSuccess();
      celebrate(main.current);
    } else feedbackTap();
  };
  const goOn = useRef(go);
  goOn.current = go;
  useEffect(() => {
    if (!running) return;
    // The clock decides, so a sleeping tab does not stretch the exercise.
    const end = Date.now() + left * 1000;
    const timer = setInterval(() => {
      const rest = Math.ceil((end - Date.now()) / 1000);
      if (rest > 0) return setLeft(rest);
      clearInterval(timer);
      goOn.current(index + 1);
    }, 200);
    return () => clearInterval(timer);
    // `left` is only the starting point of a run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, index]);
  return (
    <>
      <Choice
        label="Übung"
        value={id}
        options={(Object.keys(WARMUPS) as WarmupId[]).map(
          (one) => [one, WARMUPS[one].name] as const,
        )}
        onChange={(next) => {
          setId(next);
          setIndex(-1);
          setRunning(false);
        }}
      />
      {move ? (
        <section className="tool-stage" aria-live="polite">
          <div
            className="tool-ring"
            style={{ "--share": left / move.seconds } as CSSProperties}
            aria-hidden="true"
          >
            <strong>{left}</strong>
          </div>
          <h3>{move.name}</h3>
          <p>{move.how}</p>
        </section>
      ) : (
        <Big
          value={over ? "Fertig" : `${Math.round(total / 60)} Minuten`}
          label={over ? "Du bist warm. Viel Erfolg beim Training!" : `${moves.length} Bewegungen`}
        />
      )}
      <div className="tool-actions">
        {move && (
          <button type="button" aria-label="Von vorn" onClick={() => go(0)}>
            <RotateCcw aria-hidden="true" />
          </button>
        )}
        <button
          ref={main}
          type="button"
          className="tool-main"
          onClick={() => (move ? setRunning(!running) : go(0))}
        >
          {running ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          {running ? "Pause" : move ? "Weiter" : over ? "Noch einmal" : "Los"}
        </button>
        {move && (
          <button type="button" aria-label="Nächste Bewegung" onClick={() => go(index + 1)}>
            <SkipForward aria-hidden="true" />
          </button>
        )}
      </div>
      <ol className="tool-rows">
        {moves.map(({ name, seconds }, at) => (
          <li
            key={name}
            data-done={at < index || undefined}
            aria-current={at === index || undefined}
          >
            <span>
              <strong>{name}</strong>
            </span>
            <small>{seconds} s</small>
          </li>
        ))}
      </ol>
    </>
  );
}

const BEATS = [
  ["1", "Ohne Betonung"],
  ["2", "2er"],
  ["3", "3er"],
  ["4", "4er"],
  ["6", "6er"],
] as const;
export function MetronomeTool({ start }: ToolProps) {
  const [bpm, setBpm] = useState(() => clampBpm(Number(start) || readLocal("metronome", 90)));
  const [beats, setBeats] = useState<(typeof BEATS)[number][0]>("4");
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1);
  const [problem, setProblem] = useState("");
  const taps = useRef<number[]>([]);
  const now = useRef({ bpm, beats: Number(beats) });
  now.current = { bpm, beats: Number(beats) };
  useEffect(() => {
    const timer = setTimeout(() => writeLocal("metronome", bpm), 400);
    return () => clearTimeout(timer);
  }, [bpm]);
  useEffect(() => {
    if (!running) return;
    const audio = aloAudio();
    if (!audio) return;
    // Beats are placed a little ahead on the audio clock; timers alone would stagger.
    let next = audio.currentTime + 0.08;
    let count = 0;
    const shows = new Set<ReturnType<typeof setTimeout>>();
    const plan = () => {
      while (next < audio.currentTime + 0.18) {
        const at = count % now.current.beats;
        playClick(audio, next, at === 0 && now.current.beats > 1);
        const show = setTimeout(
          () => {
            shows.delete(show);
            setBeat(at);
          },
          Math.max(0, (next - audio.currentTime) * 1000),
        );
        shows.add(show);
        next += 60 / now.current.bpm;
        count += 1;
      }
    };
    plan();
    const timer = setInterval(plan, 50);
    return () => {
      clearInterval(timer);
      shows.forEach(clearTimeout);
      setBeat(-1);
    };
  }, [running]);
  const toggle = async () => {
    if (running) return setRunning(false);
    const audio = aloAudio();
    try {
      await audio?.resume();
    } catch {
      /* Shown below. */
    }
    if (audio?.state !== "running") return setProblem("Der Ton ließ sich nicht starten.");
    setProblem("");
    setRunning(true);
  };
  return (
    <>
      <div className="tool-beats" aria-hidden="true">
        {Array.from({ length: Number(beats) }, (_, index) => (
          <i key={index} data-on={beat === index || undefined} />
        ))}
      </div>
      <NumberField
        label="Schläge pro Minute"
        value={bpm}
        onChange={(value) => setBpm(clampBpm(value))}
        step={1}
        min={BPM.min}
        max={BPM.max}
      />
      <input
        type="range"
        className="tool-range"
        aria-label="Tempo"
        min={BPM.min}
        max={BPM.max}
        value={bpm}
        onChange={(event) => setBpm(Number(event.target.value))}
      />
      <Choice label="Takt" value={beats} options={BEATS} onChange={setBeats} />
      <div className="tool-actions">
        <button
          type="button"
          onClick={() => {
            taps.current = [...taps.current.slice(-7), performance.now()];
            const found = tapBpm(taps.current);
            if (found) setBpm(found);
          }}
        >
          <Hand aria-hidden="true" /> Tippen
        </button>
        <button type="button" className="tool-main" onClick={() => void toggle()}>
          {running ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          {running ? "Stopp" : "Start"}
        </button>
      </div>
      {problem && <p role="alert">{problem}</p>}
      <p className="tool-note">
        {isSoundEnabled()
          ? "„Tippen“ übernimmt das Tempo, in dem du drückst."
          : "Töne sind in Alo ausgeschaltet. Das Metronom klickt trotzdem, sobald du startest."}
      </p>
    </>
  );
}
