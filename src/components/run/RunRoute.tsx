import { memo } from "react";
import { drawRoute, scaleBar, type RunPoint } from "@/lib/run-track";
import { formatDecimal } from "@/lib/format-number";

const BOX = { width: 360, height: 270, padding: 18 };

/** The way that was run, drawn from the positions. No map, so no position leaves Alo for it. */
export const RunRoute = memo(function RunRoute({
  points,
  live = false,
}: {
  points: RunPoint[];
  /** While it is still being run: the end is where the runner is now. */
  live?: boolean;
}) {
  const drawing = drawRoute(points, BOX);
  if (!drawing) return null;
  const { lines, start, end, marks } = drawing;
  const bar = scaleBar(drawing);
  // Too many numbers would hide the line.
  const every = Math.ceil(marks.length / 12) || 1;
  return (
    <figure className="alo-run-route" data-live={live || undefined}>
      <svg
        viewBox={`0 0 ${drawing.width} ${drawing.height}`}
        role="img"
        aria-label={
          marks.length
            ? `Deine Strecke mit ${marks.length} ${marks.length === 1 ? "Kilometermarke" : "Kilometermarken"}`
            : "Deine Strecke"
        }
      >
        {lines.map((line, index) => (
          <path key={index} className="alo-run-route-edge" d={line} pathLength={1} />
        ))}
        {lines.map((line, index) => (
          <path key={index} className="alo-run-route-line" d={line} pathLength={1} />
        ))}
        {marks
          .filter(({ km }) => km % every === 0)
          .map(({ km, x, y }) => (
            <g key={km} className="alo-run-route-mark">
              <circle cx={x} cy={y} r={7.5} />
              <text x={x} y={y + 3} textAnchor="middle">
                {km}
              </text>
            </g>
          ))}
        <circle className="alo-run-route-start" cx={start.x} cy={start.y} r={7} />
        <circle className="alo-run-route-end" cx={end.x} cy={end.y} r={4.5} />
      </svg>
      <figcaption>
        <span className="alo-run-route-key" data-point="start">
          Start
        </span>
        <span className="alo-run-route-key" data-point="end">
          {live ? "Jetzt" : "Ziel"}
        </span>
        <span className="alo-run-route-scale">
          <i style={{ width: `${(bar.pixels / drawing.width) * 100}%` }} />
          {bar.metres < 1000 ? `${bar.metres} m` : `${formatDecimal(bar.metres / 1000, 0)} km`}
        </span>
      </figcaption>
    </figure>
  );
});
