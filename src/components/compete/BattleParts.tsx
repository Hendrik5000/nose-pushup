import { useEffect, useState, type ComponentType } from "react";
import { Crosshair, Equal, Flame, Radio, Target, Timer, Trophy, X, Zap } from "lucide-react";
import { CountUp } from "@/components/alo/CountUp";
import type { BattleMode } from "@/lib/battle.functions";
import { OUTCOME_LABEL, type BattleOutcome } from "@/lib/battle-result";
import "./battle-parts.css";

type Icon = ComponentType<{ "aria-hidden": "true" }>;
const OUTCOME_ICON: Record<BattleOutcome, Icon> = {
  won: Trophy,
  lost: X,
  draw: Equal,
  running: Radio,
};

/** How a battle ended, as a coloured sign beside the word. */
export function BattleSign({ result }: { result: BattleOutcome }) {
  const Picture = OUTCOME_ICON[result];
  return (
    <span className="battle-sign" data-result={result} aria-hidden="true">
      <Picture aria-hidden="true" />
    </span>
  );
}

/** One battle in a row of signs. The word is there for everyone who does not see the colour. */
export function BattleMark({ result, day }: { result: BattleOutcome; day: string }) {
  return (
    <li title={`${OUTCOME_LABEL[result]} · ${day}`}>
      <BattleSign result={result} />
      <span className="sr-only">
        {OUTCOME_LABEL[result]}, {day}
      </span>
    </li>
  );
}

/** The rating and how battles ended so far. Unknown numbers are a dash, never a zero. */
export function BattleRecord({
  record,
}: {
  record: { wins: number; losses: number; rating: number } | null;
}) {
  const played = record ? record.wins + record.losses : 0;
  const rows = [
    ["Wertung", record?.rating],
    ["Siege", record?.wins],
    ["Niederlagen", record?.losses],
  ] as const;
  return (
    <section data-studio-detail="bots" className="battle-record" aria-label="Deine Bilanz">
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value === undefined ? "–" : <CountUp value={value} />}</dd>
          </div>
        ))}
      </dl>
      {record && played > 0 && (
        <div className="battle-balance" aria-hidden="true">
          <span data-fill style={{ inlineSize: `${(record.wins / played) * 100}%` }} />
        </div>
      )}
    </section>
  );
}

const FORMATS: { id: BattleMode; label: string; hint: string; icon: Icon }[] = [
  { id: "timed", label: "Zeitduell", hint: "Mehr Wiederholungen", icon: Timer },
  { id: "first_to", label: "Zuerst 30", hint: "Tempo zählt", icon: Target },
  { id: "sprint", label: "60s Sprint", hint: "Vollgas", icon: Zap },
  { id: "endurance", label: "Ausdauer 5 Min", hint: "Bis zum Ende", icon: Flame },
];

export function BattleFormats({
  mode,
  onChange,
}: {
  mode: BattleMode;
  onChange: (mode: BattleMode) => void;
}) {
  return (
    <div className="battle-formats" role="group" aria-label="Format">
      {FORMATS.map(({ id, label, hint, icon: Picture }) => (
        <button
          key={id}
          type="button"
          aria-pressed={mode === id}
          data-format={id}
          onClick={() => onChange(id)}
        >
          <strong>{label}</strong>
          <small>{hint}</small>
          <Picture aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

/** Only on the page while somebody is really being looked for, with the time measured. */
export function BattleSearch({ onStop }: { onStop: () => void }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="battle-search">
      <span className="battle-radar" aria-hidden="true">
        <i />
        <i />
        <i />
        <Crosshair />
      </span>
      <p role="status">Gegner wird gesucht …</p>
      <small aria-hidden="true">{seconds} s</small>
      <button type="button" onClick={onStop}>
        Suche abbrechen
      </button>
    </div>
  );
}
