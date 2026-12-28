import { useId, type CSSProperties } from "react";

/** A glass that fills with the day's water. A new drink drops in and sends one wave across.
    The pages that show it load `health-motion.css`. */
export function WaterGlass({ share }: { share: number }) {
  const inside = useId();
  const level = Math.min(1, Math.max(0, share));
  return (
    <svg
      className="health-glass"
      viewBox="0 0 48 60"
      aria-hidden="true"
      style={{ "--level": level } as CSSProperties}
    >
      <clipPath id={inside}>
        <path d="M6 4h36l-4 48a5 5 0 0 1-5 4.6H15A5 5 0 0 1 10 52Z" />
      </clipPath>
      <g clipPath={`url(#${inside})`}>
        <g className="health-glass-water">
          {/* The key starts the wave again with every change of the level. */}
          <path
            key={level}
            className="health-glass-wave"
            d="M-48 4q12-6 24 0t24 0 24 0 24 0 24 0 24 0V64H-48Z"
          />
        </g>
      </g>
      {level > 0 && <circle key={level} className="health-glass-drop" cx="24" cy="6" r="2.6" />}
      <path className="health-glass-edge" d="M6 4h36l-4 48a5 5 0 0 1-5 4.6H15A5 5 0 0 1 10 52Z" />
    </svg>
  );
}
