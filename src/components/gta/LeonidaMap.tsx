import type { CSSProperties } from "react";
import { GTA6_REGIONS } from "@/lib/gta6-places";

const islands = [
  [330, 404, 11, 5],
  [306, 416, 12, 5],
  [276, 424, 15, 6],
  [243, 430, 12, 5],
  [212, 433, 10, 4],
  [184, 434, 8, 4],
] as const;

export function LeonidaMap({
  selected,
  counts,
  onSelect,
}: {
  selected: string | null;
  counts: Readonly<Record<string, number>>;
  onSelect: (name: string) => void;
}) {
  return (
    <div className="gta-map" role="group" aria-label="Gebiete in Leonida">
      <svg viewBox="0 0 480 470" aria-hidden="true" focusable="false">
        <defs>
          <pattern id="map-waves" width="46" height="26" patternUnits="userSpaceOnUse">
            <path className="map-wave" d="M4 9q5-5 10 0t10 0M27 21q4-4 8 0t8 0" />
          </pattern>
        </defs>
        <path fill="url(#map-waves)" d="M0 0H480V470H0Z" />
        <path
          className="map-shelf"
          d="M8 66Q90 34 190 28T336 26Q366 70 366 130T384 238Q386 306 358 354T300 402Q258 400 238 358T204 272Q184 224 180 180T128 152Q60 156 14 134Q-6 98 8 66Z"
        />
        <path
          className="map-land"
          d="M22 74Q96 46 192 40T326 38Q352 78 352 134T370 240Q372 300 346 344T300 388Q268 384 250 350T216 268Q198 220 194 172T132 138Q68 142 28 122Q10 98 22 74Z"
        />
        <path
          className="map-swamp"
          d="M222 264Q262 246 312 262T340 318Q328 356 300 374Q272 372 256 344T222 264Z"
        />
        <path className="map-hills" d="M196 74l20-28 16 20 18-30 30 40 16-20 20 26Z" />
        <path
          className="map-road"
          d="M46 104Q120 112 190 96T330 74M330 74Q340 160 350 240T330 356Q318 392 184 434M196 98Q236 140 246 190T340 262"
        />
        <path
          className="map-lake"
          d="M262 196q18-20 44-10 22 10 16 32-6 20-32 20-30-2-34-18-2-14 6-24Z"
        />
        <g className="map-land">
          {islands.map(([cx, cy, rx, ry]) => (
            <ellipse key={cx} cx={cx} cy={cy} rx={rx} ry={ry} />
          ))}
        </g>
        <path className="map-city" d="M340 226h8v-14h8v20h7v52h-7v18h-10v-26h-6Z" />
        <path
          className="map-reed"
          d="M266 330v-12M272 332v-16M278 330v-11M306 338v-13M312 340v-17M318 338v-12"
        />
        <g className="map-compass" transform="translate(436 52)">
          <path d="M0-22L6 0 0 22-6 0Z" />
          <text y="-27" textAnchor="middle">
            N
          </text>
        </g>
      </svg>
      {GTA6_REGIONS.map(({ slug, name, x, y }) => (
        <button
          key={slug}
          type="button"
          aria-pressed={selected === slug}
          style={{ "--x": `${(x / 480) * 100}%`, "--y": `${(y / 470) * 100}%` } as CSSProperties}
          onClick={() => onSelect(name)}
        >
          <i aria-hidden="true" data-count={counts[slug] || undefined}>
            {counts[slug] || null}
          </i>
          <span>{name}</span>
          {counts[slug] > 0 && (
            <span className="sr-only">
              {counts[slug] === 1
                ? ", 1 eigene Markierung"
                : `, ${counts[slug]} eigene Markierungen`}
            </span>
          )}
        </button>
      ))}
      <p>Eigene Skizze, nicht maßstabsgetreu</p>
    </div>
  );
}
