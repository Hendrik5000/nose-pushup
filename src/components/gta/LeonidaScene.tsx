import type { ReactNode } from "react";
import type { Gta6Chapter } from "@/lib/gta6-story";
import type { ScenePhase } from "./scene-phase";

const n = (value: number) => Math.round(value * 10) / 10;

/** Ein Palmwedel: gebogene Rippe mit gezackten Fiedern. */
function frond(angle: number, length: number, droop: number) {
  const steps = 9;
  const point = (t: number) => {
    const reach = length * t;
    return [Math.cos(angle) * reach, Math.sin(angle) * reach + droop * t * t] as const;
  };
  let top = "M0 0";
  const under: string[] = [];
  for (let index = 1; index <= steps; index++) {
    const t = index / steps;
    const [x, y] = point(t);
    const leaf = length * 0.2 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1));
    const side = Math.cos(angle) >= 0 ? 1 : -1;
    top += `L${n(x)} ${n(y - leaf * 0.28)}`;
    const [bx, by] = point(t - 0.5 / steps);
    under.unshift(`L${n(x + side * leaf * 0.22)} ${n(y + leaf)}L${n(bx)} ${n(by + leaf * 0.24)}`);
  }
  return `${top}${under.join("")}Z`;
}

const crown = [-2.95, -2.45, -1.95, -1.45, -1, -0.5, -0.12, 0.35, -3.5]
  .map((angle, index) => frond(angle, 92 - (index % 3) * 9, 46 + (index % 4) * 9))
  .join("");

function Palm({
  x,
  y,
  size = 1,
  lean = 0,
}: {
  x: number;
  y: number;
  size?: number;
  lean?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path
        d={`M-7 0Q${lean * 0.2 - 4} -120 ${lean - 4} -230L${lean + 5} -230Q${lean * 0.3 + 6} -118 9 0Z`}
      />
      <g transform={`translate(${lean} -230)`}>
        <path className="scene-palm" d={crown} />
      </g>
    </g>
  );
}

const farTowers = [
  [292, 74, 34],
  [330, 118, 28],
  [362, 92, 40],
  [406, 150, 26],
  [436, 104, 36],
  [476, 172, 30],
  [510, 126, 42],
  [556, 196, 28],
  [588, 140, 38],
  [630, 110, 32],
  [666, 86, 40],
  [710, 58, 46],
  [232, 58, 52],
  [170, 82, 34],
  [110, 60, 48],
  [40, 92, 40],
  [-10, 64, 44],
] as const;

const midTowers = [
  [310, 96, 46, "flat"],
  [360, 158, 38, "spire"],
  [402, 122, 52, "step"],
  [458, 206, 40, "round"],
  [502, 148, 48, "flat"],
  [554, 178, 42, "step"],
  [600, 118, 56, "flat"],
  [660, 84, 50, "round"],
  [246, 112, 54, "step"],
  [186, 78, 50, "flat"],
  [120, 132, 46, "spire"],
  [66, 94, 46, "flat"],
  [0, 118, 56, "round"],
] as const;

function towerPath(x: number, height: number, width: number, roof: string) {
  const top = 362 - height;
  if (roof === "spire")
    return `M${x} 362V${top}h${width / 2 - 3}V${top - 34}h6V${top}h${width / 2 - 3}V362Z`;
  if (roof === "step")
    return `M${x} 362V${top + 18}h${width * 0.18}V${top}h${width * 0.64}v18h${width * 0.18}V362Z`;
  if (roof === "round") return `M${x} 362V${top + 14}q0-14 14-14h${width - 28}q14 0 14 14V362Z`;
  return `M${x} 362V${top}h${width}V362Z`;
}

/** Strandhotels: runde Ecken, Vordächer über den Fenstern, ein senkrechter Neonstreifen. */
const hotels = [
  { x: 262, width: 92, height: 74, wall: "a", neon: "#ff5fa2" },
  { x: 358, width: 72, height: 96, wall: "b", neon: "#47e5e0" },
  { x: 434, width: 104, height: 66, wall: "c", neon: "#ffc857" },
  { x: 542, width: 78, height: 88, wall: "a", neon: "#47e5e0" },
  { x: 624, width: 96, height: 58, wall: "b", neon: "#ff5fa2" },
  { x: 166, width: 92, height: 62, wall: "c", neon: "#47e5e0" },
  { x: 84, width: 78, height: 86, wall: "b", neon: "#ffc857" },
  { x: -10, width: 90, height: 60, wall: "a", neon: "#ff5fa2" },
] as const;

