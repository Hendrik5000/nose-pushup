import { useId, type SVGProps } from "react";

/** Mira's own sign: her face with a spark, in the colours the person has chosen. */
type MiraMarkProps = Pick<SVGProps<SVGSVGElement>, "className" | "aria-hidden" | "x" | "y"> & {
  size?: number | string;
  /** Fixed dark artwork surfaces also use the bright Dock mark in light mode. */
  onDark?: boolean;
  onLight?: boolean;
};

export function MiraMark({ className, size = 24, x, y, onDark, onLight }: MiraMarkProps = {}) {
  const id = useId();
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      x={x}
      y={y}
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={["mira-mark", className].filter(Boolean).join(" ")}
      style={onDark ? { colorScheme: "dark" } : onLight ? { colorScheme: "light" } : undefined}
      data-mira-dock-mark
    >
      <defs>
        <linearGradient id={`${id}c`} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop />
          <stop offset="0.5" />
          <stop offset="1" />
        </linearGradient>
        {/* Eyes and the gap around the spark are holes, so any background shows through. */}
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <path fill="#fff" d="M0 0h24v24H0z" />
          <g className="mira-mark-eyes" fill="#000">
            <rect x="8.1" y="9.6" width="2.3" height="5" rx="1.15" />
            <rect x="13.2" y="9.6" width="2.3" height="5" rx="1.15" />
          </g>
          <circle cx="19.4" cy="4.9" r="4.9" fill="#000" />
        </mask>
      </defs>
      <path
        mask={`url(#${id}m)`}
        fill={`url(#${id}c)`}
        d="M11.8 3.6c6.1 0 8.9 2.6 8.9 8.7s-2.8 8.7-8.9 8.7-8.9-2.6-8.9-8.7 2.8-8.7 8.9-8.7Z"
      />
      <path
        className="mira-mark-spark"
        fill={`url(#${id}c)`}
        d="M19.4 1.1c.5 2.4 1.4 3.3 3.8 3.8-2.4.5-3.3 1.4-3.8 3.8-.5-2.4-1.4-3.3-3.8-3.8 2.4-.5 3.3-1.4 3.8-3.8Z"
      />
    </svg>
  );
}
