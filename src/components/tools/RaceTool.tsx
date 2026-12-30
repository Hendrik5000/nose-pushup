import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Dumbbell, Flag, Footprints } from "lucide-react";
import { useAwake } from "@/hooks/useAwake";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { celebrate } from "@/lib/alo-alive";
import { calendarDate } from "@/lib/alo-calendar";
import { feedbackSuccess, feedbackTap } from "@/lib/feedback";
import {
  parseRaceRun,
  RACE_PARTS,
  raceClock,
  raceParts,
  RACES,
  raceSplits,
  raceSums,
  type RaceKind,
  type RaceRun,
} from "@/lib/race";
import { offerUndo } from "@/lib/undo";
import { Choice, RemoveButton, shortDate, type ToolProps } from "./ToolKit";
import { useAloList } from "./use-alo-list";
import "./race.css";

const KINDS = (Object.keys(RACES) as RaceKind[]).map((id) => [id, RACES[id].label] as const);

/** The clock runs on from its start time, also while the tool is closed or the tab was reloaded. */
function useRun(userId: string) {
  const key = scopedStorageKey("alo-race", userId);
  const [run, setRun] = useState<RaceRun | null>(() => {
    try {
      return parseRaceRun(window.sessionStorage.getItem(key));
    } catch {
      return null;
    }
  });
  const keep = (next: RaceRun | null) => {
    setRun(next);
    try {
      if (next) window.sessionStorage.setItem(key, JSON.stringify(next));
      else window.sessionStorage.removeItem(key);
    } catch {
      /* It still runs for as long as the tool is open. */
    }
  };
  return [run, keep] as const;
}

export function RaceTool({ userId }: ToolProps) {
  const list = useAloList("race", userId);
  const [run, setRun] = useRun(userId);
  const [kind, setKind] = useState<RaceKind>("home");
  const best = Math.min(
    ...list.rows.filter((row) => row.kind === kind).map((row) => row.marks.at(-1)!),
  );
  if (run)
    return (
      <Running
        run={run}
        onChange={setRun}
        onFinish={(marks, button) => {
          const before = list.rows
            .filter((row) => row.kind === run.kind)
            .map((row) => row.marks.at(-1)!);
          if (!list.add({ kind: run.kind, date: calendarDate(), marks })) return;
          if (before.length && marks.at(-1)! < Math.min(...before)) celebrate(button);
          feedbackSuccess();
          setKind(run.kind);
          setRun(null);
        }}
      />
    );
  return (
    <>
      <Choice label="Art" value={kind} options={KINDS} onChange={setKind} />
      <p className="tool-line">
        Achtmal {RACES[kind].run}, danach jedes Mal eine andere Station. Ein Tipp beendet jeden
        Abschnitt.
      </p>
      <ol className="race-plan">
        {RACES[kind].stations.map((station) => (
          <li key={station}>{station}</li>
        ))}
      </ol>
      <button
        type="button"
        className="tool-main"
        onClick={() => {
          feedbackTap();
          setRun({ kind, startedAt: Date.now(), marks: [] });
        }}
      >
        Starten
      </button>
      {list.error && <p role="alert">{list.error}</p>}
      {list.rows.length > 0 && (
        <section>
          <h3>Deine Zeiten</h3>
          <ul className="tool-rows">
            {[...list.rows].reverse().map((row) => {
              const sums = raceSums(row.marks);
              return (
                <li key={row.id}>
                  <span>
                    <strong>
                      {raceClock(row.marks.at(-1)!)}
                      {row.kind === kind && row.marks.at(-1) === best ? ", Bestzeit" : ""}
                    </strong>
                    <small>
                      {shortDate(row.date, true)}, {RACES[row.kind].label.toLocaleLowerCase("de")},
                      Laufen {raceClock(sums.run)}, Stationen {raceClock(sums.station)}
                    </small>
                  </span>
                  <RemoveButton
                    label={`Zeit vom ${shortDate(row.date)}`}
                    onClick={() => list.remove([row.id], "Zeit")}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <p className="tool-note">
        Die Zeiten bleiben auf diesem Gerät. Wärm dich vorher auf und kürze Strecken, wenn dir etwas
        zu viel ist.
      </p>
    </>
  );
}

function Running({
  run,
  onChange,
  onFinish,
}: {
  run: RaceRun;
  onChange: (run: RaceRun | null) => void;
  onFinish: (marks: number[], button: HTMLElement) => void;
}) {
  const [now, setNow] = useState(Date.now);
  const parts = raceParts(run.kind);
  const at = run.marks.length;
  const current = useRef<HTMLLIElement>(null);
  useAwake(true);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest" });
  }, [at]);
  const time = Math.max(0, now - run.startedAt);
  const splits = raceSplits(run.marks);
  const Icon = at % 2 ? Dumbbell : Footprints;
  return (
    <>
      <div
        className="race-now"
        data-part={at % 2 ? "station" : "run"}
        style={{ "--share": at / RACE_PARTS } as CSSProperties}
      >
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="54" />
          <circle cx="60" cy="60" r="54" pathLength={1} />
        </svg>
        <Icon aria-hidden="true" />
        <strong role="timer" aria-label={`Gesamtzeit ${raceClock(time)}`}>
          {raceClock(time)}
        </strong>
        <span>dieser Abschnitt {raceClock(Math.max(0, time - (run.marks.at(-1) ?? 0)))}</span>
      </div>
      <p className="race-part" role="status">
        <small>
          Abschnitt {at + 1} von {RACE_PARTS}
        </small>
        <strong>{parts[at]}</strong>
        <span>{parts[at + 1] ? `Danach: ${parts[at + 1]}` : "Der letzte Abschnitt"}</span>
      </p>
      <button
        type="button"
        className="tool-main race-next"
        onClick={(event) => {
          const marks = [...run.marks, Math.max(run.marks.at(-1) ?? 0, Date.now() - run.startedAt)];
          if (marks.length === RACE_PARTS) return onFinish(marks, event.currentTarget);
          feedbackTap();
          onChange({ ...run, marks });
        }}
      >
        <Flag aria-hidden="true" />
        {at + 1 === RACE_PARTS ? "Im Ziel" : "Geschafft, weiter"}
      </button>
      <ol className="race-parts" aria-label="Abschnitte">
        {parts.map((part, index) => (
          <li
            key={index}
            ref={index === at ? current : undefined}
            aria-current={index === at ? "step" : undefined}
            data-done={index < at || undefined}
          >
            <span>{part}</span>
            {index < at && <b>{raceClock(splits[index])}</b>}
          </li>
        ))}
      </ol>
      <div className="tool-actions">
        <button
          type="button"
          disabled={!at}
          onClick={() => onChange({ ...run, marks: run.marks.slice(0, -1) })}
        >
          Letzten Tipp zurücknehmen
        </button>
        <button
          type="button"
          onClick={() => {
            onChange(null);
            offerUndo("Lauf abgebrochen", () => onChange(run));
          }}
        >
          Abbrechen
        </button>
      </div>
    </>
  );
}
