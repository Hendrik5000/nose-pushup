import type { Gta6VehicleClass } from "@/lib/gta6-catalog";

type Shape = {
  body: string;
  glass: string;
  /** Dunkle Teile: Schweller, Rahmen, Ladefläche. */
  trim?: string;
  /** Räder als [x, Radius]. */
  wheels: readonly (readonly [number, number])[];
  lamp?: string;
};

/** Eigene Seitenansichten je Klasse, 240 × 100, Boden bei 90. Keine Modelle aus dem Spiel. */
const shapes: Record<Gta6VehicleClass, Shape> = {
  Supersportwagen: {
    body: "M12 78q-4-14 8-19l30-8q26-19 60-20 30 0 56 17l42 9q20 4 21 14l-2 7Z",
    glass: "M80 48q16-11 34-12l3 13ZM122 36q18 2 32 13h-30Z",
    trim: "M8 50h26l-3 6H12ZM20 78h200l-3 5H24ZM70 58l18-4-4 14H66Z",
    wheels: [
      [56, 14],
      [186, 14],
    ],
    lamp: "M206 58l14 5-13 1Z",
  },
  Sportwagen: {
    body: "M14 78q-4-17 10-21l34-6q22-18 50-19 28 0 48 18l44 6q22 3 23 15l-2 7Z",
    glass: "M76 49q14-11 30-12l2 13ZM114 37q18 1 30 13h-28Z",
    trim: "M22 78h196l-2 5H26ZM112 52h2v20h-2Z",
    wheels: [
      [58, 14],
      [184, 14],
    ],
    lamp: "M208 57l13 5-13 2Z",
  },
  "Muscle Car": {
    body: "M10 78V58q0-6 7-7l45-3 24-16h44l26 17 56 3q14 1 15 10v16Z",
    glass: "M74 48l16-11h16v11ZM112 37h15l16 11h-31Z",
    trim: "M16 78h206l-3 5H20ZM16 64h206v2H16ZM168 46h26v4h-26Z",
    wheels: [
      [54, 15],
      [186, 15],
    ],
    lamp: "M220 56h7v7h-7Z",
  },
  Coupé: {
    body: "M14 78V60q0-7 8-8l36-4 28-15h38l32 16 48 5q18 2 19 12v12Z",
    glass: "M74 48l17-10h15v10ZM112 38h11l20 11h-31Z",
    trim: "M20 78h202l-3 5H24ZM109 52h2v22h-2Z",
    wheels: [
      [56, 14],
      [184, 14],
    ],
    lamp: "M212 57l11 3v4h-11Z",
  },
  Limousine: {
    body: "M10 78V59q0-7 8-8l34-3 26-17h60l30 17 44 4q18 2 18 12v14Z",
    glass: "M66 47l16-11h22v11ZM110 36h24l19 11h-43Z",
    trim: "M16 78h208l-3 5H20ZM106 50h2v25h-2ZM156 50h2v22h-2Z",
    wheels: [
      [52, 14],
      [188, 14],
    ],
    lamp: "M216 57h11v6h-11Z",
  },
  SUV: {
    body: "M14 78V30q0-6 8-6h108l28 23 48 5q16 2 16 13v13Z",
    glass: "M24 31h30v16H24ZM60 31h32v16H60ZM98 31h28l19 16H98Z",
    trim: "M14 72h208v7H14ZM30 20h90v3H30ZM94 50h2v20h-2Z",
    wheels: [
      [56, 17],
      [184, 17],
    ],
    lamp: "M210 55h12v6h-12Z",
  },
  Geländewagen: {
    body: "M26 70V46h48l14-22h52l12 24h54q12 2 12 14v8Z",
    glass: "M92 30h18v18H82ZM116 30h20l8 18h-28Z",
    trim: "M22 66h200v7H22ZM86 20h58v4H86ZM18 38h22v20H18ZM196 40h20v5h-20Z",
    wheels: [
      [62, 21],
      [180, 21],
    ],
    lamp: "M206 51h12v7h-12Z",
  },
  Pickup: {
    body: "M10 78V50h92V28q0-4 5-4h42l24 24 36 4q16 2 16 13v13Z",
    glass: "M110 31h14v17h-14ZM130 31h17l16 17h-33Z",
    trim: "M10 74h215v6H10ZM10 47h92v5H10ZM102 52h2v22h-2ZM150 52h2v20h-2Z",
    wheels: [
      [48, 17],
      [186, 17],
    ],
    lamp: "M212 55h13v6h-13Z",
  },
  Van: {
    body: "M14 78V26q0-10 10-10h132q8 0 13 8l18 28 26 6q8 2 8 10v10Z",
    glass: "M148 24h8l18 27h-26ZM112 24h28v22h-28Z",
    trim: "M14 74h207v6H14ZM22 26h2v44h-2ZM106 22h2v50h-2ZM144 22h2v50h-2Z",
    wheels: [
      [54, 15],
      [184, 15],
    ],
    lamp: "M208 60h12v6h-12Z",
  },
  Motorrad: {
    body: "M58 48q10-8 28-6l20 4 16-10q18-3 28 8l8 14-22 4-14 12h-22l-14-14-28-4Z",
    glass: "M156 26l12-6 8 18-12 4Z",
    trim: "M70 78l28-20 4 4-28 20ZM160 34l24 42-5 3-26-44ZM148 24h20v4h-20ZM98 70h40v7H98ZM60 42h34v5H60Z",
    wheels: [
      [70, 20],
      [184, 20],
    ],
    lamp: "M170 40h9v9h-9Z",
  },
  Boot: {
    body: "M8 60h120l100-8q-14 28-40 32H34Q14 78 8 60Z",
    glass: "M92 58l14-22h30l22 19Z",
    trim: "M14 60h108v-5H20ZM40 70h154v3H42ZM8 46h16v16H8Z",
    wheels: [],
    lamp: "M196 58l16-2-6 6h-12Z",
  },
  Flugzeug: {
    body: "M14 22h16l20 26 118-6q34 2 48 16-10 14-40 14H70Q36 70 14 22Z",
    glass:
      "M168 44q20 2 30 10h-30ZM88 50h10v8H88ZM106 49h10v8h-10ZM124 48h10v8h-10ZM142 47h10v8h-10Z",
    trim: "M92 62h52l-34 24H92l14-20ZM16 48h34v5H20ZM222 40h4v38h-4Z",
    wheels: [
      [84, 6],
      [178, 6],
    ],
  },
  Sonstiges: {
    body: "M10 78V34h118V22q0-4 5-4h40q6 0 9 6l16 28 18 5q8 2 8 9v12Z",
    glass: "M136 26h14v22h-14ZM156 26h16l13 22h-29Z",
    trim: "M10 72h214v8H10ZM128 34h2v38h-2ZM18 42h100v3H18ZM18 54h100v3H18Z",
    wheels: [
      [44, 16],
      [82, 16],
      [188, 16],
    ],
    lamp: "M210 60h12v6h-12Z",
  },
};