function Hotel({ x, width, height, wall, neon }: (typeof hotels)[number]) {
  const top = 384 - height;
  const mid = x + width / 2;
  const floors = Math.floor((height - 24) / 16);
  return (
    <g>
      <path
        className={`scene-wall-${wall}`}
        d={`M${x} 384V${top + 9}q0-9 9-9h${width - 18}q9 0 9 9V384Z M${mid - 11} ${top + 2}v-15q0-5 5-5h12q5 0 5 5v15Z`}
      />
      <path
        className="scene-shade"
        d={`M${mid + 11} ${top}h${width / 2 - 20}q9 0 9 9V384h-${width / 2 - 11}Z`}
      />
      {Array.from({ length: floors }, (_, floor) => (
        <g key={floor} transform={`translate(0 ${top + 11 + floor * 16})`}>
          <path
            className="scene-eyebrow"
            d={`M${x + 5} -2h${width / 2 - 20}v2h-${width / 2 - 20}ZM${mid + 15} -2h${width / 2 - 20}v2h-${width / 2 - 20}Z`}
          />
          <path
            className="scene-window"
            d={`M${x + 7} 1h${width / 2 - 24}v7h-${width / 2 - 24}ZM${mid + 17} 1h${width / 2 - 24}v7h-${width / 2 - 24}Z`}
          />
        </g>
      ))}
      <path className="scene-door" d={`M${x + 8} 384v-10h${width - 16}v10Z`} />
      <g className="scene-neon" stroke={neon} fill="none" strokeWidth="2.4" strokeLinecap="round">
        <path
          d={`M${mid} ${top - 12}V${top + height - 22}M${x + 4} ${top + height - 14}h${width - 8}`}
        />
      </g>
    </g>
  );
}

function CityScene() {
  return (
    <>
      <g className="scene-far" data-layer="far">
        {farTowers.map(([x, height, width]) => (
          <path key={x} d={`M${x} 362V${362 - height}h${width}V362Z`} />
        ))}
      </g>
      <g data-layer="mid">
        <g className="scene-mid">
          {midTowers.map(([x, height, width, roof]) => (
            <path key={x} d={towerPath(x, height, width, roof)} />
          ))}
        </g>
        <g className="scene-lights">
          {midTowers.map(([x, height, width]) => (
            <path
              key={x}
              fill="url(#scene-windows)"
              d={`M${x + 5} 358V${362 - height + 22}h${width - 10}V358Z`}
            />
          ))}
        </g>
      </g>
      <g data-layer="near">
        {hotels.map((hotel) => (
          <Hotel key={hotel.x} {...hotel} />
        ))}
        <path className="scene-road" d="M-20 384H742l58 14H-20Z" />
        <path className="scene-sand" d="M-20 396H806Q760 414 640 420T330 432T-20 452Z" />
        <g className="scene-tower" transform="translate(92 -4)">
          <path
            d="M604 424l6-24M632 424l-6-24M610 412h16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
          />
          <path d="M600 402h38l-3-18h-32Z" />
          <path className="scene-tower-roof" d="M597 385h44l-9-9h-26Z" />
        </g>
      </g>
    </>
  );
}

function KeysScene() {
  const arches = Array.from({ length: 26 }, (_, index) => -20 + index * 46);
  return (
    <>
      <g className="scene-far" data-layer="far">
        <path d="M-20 362Q60 344 170 352T330 348Q420 336 520 350T760 362Z" />
        <path d="M900 362q40-14 96-10t92 4 132-6v12Z" />
      </g>
      <g className="scene-mid" data-layer="mid">
        <path d="M-20 338Q520 324 1220 340v8Q520 332 -20 346Z" />
        {arches.map((x) => (
          <path key={x} d={`M${x} 342h7v26h-7Z`} />
        ))}
      </g>
      <g data-layer="near">
        <path
          className="scene-sand"
          d="M-20 404Q90 382 250 390T470 398Q560 402 640 414T500 440T-20 460Z"
        />
        <path
          className="scene-bush"
          d="M-20 398q24-34 58-22 14-26 46-14 26-20 50 4 30-12 44 12 36-8 48 20Z"
        />
        <g>
          <path
            className="scene-stilt"
            d="M318 398v-34M346 400v-36M384 402v-38M422 404v-40M450 404v-40M470 380h96M486 380v28M516 380v30M546 380v32"
          />
          <path className="scene-wall-b" d="M308 364v-40h152v40Z" />
          <path className="scene-shade" d="M384 324h76v40h-76Z" />
          <path className="scene-roof" d="M296 326l40-32h96l40 32Z" />
          <path
            className="scene-window"
            d="M324 334h22v16h-22ZM358 334h22v16h-22ZM420 334h22v16h-22Z"
          />
          <path className="scene-door" d="M392 332h18v32h-18Z" />
          <path className="scene-eyebrow" d="M300 364h172v4H300Z" />
        </g>
        <g className="scene-boat" data-move="boat">
          <path className="scene-hull" d="M690 398h92l-16 18h-64Z" />
          <path className="scene-eyebrow" d="M712 398l8-20h26l6 20Z" />
          <path className="scene-stilt" d="M716 378v-12h32v12" />
        </g>
      </g>
    </>
  );
}

