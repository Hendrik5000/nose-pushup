import type { CSSProperties, Ref } from "react";

const CENTER = 150;
const PLAY_RADIUS = 135;
const BULL_OUTER = PLAY_RADIUS * (15.9 / 170);
const BULL_INNER = PLAY_RADIUS * (6.35 / 170);
const TRIPLE_INNER = PLAY_RADIUS * (99 / 170);
const TRIPLE_OUTER = PLAY_RADIUS * (107 / 170);
const DOUBLE_INNER = PLAY_RADIUS * (162 / 170);
const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5] as const;

export type BoardMarker = { x?: number; y?: number; label: string };

type Props = {
  throws: readonly BoardMarker[];
  aim?: BoardMarker;
  svgRef?: Ref<SVGSVGElement>;
  className?: string;
  style?: CSSProperties;
};

const dark = "#202824";
const light = "#f2e8d4";
const red = "#c85143";
const green = "#237a53";

export function DartsBoard({
  throws,
  aim,
  svgRef,
  className = "mx-auto block aspect-square w-full max-w-[420px] select-none rounded-full shadow-lg",
  style,
}: Props) {
  const aimVisible =
    aim?.x !== undefined && aim.y !== undefined && Math.hypot(aim.x, aim.y) <= 1.14;
  return (
    <svg
      ref={svgRef}
      viewBox="0 0 300 300"
      role="img"
      aria-label="Dartscheibe mit nummerierten Feldern, Doppel- und Dreifachringen sowie Bullseye."
      className={className}
      style={style}
    >
      <circle cx={CENTER} cy={CENTER} r="145" fill="#111714" />
      <circle cx={CENTER} cy={CENTER} r="140" fill="#39433d" />
      {SECTORS.map((segment, index) => {
        const start = -Math.PI / 2 + index * (Math.PI / 10) - Math.PI / 20;
        const end = start + Math.PI / 10;
        const singleColor = index % 2 === 0 ? light : dark;
        return (
          <g key={segment}>
            <path
              d={ringSectorPath(CENTER, CENTER, DOUBLE_INNER, PLAY_RADIUS, start, end)}
              fill={singleColor}
              stroke="#b7c0b8"
              strokeWidth="0.8"
            />
            <path
              d={ringSectorPath(CENTER, CENTER, TRIPLE_OUTER, DOUBLE_INNER, start, end)}
              fill={singleColor}
              stroke="#b7c0b8"
              strokeWidth="0.8"
            />
            <path
              d={ringSectorPath(CENTER, CENTER, TRIPLE_INNER, TRIPLE_OUTER, start, end)}
              fill={index % 2 === 0 ? red : green}
              stroke="#d4d9d3"
              strokeWidth="0.8"
            />
            <path
              d={ringSectorPath(CENTER, CENTER, BULL_OUTER, TRIPLE_INNER, start, end)}
              fill={singleColor}
              stroke="#b7c0b8"
              strokeWidth="0.8"
            />
            <text
              x={CENTER + Math.cos((start + end) / 2) * 116}
              y={CENTER + Math.sin((start + end) / 2) * 116}
              textAnchor="middle"
              dominantBaseline="central"
              fill={singleColor === light ? dark : light}
              fontSize="9"
              fontWeight="700"
              pointerEvents="none"
            >
              {segment}
            </text>
          </g>
        );
      })}
      <circle
        cx={CENTER}
        cy={CENTER}
        r={BULL_OUTER}
        fill={green}
        stroke="#d4d9d3"
        strokeWidth="1"
      />
      <circle
        cx={CENTER}
        cy={CENTER}
        r={BULL_INNER}
        fill={red}
        stroke="#f2e8d4"
        strokeWidth="0.8"
      />
      <circle
        cx={CENTER}
        cy={CENTER}
        r={DOUBLE_INNER}
        fill="none"
        stroke="#d4d9d3"
        strokeWidth="1.3"
      />
      <circle
        cx={CENTER}
        cy={CENTER}
        r={TRIPLE_INNER}
        fill="none"
        stroke="#d4d9d3"
        strokeWidth="1"
      />
      <circle
        cx={CENTER}
        cy={CENTER}
        r={TRIPLE_OUTER}
        fill="none"
        stroke="#d4d9d3"
        strokeWidth="1"
      />
      <circle
        cx={CENTER}
        cy={CENTER}
        r={PLAY_RADIUS}
        fill="none"
        stroke="#d4d9d3"
        strokeWidth="1.4"
      />
      {throws.map((dart, index) =>
        dart.x === undefined || dart.y === undefined ? null : (
          <g key={`${index}-${dart.label}`} aria-hidden="true" pointerEvents="none">
            <circle
              cx={CENTER + dart.x * PLAY_RADIUS}
              cy={CENTER + dart.y * PLAY_RADIUS}
              r="6"
              fill="#facc15"
              stroke="#111714"
              strokeWidth="2"
            />
            <text
              x={CENTER + dart.x * PLAY_RADIUS}
              y={CENTER + dart.y * PLAY_RADIUS + 0.5}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#111714"
              fontSize="6"
              fontWeight="800"
            >
              {index + 1}
            </text>
          </g>
        ),
      )}
      {aimVisible && aim?.x !== undefined && aim.y !== undefined && (
        <g aria-hidden="true" pointerEvents="none">
          <circle
            cx={CENTER + aim.x * PLAY_RADIUS}
            cy={CENTER + aim.y * PLAY_RADIUS}
            r="8"
            fill="none"
            stroke="#facc15"
            strokeDasharray="2 2"
            strokeWidth="1.5"
          />
          <path
            d={`M ${CENTER + aim.x * PLAY_RADIUS - 11} ${CENTER + aim.y * PLAY_RADIUS} h 22 M ${CENTER + aim.x * PLAY_RADIUS} ${CENTER + aim.y * PLAY_RADIUS - 11} v 22`}
            stroke="#facc15"
            strokeWidth="1"
          />
          <circle
            cx={CENTER + aim.x * PLAY_RADIUS}
            cy={CENTER + aim.y * PLAY_RADIUS}
            r="2"
            fill="#facc15"
          />
        </g>
      )}
    </svg>
  );
}

function ringSectorPath(
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  start: number,
  end: number,
): string {
  const outerStartX = cx + Math.cos(start) * outer;
  const outerStartY = cy + Math.sin(start) * outer;
  const outerEndX = cx + Math.cos(end) * outer;
  const outerEndY = cy + Math.sin(end) * outer;
  const innerEndX = cx + Math.cos(end) * inner;
  const innerEndY = cy + Math.sin(end) * inner;
  const innerStartX = cx + Math.cos(start) * inner;
  const innerStartY = cy + Math.sin(start) * inner;
  return [
    `M ${outerStartX} ${outerStartY}`,
    `A ${outer} ${outer} 0 0 1 ${outerEndX} ${outerEndY}`,
    `L ${innerEndX} ${innerEndY}`,
    `A ${inner} ${inner} 0 0 0 ${innerStartX} ${innerStartY}`,
    "Z",
  ].join(" ");
}
