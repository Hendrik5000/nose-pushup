import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { RotateCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { prefersReducedMotion } from "@/lib/alo-motion";
import { feedbackSuccess, feedbackTap } from "@/lib/feedback";
import {
  fieldText,
  WHEEL_LEVELS,
  wheelFields,
  wheelLevelFor,
  wheelTurn,
  type WheelLevel,
} from "@/lib/workout-wheel";
import { Choice, type ToolProps } from "./ToolKit";
import "./wheel.css";

const SPIN = 3600;
const point = (angle: number, radius: number) => {
  const turn = ((angle - 90) * Math.PI) / 180;
  return `${(radius * Math.cos(turn)).toFixed(2)} ${(radius * Math.sin(turn)).toFixed(2)}`;
};

export function WheelTool({ userId, close }: ToolProps) {
  const [bests, setBests] = useState<Record<string, number>>({});
  const [chosen, setChosen] = useState<WheelLevel | null>(null);
  const [turn, setTurn] = useState(0);
  const [spin, setSpin] = useState<{ index: number; done: boolean } | null>(null);
  useEffect(() => {
    let active = true;
    void supabase
      .from("profiles")
      .select("personal_bests, best_count")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data) return;
        const known = (data.personal_bests ?? {}) as Record<string, number>;
        setBests({ ...known, pushup: Math.max(known.pushup ?? 0, data.best_count ?? 0) });
      });
    return () => {
      active = false;
    };
  }, [userId]);
  const level = chosen ?? wheelLevelFor(bests.pushup);
  const fields = useMemo(() => wheelFields(level, bests), [level, bests]);
  const part = 360 / fields.length;
  const turning = spin !== null && !spin.done;
  const start = () => {
    feedbackTap();
    const index = crypto.getRandomValues(new Uint32Array(1))[0] % fields.length;
    const still = prefersReducedMotion();
    setTurn((from) => wheelTurn(from, index, fields.length, still ? 0 : 5));
    setSpin({ index, done: still });
  };
  // By the clock and not by the end of the transition: that never comes while the page is hidden.
  useEffect(() => {
    if (!turning) return;
    const timer = window.setTimeout(() => {
      setSpin((now) => now && { ...now, done: true });
      feedbackSuccess();
    }, SPIN);
    return () => window.clearTimeout(timer);
  }, [turning]);
  const result = spin?.done ? fields[spin.index] : null;
  return (
    <>
      <Choice
        label="Wie schwer?"
        value={level}
        options={WHEEL_LEVELS}
        onChange={(next) => {
          if (turning) return;
          setChosen(next);
          setSpin(null);
        }}
      />
      <div className="wheel" data-turning={turning || undefined}>
        <i aria-hidden="true" />
        <svg
          data-picture=""
          viewBox="-104 -104 208 208"
          aria-hidden="true"
          style={{ rotate: `${turn}deg`, "--spin": `${SPIN}ms` } as CSSProperties}
        >
          {fields.map((field, index) => {
            const from = index * part;
            return (
              <g key={field.name} data-won={(result && spin?.index === index) || undefined}>
                <path
                  style={{ "--field": index * (360 / fields.length) } as CSSProperties}
                  d={`M0 0L${point(from, 100)}A100 100 0 0 1 ${point(from + part, 100)}Z`}
                />
                <text x="94" y="0" transform={`rotate(${from + part / 2 - 90})`}>
                  {field.name}
                </text>
              </g>
            );
          })}
          <circle r="100" />
          <circle r="15" />
        </svg>
      </div>
      <div className="wheel-result" role="status">
        {result ? (
          <>
            <strong>{result.name}</strong>
            <span>
              {fieldText(result)}
              {result.sets > 1 && `, ${result.rest}\u00a0Sekunden Pause`}
            </span>
          </>
        ) : (
          <span>{turning ? "Es dreht sich …" : "Was machst du heute?"}</span>
        )}
      </div>
      {result && (
        <Link
          to="/workout/$exerciseId"
          params={{ exerciseId: result.exercise }}
          search={{
            sets: result.sets,
            reps: result.reps,
            rest_s: result.rest,
            title: result.name,
          }}
          className="tool-main tool-go"
          onClick={close}
        >
          Los geht’s
        </Link>
      )}
      <button
        type="button"
        className={result ? undefined : "tool-main"}
        disabled={turning}
        onClick={start}
      >
        <RotateCw aria-hidden="true" />
        {result ? "Noch einmal drehen" : "Drehen"}
      </button>
      <p className="tool-note">
        Die Zahlen richten sich nach deinen bekannten Bestwerten. Ohne Bestwert sind sie Richtwerte.
        Mach weniger, wenn sich etwas nicht gut anfühlt.
      </p>
    </>
  );
}
