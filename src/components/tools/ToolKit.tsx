import { useId, useState, type PointerEvent, type ReactNode } from "react";
import { Minus, Plus, X } from "lucide-react";
import { formatPlain } from "@/lib/format-number";

export type ToolProps = { userId: string; start?: string; close: () => void };

/** A number to read at a glance, with buttons beside the field for thumbs. */
export function NumberField({
  label,
  unit,
  value,
  onChange,
  step,
  min,
  max,
}: {
  label: string;
  unit?: string;
  value: number;
  onChange: (value: number) => void;
  step: number;
  min: number;
  max: number;
}) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const set = (next: number) => {
    setTyped(null);
    onChange(Math.min(max, Math.max(min, Math.round(next * 100) / 100)));
  };
  return (
    <div className="tool-number">
      <label htmlFor={id}>{label}</label>
      <div>
        <button type="button" aria-label={`${label} verringern`} onClick={() => set(value - step)}>
          <Minus aria-hidden="true" />
        </button>
        <span>
          <input
            id={id}
            inputMode={Number.isInteger(step) && Number.isInteger(min) ? "numeric" : "decimal"}
            autoComplete="off"
            value={typed ?? formatPlain(value, 2)}
            onChange={(event) => {
              setTyped(event.target.value);
              const next = Number(event.target.value.replace(",", "."));
              if (event.target.value.trim() && next >= min && next <= max) onChange(next);
            }}
            onBlur={() => setTyped(null)}
          />
          {unit && <small>{unit}</small>}
        </span>
        <button type="button" aria-label={`${label} erhöhen`} onClick={() => set(value + step)}>
          <Plus aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="tool-choice" role="group" aria-label={label}>
      {options.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}

export function Big({
  value,
  label,
  children,
}: {
  value: string;
  label: string;
  children?: ReactNode;
}) {
  return (
    <div className="tool-big">
      <strong key={value}>{value}</strong>
      <span>{label}</span>
      {children}
    </div>
  );
}

export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="tool-remove" aria-label={`${label} löschen`} onClick={onClick}>
      <X aria-hidden="true" />
    </button>
  );
}

export const shortDate = (date: string, year = false) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("de-DE", {
    day: "numeric",
    month: "short",
    ...(year ? { year: "numeric" } : {}),
  });

/** One value over time. The rows below it are the same numbers as a table. */
export function Trend({
  points,
  label,
  format,
}: {
  points: { date: string; value: number }[];
  label: string;
  format: (value: number) => string;
}) {
  const [shown, setShown] = useState<number | null>(null);
  if (points.length < 2) return null;
  const [width, height, side, top] = [320, 132, 10, 14];
  const values = points.map(({ value }) => value);
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  const times = points.map(({ date }) => Date.parse(`${date}T12:00:00Z`));
  const range = times.at(-1)! - times[0];
  const spots = points.map(({ value }, index) => ({
    x:
      side +
      (range ? (times[index] - times[0]) / range : index / (points.length - 1)) *
        (width - 2 * side),
    y: top + (1 - (value - low) / span) * (height - 2 * top),
  }));
  const at = Math.min(shown ?? points.length - 1, points.length - 1);
  const find = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * width;
    setShown(
      spots.reduce(
        (best, spot, i) => (Math.abs(spot.x - x) < Math.abs(spots[best].x - x) ? i : best),
        0,
      ),
    );
  };
  return (
    <figure className="tool-trend">
      <figcaption>
        <span>{label}</span>
        <span>
          <strong>{format(points[at].value)}</strong> {shortDate(points[at].date)}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${label}: von ${format(points[0].value)} am ${shortDate(points[0].date)} auf ${format(values.at(-1)!)} am ${shortDate(points.at(-1)!.date)}`}
        onPointerMove={find}
        onPointerDown={find}
        onPointerLeave={() => setShown(null)}
      >
        <path className="tool-trend-base" d={`M0 ${height - 1}H${width}`} />
        <path
          className="tool-trend-line"
          pathLength={1}
          d={spots.map(({ x, y }, i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("")}
        />
        {shown !== null && <path className="tool-trend-base" d={`M${spots[at].x} 0V${height}`} />}
        <circle cx={spots[at].x} cy={spots[at].y} r="5.5" />
      </svg>
    </figure>
  );
}
