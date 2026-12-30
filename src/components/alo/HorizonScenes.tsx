import { useId } from "react";
import { HorizonLand } from "./AloHorizon";

/** Mira's agent: a summit with a way up to it, because a task has a goal. */
export function PeakLand() {
  const id = useId();
  return (
    <HorizonLand>
      <defs>
        <radialGradient id={`${id}glow`}>
          <stop stopColor="var(--horizon-light)" stopOpacity=".6" />
          <stop offset=".5" stopColor="var(--horizon-light)" stopOpacity=".16" />
          <stop offset="1" stopColor="var(--horizon-light)" stopOpacity="0" />
        </radialGradient>
        {["far", "mid", "near", "lit", "shade"].map((layer) => (
          <linearGradient key={layer} id={id + layer} x2="0" y2="1">
            <stop stopColor={`var(--horizon-${layer})`} />
            <stop offset="1" stopColor="var(--horizon-ground)" />
          </linearGradient>
        ))}
      </defs>
      <path className="alo-horizon-stars" d={STARS} />
      <path
        fill={`url(#${id}far)`}
        d="M0 420L70 352 118 380 196 300 262 366 330 318 392 384 470 340 560 410 668 352 742 400 838 322 902 372 984 296 1052 362 1118 326 1200 396V600H0Z"
      />
      <g className="alo-horizon-disc">
        <circle cx="600" cy="250" r="330" fill={`url(#${id}glow)`} />
        <path
          fill={`url(#${id}lit)`}
          d="M600 178L574 212 558 226 540 244 512 292 488 310 452 370 424 390 380 458 330 510 250 600H640L632 540 610 470 626 410 598 352 612 310 590 262 606 226Z"
        />
        <path
          fill={`url(#${id}shade)`}
          d="M600 178L606 226 590 262 612 310 598 352 626 410 610 470 632 540 640 600H970L900 536 846 462 800 420 752 348 724 330 690 272 668 260 640 216 622 204Z"
        />
        <path
          fill="var(--horizon-disc)"
          d="M600 178L574 212 558 226 540 244 512 292 532 296 541 328 556 300 572 344 588 308 598 352 612 310 590 262 606 226Z"
        />
        <path
          fill="var(--horizon-snow)"
          d="M600 178L606 226 590 262 612 310 598 352 616 318 630 346 642 302 662 324 666 288 690 272 668 260 640 216 622 204Z"
        />
        <path
          className="alo-horizon-way"
          d="M470 560C540 520 440 478 506 446S586 420 540 384 586 350 574 300 604 250 600 186"
        />
        <path stroke="var(--horizon-disc)" strokeWidth="3" strokeLinecap="round" d="M600 180V136" />
        <path fill="var(--primary)" d="M602 136L640 148 602 162Z" />
      </g>
      <path
        fill={`url(#${id}mid)`}
        d="M0 470L88 408 150 440 244 372 320 446 404 412 476 470 566 432 652 482 744 424 836 470 936 392 1010 444 1096 402 1200 462V600H0Z"
      />
      <path
        fill={`url(#${id}near)`}
        d="M0 520L110 472 208 512 318 468 430 526 548 492 660 536 782 484 896 526 1010 474 1112 512 1200 486V600H0Z"
      />
    </HorizonLand>
  );
}

/** Alo Code: a town at night, where the light is still on behind many windows. */
export function CityLand() {
  const id = useId();
  return (
    <HorizonLand>
      <defs>
        <radialGradient id={`${id}glow`}>
          <stop stopColor="var(--horizon-lamp)" stopOpacity=".5" />
          <stop offset="1" stopColor="var(--horizon-lamp)" stopOpacity="0" />
        </radialGradient>
        {["far", "mid", "near"].map((layer) => (
          <linearGradient key={layer} id={id + layer} x2="0" y2="1">
            <stop stopColor={`var(--horizon-${layer})`} />
            <stop offset="1" stopColor="var(--horizon-ground)" />
          </linearGradient>
        ))}
      </defs>
      <path className="alo-horizon-stars" d={STARS} />
      <ellipse cx="600" cy="560" rx="760" ry="260" fill={`url(#${id}glow)`} />
      <path fill={`url(#${id}far)`} d={FAR.walls} />
      <path fill="var(--horizon-lamp)" opacity=".4" d={FAR.lights} />
      <g className="alo-horizon-disc">
        <path
          fill={`url(#${id}mid)`}
          d="M597 130H603L605 232C626 236 640 250 640 266 640 282 628 294 610 298L618 600H582L590 298C572 294 560 282 560 266 560 250 574 236 595 232Z"
        />
        <path fill="var(--horizon-lamp)" d="M566 262H634V270H566Z" />
        <circle cx="600" cy="128" r="5" fill="var(--horizon-beacon)" />
      </g>
      <path fill={`url(#${id}mid)`} d={MID.walls} />
      <path fill="var(--horizon-lamp)" opacity=".85" d={MID.lights} />
      <path fill={`url(#${id}near)`} d={NEAR.walls} />
      <path fill="var(--horizon-lamp)" d={NEAR.lights} />
    </HorizonLand>
  );
}

/** Dots of light at fixed places, as one path: a short line with a round end. */
const STARS = [
  [352, 40, 448, 96, 520, 22, 586, 74, 668, 34, 742, 88, 812, 18, 866, 66, 398, 150, 792, 148],
  [60, 60, 150, 128, 236, 30, 300, 104, 930, 118, 1002, 44, 1088, 96, 1150, 26, 1180, 150, 24, 168],
]
  .flat()
  .reduce((path, value, at) => path + (at % 2 ? ` ${value}h.1` : `M${value}`), "");

/** A row of houses, always the same one: each is `[left, width, top]`. */
function town(houses: ReadonlyArray<readonly [number, number, number]>, step: number) {
  let walls = "";
  let lights = "";
  const pane = step * 0.42;
  houses.forEach(([left, width, top], house) => {
    walls += `M${left} ${top}h${width}V600h${-width}Z`;
    const columns = Math.floor((width - step * 0.6) / step);
    const edge = left + (width - columns * step + step - pane) / 2;
    for (let row = 0; top + step * (row + 1) < 590; row++)
      for (let column = 0; column < columns; column++)
        // Looks scattered, but is the same on every visit.
        if ((house * 5 + row * 7 + column * 11 + row * column * 3) % 8 < 3)
          lights += `M${edge + column * step} ${top + step * (row + 0.7)}h${pane}v${pane * 1.3}h${-pane}Z`;
  });
  return { walls, lights };
}

const FAR = town(
  // prettier-ignore
  [[0,70,300],[78,54,250],[140,80,330],[226,48,280],[282,70,350],[360,56,372],[424,72,346],[504,52,384],[566,76,360],[650,54,378],[712,70,340],[790,50,366],[848,66,296],[922,52,244],[982,78,318],[1068,56,262],[1132,68,308]],
  15,
);
const MID = town(
  // prettier-ignore
  [[-10,92,380],[90,64,322],[162,86,410],[256,70,366],[334,92,436],[434,60,404],[502,88,448],[598,66,416],[672,94,440],[774,62,396],[844,88,424],[940,68,340],[1016,90,400],[1114,96,360]],
  19,
);
const NEAR = town(
  // prettier-ignore
  [[-20,130,486],[116,96,450],[218,120,506],[344,90,474],[440,128,514],[574,100,490],[680,122,518],[808,92,470],[906,126,500],[1038,98,456],[1142,80,492]],
  24,
);