export function VehicleArt({
  className,
  paint = "currentColor",
}: {
  className: Gta6VehicleClass;
  paint?: string;
}) {
  const shape = shapes[className];
  return (
    <svg viewBox="0 0 240 100" className="vehicle-art" aria-hidden="true" focusable="false">
      {className === "Boot" ? (
        <path className="vehicle-water" d="M0 86q20-8 40 0t40 0 40 0 40 0 40 0 40 0v6H0Z" />
      ) : (
        <ellipse className="vehicle-shadow" cx="120" cy="91" rx="112" ry="5" />
      )}
      <path fill={paint} d={shape.body} />
      <path className="vehicle-shine" d={shape.body} clipPath="inset(0 0 58% 0)" />
      {shape.trim && <path className="vehicle-trim" d={shape.trim} />}
      <path className="vehicle-glass" d={shape.glass} />
      {shape.lamp && <path className="vehicle-lamp" d={shape.lamp} />}
      {shape.wheels.map(([x, radius]) => (
        <g key={x}>
          <circle className="vehicle-tyre" cx={x} cy={90 - radius} r={radius} />
          <circle className="vehicle-rim" cx={x} cy={90 - radius} r={radius * 0.56} />
          <circle className="vehicle-tyre" cx={x} cy={90 - radius} r={radius * 0.2} />
        </g>
      ))}
    </svg>
  );
}
