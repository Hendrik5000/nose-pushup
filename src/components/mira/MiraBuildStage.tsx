import { Check } from "lucide-react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { MiraSpark } from "@/components/mira/MiraSpark";
import {
  PLAYGROUND_PART_LABELS,
  PLAYGROUND_STEPS,
  playgroundStepIndex,
  type PlaygroundPart,
} from "@/lib/mira-playground";
import "@/components/mira/mira-playground.css";

const rows = (count: number) => Array.from({ length: count }, (_, index) => <i key={index} />);

/** One building block as a line drawing. Purely decorative. */
function WirePart({ part, index }: { part: PlaygroundPart; index: number }) {
  return (
    <div className="mi-wire" data-part={part} style={{ "--mi-step": index } as CSSProperties}>
      <div className="mi-wire-art">
        {part === "timer" ? (
          <svg viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="26" />
            <circle className="mi-wire-arc" cx="32" cy="32" r="26" pathLength="100" />
          </svg>
        ) : part === "maze-game" ? (
          <svg viewBox="0 0 96 48">
            <path d="M4 4H92V44H4V12M16 12V32H28M28 4V20H44V36H16M56 4V28M56 36H80V20M68 12V28H92" />
            <circle className="mi-wire-dot" cx="10" cy="40" r="3" />
          </svg>
        ) : (
          rows(
            {
              heading: 1,
              paragraph: 3,
              list: 3,
              stats: 2,
              checklist: 3,
              "entry-log": 3,
              calculator: 4,
              quiz: 4,
              "memory-game": 8,
              "reflex-game": 9,
              "connect-game": 12,
              action: 1,
            }[part],
          )
        )}
      </div>
      <span>{PLAYGROUND_PART_LABELS[part]}</span>
    </div>
  );
}

function useElapsedSeconds(running: boolean) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    setSeconds(0);
    if (!running) return;
    const startedAt = Date.now();
    const timer = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [running]);
  return seconds;
}

/**
 * The device an app is built on. While Mira works, building blocks fly in; once the app exists,
 * `children` is the real, usable app and takes their place.
 */
export function MiraBuildStage({
  parts,
  building,
  name,
  icon,
  children,
}: {
  parts: readonly PlaygroundPart[];
  building: boolean;
  name: string;
  icon?: ReactNode;
  children?: ReactNode;
}) {
  const ready = !building && children !== undefined;
  return (
    <div className="mi-stage" data-state={building ? "building" : ready ? "ready" : "idle"}>
      <div className="mi-stage-glow" aria-hidden="true" />
      <div className="mi-phone">
        <div className="mi-phone-bar">
          <span className="mi-phone-icon" aria-hidden="true">
            {ready && icon ? icon : <MiraSpark onDark />}
          </span>
          <strong key={name}>{name}</strong>
        </div>
        {ready ? (
          <div className="mi-phone-screen" key="app">
            {children}
          </div>
        ) : (
          <div className="mi-phone-screen mi-phone-sketch" key="sketch" aria-hidden="true">
            {parts.map((part, index) => (
              <WirePart key={`${part}-${index}`} part={part} index={index} />
            ))}
            {building && <div className="mi-scan" />}
          </div>
        )}
      </div>
    </div>
  );
}

/** The real steps, with the time that has actually passed. No invented percentage. */
export function MiraBuildSteps({ progress }: { progress: string | null }) {
  const active = playgroundStepIndex(progress);
  const seconds = useElapsedSeconds(progress !== null);
  return (
    <div className="mi-steps">
      <ol>
        {PLAYGROUND_STEPS.map((step, index) => (
          <li
            key={step.label}
            data-state={index < active ? "done" : index === active ? "active" : "next"}
          >
            <span aria-hidden="true">{index < active && <Check />}</span>
            {step.label}
          </li>
        ))}
      </ol>
      <p>
        <span role="status">{progress}</span>
        {seconds > 2 && <span aria-hidden="true"> {seconds} s</span>}
      </p>
    </div>
  );
}
