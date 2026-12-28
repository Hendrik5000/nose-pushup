import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { gta6StoryDone } from "@/lib/gta6-guide";
import type { Gta6Progress } from "@/lib/gta6-progress";
import { GTA6_CHAPTERS, GTA6_STORY_TOTAL, gta6ChapterMissions } from "@/lib/gta6-story";
import type { Gta6Chapter } from "@/lib/gta6-story";
import { LeonidaScene } from "./LeonidaScene";
import type { ScenePhase } from "./scene-phase";

/** Kopf eines Bereichs: ein schmaler Streifen der Küstenszene mit Titel und Stand. */
export function SectionBanner({
  title,
  value,
  region,
  phase,
}: {
  title: string;
  value: string;
  region: Gta6Chapter["region"];
  phase: ScenePhase;
}) {
  return (
    <header className="gta-banner" data-phase={phase}>
      <LeonidaScene region={region} phase={phase} still />
      <div>
        <h2>{title}</h2>
        <p>{value}</p>
      </div>
    </header>
  );
}

/** Fünf Abschnitte, so breit wie ihre Kapitel lang sind. */
export function ChapterBar({ progress }: { progress: Gta6Progress }) {
  const done = new Set(progress.guide.missions);
  const total = gta6StoryDone(progress);
  return (
    <div className="gta-chapters">
      <div
        className="gta-chapter-bar"
        role="img"
        aria-label={`Story: ${total} von ${GTA6_STORY_TOTAL} Missionen erledigt`}
      >
        {GTA6_CHAPTERS.map(({ number }) => {
          const missions = gta6ChapterMissions(number);
          const share = missions.filter(({ id }) => done.has(id)).length / missions.length;
          return (
            <span key={number} style={{ flexGrow: missions.length }}>
              <i style={{ width: `${share * 100}%` }} />
              <b>{number}</b>
            </span>
          );
        })}
      </div>
      <p>
        <strong>
          {total} von {GTA6_STORY_TOTAL}
        </strong>{" "}
        Missionen <span>{progress.storyPercent} %</span>
      </p>
    </div>
  );
}

export function Meter({ value, max }: { value: number; max: number }) {
  const share = Math.min(1, max ? value / max : 0);
  return (
    <span className="gta-meter" data-full={share === 1 || undefined} aria-hidden="true">
      <i data-fill style={{ width: `${share * 100}%` }} />
    </span>
  );
}

/** Runder Haken, der als ganze Zeile tippbar ist. */
export function CheckRow({
  done,
  onToggle,
  label,
  title,
  detail,
  aside,
}: {
  done: boolean;
  /** Ohne `onToggle` ergibt sich der Haken von selbst und ist nur eine Anzeige. */
  onToggle?: () => void;
  label?: string;
  title: ReactNode;
  detail?: ReactNode;
  aside?: ReactNode;
}) {
  const inner = (
    <>
      <span className="gta-check" data-done={done || undefined} aria-hidden="true">
        {done && <Check size={15} strokeWidth={3} />}
      </span>
      <span className="gta-row-text">
        <span className="gta-row-title">{title}</span>
        {detail && <small>{detail}</small>}
      </span>
      {aside}
    </>
  );
  return onToggle ? (
    <button
      type="button"
      className="gta-row"
      aria-pressed={done}
      aria-label={label}
      onClick={onToggle}
    >
      {inner}
    </button>
  ) : (
    <div className="gta-row">{inner}</div>
  );
}

/** Eine Auswahl aus wenigen Ansichten, mit einer durchgehenden Leiste. */
export function Segments<Value extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [value: Value, text: string])[];
  value: Value;
  onChange: (value: Value) => void;
}) {
  return (
    <div className="gta-segments" role="group" aria-label={label}>
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function SpoilerSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="gta-switch"
      onClick={() => onChange(!on)}
    >
      Kommende Namen zeigen
      <i aria-hidden="true" />
    </button>
  );
}