function GellhornScene() {
  return (
    <>
      <g className="scene-far" data-layer="far">
        <path d="M-20 362v-18h180v-14h90v14h140v-22h26v22h110v-10h180v12h200v16Z" />
        <path d="M610 344V236h10v108ZM640 344V214h10v130ZM596 344v-26h72v26Z" />
        <path d="M690 262a52 52 0 1 0 104 0a52 52 0 1 0-104 0Zm6 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0Z" />
        <path d="M740 262l-34 100h7l31-92 31 92h7l-34-100ZM741 214h3v96h-3ZM694 261h96v3h-96ZM707 228l3-2 67 67-3 2ZM775 226l3 2-67 67-3-2Z" />
      </g>
      <g className="scene-mid" data-layer="mid">
        <path d="M206 362V242h5v120ZM252 362V242h5v120ZM228 362V240h7v122Z" />
        <path d="M194 246v-34q0-12 12-12h51q12 0 12 12v34q-37 14-75 0ZM206 200l26-20 26 20Z" />
        <path d="M206 300l48 24v3l-48-24ZM254 300l-48 24v3l48-24Z" />
        <path d="M842 384V244h6v140ZM820 256h50v5h-50ZM1046 384V250h6v134ZM1024 262h50v5h-50Z" />
      </g>
      <path
        className="scene-wire"
        d="M822 257Q930 296 1026 263M868 257Q960 300 1072 263M868 257Q1000 210 1220 226"
      />
      <g data-layer="near">
        <path className="scene-sand" d="M-20 384H1220v76H-20Z" />
        <path className="scene-road" d="M-20 396H1220v18H-20Z" />
        <g>
          <path className="scene-wall-c" d="M296 386v-58h276v58Z" />
          <path className="scene-shade" d="M296 346h276v7H296Z" />
          <path className="scene-roof" d="M286 328l10-10h284l10 10v6H286Z" />
          {[306, 352, 398, 444, 490, 536].map((x) => (
            <g key={x}>
              <path className="scene-door" d={`M${x} 386v-28h11v28Z`} />
              <path className="scene-window" d={`M${x + 14} 358h14v13h-14Z`} />
            </g>
          ))}
          <path className="scene-stilt" d="M616 390V262M648 390V262" />
          <path className="scene-sign" d="M598 206h68v62h-68ZM622 268h34v18h-34Z" />
          <path
            className="scene-neon"
            fill="none"
            stroke="#ff5fa2"
            strokeWidth="2.6"
            strokeLinejoin="round"
            d="M602 210h60v54h-60Z"
          />
          <path
            className="scene-neon"
            fill="none"
            stroke="#47e5e0"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M607 243v-14l5 7 5-7v14M621 229h7v14h-7ZM632 229h8M636 229v14M650 229h-6v14h6M644 236h5M654 229v14h6"
          />
          <path
            className="scene-neon"
            fill="none"
            stroke="#ffc857"
            strokeWidth="2.4"
            strokeLinecap="round"
            d="M628 280h22M645 275l5 5-5 5"
          />
        </g>
        <path
          className="scene-bush"
          d="M700 396q14-22 34-14 12-20 36-8 22-14 36 8 26-6 32 14ZM40 398q18-28 44-16 16-22 44-6 22-10 34 22Z"
        />
      </g>
    </>
  );
}

/** Ein tiefer Straßenkreuzer mit offenem Dach, von der Seite. */
function Cruiser() {
  return (
    <g className="scene-car" data-move="car">
      <path className="scene-beam" d="M104 -9l74-9v24l-74-7Z" />
      <path className="scene-paint" d="M-4 -4q-2-13 12-15l20-2 16-14h22l12 15 24 2q8 2 8 14Z" />
      <path className="scene-glass" d="M33 -22l12-10h9v10ZM58 -22v-10h7l8 10Z" />
      <path className="scene-lamp" d="M101 -13h7v5h-7Z" />
      <circle cx="19" cy="-4" r="8" />
      <circle cx="82" cy="-4" r="8" />
      <circle className="scene-rim" cx="19" cy="-4" r="3.6" />
      <circle className="scene-rim" cx="82" cy="-4" r="3.6" />
    </g>
  );
}

const stars = Array.from({ length: 46 }, (_, index) => {
  const x = (index * 257) % 1200;
  const y = (index * 131) % 250;
  return `M${x} ${y}h${index % 5 === 0 ? 2.4 : 1.5}v${index % 5 === 0 ? 2.4 : 1.5}h-${index % 5 === 0 ? 2.4 : 1.5}Z`;
}).join("");

