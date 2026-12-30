import { useCallback, useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/alo-motion";
import "./exercise-figure.css";

/** Head, then shoulder–hip–knee–foot, then shoulder–elbow–hand, and a second leg where it shows. */
type Pose = readonly [head: string, body: string, arm: string, leg?: string];

const STAND: Pose = ["60 13", "60,24 60,44 60,58 60,71", "60,24 65,34 68,43"];
const CROUCH: Pose = ["75 36", "68,45 53,56 67,58 58,71", "68,45 73,58 77,70"];
const LONG: Pose = ["88 37", "77,43 51,54 34,62 15,69", "77,43 77,57 77,70"];
const JUMP: Pose = ["60 9", "60,20 60,40 60,53 60,65", "60,20 70,13 76,4"];

const FIGURES: Record<string, { poses: readonly Pose[]; seconds: number; bar?: true }> = {
  pushup: {
    seconds: 1.5,
    poses: [
      ["24 33", "33,40 62,51 85,60 108,69", "33,40 34,55 33,70"],
      ["20 55", "30,60 62,64 85,67 108,69", "30,60 45,51 33,70"],
    ],
  },
  situp: {
    seconds: 1.8,
    poses: [
      ["17 66", "28,69 62,69 79,47 97,70", "28,69 27,57 16,57"],
      ["66 25", "60,36 62,69 79,47 97,70", "60,36 70,45 79,46"],
    ],
  },
  squat: {
    seconds: 1.6,
    poses: [
      ["66 27", "61,37 49,55 66,57 57,71", "61,37 72,39 83,37"],
      ["60 11", "60,22 60,43 60,57 57,71", "60,22 64,33 68,42"],
    ],
  },
  plank: {
    seconds: 2.4,
    poses: [
      ["24 42", "34,49 64,57 86,63 108,69", "34,49 34,70 19,70"],
      ["24 40", "34,47 64,54 86,62 108,69", "34,47 34,70 19,70"],
    ],
  },
  burpee: { seconds: 2.6, poses: [JUMP, STAND, CROUCH, LONG, CROUCH] },
  planche: {
    seconds: 1.8,
    poses: [
      ["37 36", "47,42 73,39 91,38 109,37", "47,42 46,56 44,71"],
      ["37 38", "47,43 72,42 57,53 74,57", "47,43 46,57 44,71"],
    ],
  },
  front_lever: {
    seconds: 1.8,
    bar: true,
    poses: [
      ["29 43", "39,45 66,45 84,45 103,45", "39,45 49,29 59,12"],
      ["30 41", "40,44 66,46 54,33 71,31", "40,44 49,29 59,12"],
    ],
  },
  run: {
    seconds: 0.8,
    poses: [
      ["69 12", "64,24 59,43 74,49 72,65", "64,24 53,35 61,43", "59,43 50,57 33,61"],
      ["69 10", "64,22 59,41 67,55 61,70", "64,22 59,35 70,40", "59,41 60,57 44,55"],
      ["69 12", "64,24 59,43 50,57 33,61", "64,24 71,36 82,30", "59,43 74,49 72,65"],
      ["69 10", "64,22 59,41 60,57 44,55", "64,22 59,35 70,40", "59,41 67,55 61,70"],
    ],
  },
  handstand: {
    seconds: 1.8,
    poses: [
      ["67 58", "60,49 60,31 60,19 60,6", "60,49 60,60 60,71"],
      ["67 58", "60,49 61,32 73,25 62,16", "60,49 60,60 60,71"],
    ],
  },
};

export const hasFigure = (id: string) => id in FIGURES;

/** Out of the first pose, through the others and back. Twice, then the figure rests again. */
function Move({
  attribute,
  values,
  seconds,
  rounds,
}: Record<"attribute" | "values", string> & Seconds) {
  const steps = values.split(";").length - 1;
  return (
    <animate
      attributeName={attribute}
      values={values}
      dur={`${seconds}s`}
      begin="indefinite"
      repeatCount={rounds}
      calcMode="spline"
      keySplines={Array(steps).fill(".45 0 .3 1").join(";")}
    />
  );
}
type Seconds = { seconds: number; rounds: number | "indefinite" };

/**
 * A small person who shows the movement: twice when it comes into view and again under the pointer
 * or the focus of the card. With less movement it simply stands in the first pose. `moving` is for
 * something that is really going on: then it goes on for just as long.
 */
export function ExerciseFigure({ id, moving }: { id: string; moving?: boolean }) {
  const drawing = useRef<SVGSVGElement>(null);
  const until = useRef(0);
  const figure = FIGURES[id];
  const seconds = figure?.seconds ?? 0;
  const play = useCallback(() => {
    if (prefersReducedMotion() || performance.now() < until.current) return;
    until.current = moving ? Infinity : performance.now() + seconds * 2000;
    drawing.current?.querySelectorAll("animate").forEach((part) => part.beginElement?.());
  }, [seconds, moving]);

  useEffect(() => {
    const element = drawing.current;
    const card = element?.closest("[data-figure-card]");
    if (!element || !card) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        play();
      },
      { threshold: 0.6 },
    );
    seen.observe(element);
    card.addEventListener("pointerenter", play);
    card.addEventListener("focusin", play);
    return () => {
      seen.disconnect();
      card.removeEventListener("pointerenter", play);
      card.removeEventListener("focusin", play);
    };
  }, [play]);

  const rounds: Seconds["rounds"] = moving ? "indefinite" : id === "run" ? 4 : 2;
  useEffect(() => {
    const element = drawing.current;
    if (!moving || !element || prefersReducedMotion()) return;
    const parts = [...element.querySelectorAll("animate")];
    parts.forEach((part) => part.beginElement?.());
    return () => {
      parts.forEach((part) => part.endElement?.());
      until.current = 0;
    };
  }, [moving]);

  if (!figure) return null;
  const [head, body, arm, leg] = figure.poses[0];
  const time: Seconds = { seconds: figure.seconds, rounds };
  const through = (part: 0 | 1 | 2 | 3) =>
    [...figure.poses, figure.poses[0]].map((pose) => pose[part]).join(";");
  const heads = [...figure.poses, figure.poses[0]].map((pose) => pose[0].split(" "));
  const [x, y] = head.split(" ");
  return (
    <svg ref={drawing} className="alo-figure" viewBox="0 0 124 80" aria-hidden="true">
      {figure.bar ? (
        <circle className="alo-figure-ground" cx="59" cy="12" r="3.5" />
      ) : (
        <path className="alo-figure-ground" d="M6 76.5H118" />
      )}
      {leg && (
        <polyline className="alo-figure-far" points={leg}>
          <Move attribute="points" values={through(3)} {...time} />
        </polyline>
      )}
      <polyline points={body}>
        <Move attribute="points" values={through(1)} {...time} />
      </polyline>
      <polyline className="alo-figure-arm" points={arm}>
        <Move attribute="points" values={through(2)} {...time} />
      </polyline>
      <circle cx={x} cy={y} r="6.5">
        <Move attribute="cx" values={heads.map(([cx]) => cx).join(";")} {...time} />
        <Move attribute="cy" values={heads.map(([, cy]) => cy).join(";")} {...time} />
      </circle>
    </svg>
  );
}
