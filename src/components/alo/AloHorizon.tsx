import { useId, type ReactNode } from "react";
import { AloFog } from "./AloFog";
import "@/alo-horizon.css";

/** Purely decorative backdrop: a horizon in morning or night light, rising out of fog.
    Mira has the moon; a place with a picture of its own passes it as a child. */
export function AloHorizon({ children = <MoonLand /> }: { children?: ReactNode }) {
  return (
    <div className="alo-horizon" aria-hidden="true">
      <div className="alo-horizon-sky" />
      {children}
      <AloFog />
    </div>
  );
}

/** The frame every picture is drawn in: as wide as the page, standing on its lower edge. */
export function HorizonLand({ children }: { children: ReactNode }) {
  return (
    <svg
      className="alo-horizon-land"
      viewBox="0 0 1200 600"
      preserveAspectRatio="xMidYMax slice"
      focusable="false"
    >
      {children}
    </svg>
  );
}

function MoonLand() {
  const id = useId();
  return (
    <HorizonLand>
      <defs>
        <radialGradient id={`${id}halo`}>
          <stop stopColor="var(--horizon-light)" stopOpacity=".55" />
          <stop offset=".45" stopColor="var(--horizon-light)" stopOpacity=".16" />
          <stop offset="1" stopColor="var(--horizon-light)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}disc`} x2="0" y2="1">
          <stop stopColor="var(--horizon-disc)" />
          <stop offset="1" stopColor="var(--horizon-light)" />
        </linearGradient>
        {["far", "mid", "near"].map((layer) => (
          <linearGradient key={layer} id={id + layer} x2="0" y2="1">
            <stop stopColor={`var(--horizon-${layer})`} />
            <stop offset="1" stopColor="var(--horizon-ground)" />
          </linearGradient>
        ))}
      </defs>
      <g className="alo-horizon-disc">
        <circle cx="600" cy="270" r="330" fill={`url(#${id}halo)`} />
        <circle cx="600" cy="270" r="92" fill={`url(#${id}disc)`} />
      </g>
      <path
        fill={`url(#${id}far)`}
        d="M0 330C90 300 150 262 232 286S372 352 452 318S566 268 640 300S780 356 868 306S1040 246 1200 318V600H0Z"
      />
      <path
        fill={`url(#${id}mid)`}
        d="M0 372C120 392 206 330 318 352S498 424 610 388S806 336 906 372S1090 412 1200 360V600H0Z"
      />
      <path
        fill={`url(#${id}near)`}
        d="M0 452C150 410 262 424 396 462S650 500 790 454S1050 404 1200 448V600H0Z"
      />
    </HorizonLand>
  );
}