const glitter = Array.from({ length: 11 }, (_, index) => {
  const width = 46 + index * 13 + (index % 3) * 18;
  const x = 792 - width / 2 + (index % 2 ? 9 : -9);
  return `M${n(x)} ${372 + index * 13}h${width}l-${n(width * 0.12)} 3h-${n(width * 0.76)}Z`;
}).join("");

const places: Record<Gta6Chapter["region"], () => ReactNode> = {
  "vice-city": CityScene,
  "leonida-keys": KeysScene,
  "port-gellhorn": GellhornScene,
};

/**
 * Eigene Zeichnung einer Küste in Florida-Stimmung, keine Grafik aus dem Spiel.
 * Bewegt sich nur beim Ankommen und kommt dann zur Ruhe (siehe leonida-scene.css).
 */
export function LeonidaScene({
  region,
  phase,
  still = false,
}: {
  region: Gta6Chapter["region"];
  phase: ScenePhase;
  /** Schmaler Streifen ohne Ankommen-Bewegung, auf die Häuserzeile geschnitten. */
  still?: boolean;
}) {
  const Place = places[region];
  const onRoad = region !== "leonida-keys";
  return (
    <svg
      className="leonida-scene"
      data-phase={phase}
      data-region={region}
      viewBox="0 0 1200 560"
      data-still={still || undefined}
      preserveAspectRatio={still ? "xMidYMid slice" : "xMidYMin slice"}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="scene-sky" x2="0" y2="1">
          <stop className="scene-sky-1" />
          <stop className="scene-sky-2" offset=".4" />
          <stop className="scene-sky-3" offset=".78" />
          <stop className="scene-sky-4" offset="1" />
        </linearGradient>
        <linearGradient id="scene-sea" x2="0" y2="1">
          <stop className="scene-sea-1" />
          <stop className="scene-sea-2" offset="1" />
        </linearGradient>
        <linearGradient id="scene-sun" x2="0" y2="1">
          <stop className="scene-sun-1" />
          <stop className="scene-sun-2" offset="1" />
        </linearGradient>
        <radialGradient id="scene-glow">
          <stop className="scene-glow-1" />
          <stop className="scene-glow-2" offset="1" />
        </radialGradient>
        <pattern id="scene-windows" width="24" height="36" patternUnits="userSpaceOnUse">
          <path
            fill="#ffe2a0"
            d="M2 3h4v5H2ZM10 3h4v5h-4ZM18 15h4v5h-4ZM2 15h4v5H2ZM10 27h4v5h-4ZM18 27h4v5h-4Z"
          />
          <path fill="#ffe2a0" opacity=".28" d="M18 3h4v5h-4ZM10 15h4v5h-4ZM2 27h4v5H2Z" />
        </pattern>
        <clipPath id="scene-horizon">
          <path d="M0 0H1200V362H0Z" />
        </clipPath>
      </defs>
      <path fill="url(#scene-sky)" d="M0 0H1200V364H0Z" />
      <path className="scene-stars" d={stars} />
      <g clipPath="url(#scene-horizon)">
        <g className="scene-sun">
          <circle cx="792" cy="286" r="210" fill="url(#scene-glow)" />
          <circle className="scene-disc" cx="792" cy="286" r="74" fill="url(#scene-sun)" />
        </g>
      </g>
      <g className="scene-clouds">
        <path d="M600 150q18-22 46-14 22-24 52-6 34-8 42 20Z" />
        <path d="M880 98q22-26 58-14 26-22 56 0 36-4 40 18Z" />
        <path d="M250 96q16-18 40-10 22-18 44 0 28-2 30 14Z" />
      </g>
      <path
        className="scene-plane"
        data-move="plane"
        d="M0 0l30-4 9-9h5l-5 9 16-1q7 0 7 3t-7 3l-18 1-9 8h-6l5-8-20 0-6 4h-4Z"
      />
      <path fill="url(#scene-sea)" d="M0 362H1200V560H0Z" />
      <path className="scene-glitter" d={glitter} />
      <Place />
      {onRoad && (
        <g transform={region === "port-gellhorn" ? "translate(0 410)" : "translate(0 396)"}>
          <Cruiser />
        </g>
      )}
      <g className="scene-front" data-layer="front">
        <path d="M-20 560V476Q180 452 420 474T860 486T1220 458V560Z" />
        <Palm x={352} y={492} size={0.92} lean={-26} />
        <Palm x={866} y={500} size={1.28} lean={34} />
        <Palm x={1096} y={486} size={1} lean={-30} />
        <Palm x={78} y={492} size={1.2} lean={30} />
      </g>
    </svg>
  );
}
