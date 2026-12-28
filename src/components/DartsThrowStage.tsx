import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { DartsBoard, type BoardMarker } from "@/components/DartsBoard";
import {
  applyDartsThrowAngle,
  getDartsThrowAngleDegrees,
  mapDartsPointerToBoard,
  scoreDartAt,
  type DartsBoardHit,
} from "@/lib/darts-board";
import {
  getDartsThrowerArmRotation,
  getDartsThrowerOffsetPx,
  getDartsThrowerStanceLabel,
  shiftDartsThrowerStance,
} from "@/lib/darts-thrower";
import "./darts-throw-stage.css";

type Props = {
  throws: readonly BoardMarker[];
  onThrow: (dart: DartsBoardHit & { x: number; y: number }) => void;
};

type ScenePoint = { x: number; y: number };
type AimPreview = {
  point: ScenePoint;
  hit: DartsBoardHit;
  angle: number;
  lineStart: ScenePoint;
  lineEnd: ScenePoint;
  sceneWidth: number;
  sceneHeight: number;
};
type ActivePointer = { id: number; x: number; y: number; origin: ScenePoint };

export function DartsThrowStage({ throws, onThrow }: Props) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<SVGSVGElement>(null);
  const handRef = useRef<HTMLButtonElement>(null);
  const pointerRef = useRef<ActivePointer | null>(null);
  const throwTimerRef = useRef<number | null>(null);
  const [aim, setAim] = useState<AimPreview | null>(null);
  const [stance, setStance] = useState(0);
  const [throwing, setThrowing] = useState(false);

  useEffect(
    () => () => {
      if (throwTimerRef.current) window.clearTimeout(throwTimerRef.current);
    },
    [],
  );

  const readAim = (
    event: ReactPointerEvent<HTMLDivElement>,
    origin: ScenePoint,
  ): AimPreview | null => {
    const board = boardRef.current?.getBoundingClientRect();
    const scene = sceneRef.current?.getBoundingClientRect();
    if (!board || !scene || scene.width <= 0 || scene.height <= 0) return null;
    const rawPoint = mapDartsPointerToBoard(event.clientX, event.clientY, board);
    if (!rawPoint) return null;
    const angle = getDartsThrowAngleDegrees(origin, { x: event.clientX, y: event.clientY });
    const point = applyDartsThrowAngle(rawPoint, angle);
    return {
      point,
      hit: scoreDartAt(point.x, point.y),
      angle,
      lineStart: { x: origin.x - scene.left, y: origin.y - scene.top },
      lineEnd: { x: event.clientX - scene.left, y: event.clientY - scene.top },
      sceneWidth: scene.width,
      sceneHeight: scene.height,
    };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (pointerRef.current || throwing) return;
    if (!(event.target instanceof Element) || !event.target.closest("[data-throw-handle]")) return;
    const hand = handRef.current?.getBoundingClientRect();
    if (!hand) return;
    event.preventDefault();
    const origin = { x: hand.left + hand.width / 2, y: hand.top + hand.height / 2 };
    pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, origin };
    event.currentTarget.setPointerCapture(event.pointerId);
    setAim(null);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = pointerRef.current;
    if (!start || start.id !== event.pointerId) return;
    event.preventDefault();
    setAim(readAim(event, start.origin));
  };

  const finishPointer = (event: ReactPointerEvent<HTMLDivElement>, shouldThrow: boolean) => {
    const start = pointerRef.current;
    if (!start || start.id !== event.pointerId) return;
    const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    const finalAim = shouldThrow && moved >= 24 ? readAim(event, start.origin) : null;
    pointerRef.current = null;
    if (!finalAim) {
      setAim(null);
      return;
    }

    setAim(finalAim);
    setThrowing(true);
    throwTimerRef.current = window.setTimeout(() => {
      onThrow({ ...finalAim.hit, x: finalAim.point.x, y: finalAim.point.y });
      setAim(null);
      setThrowing(false);
      throwTimerRef.current = null;
    }, 380);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") {
      event.preventDefault();
      if (!throwing) setStance((current) => shiftDartsThrowerStance(current, -1));
    } else if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") {
      event.preventDefault();
      if (!throwing) setStance((current) => shiftDartsThrowerStance(current, 1));
    }
  };

  const offset = getDartsThrowerOffsetPx(stance);
  const armRotation = getDartsThrowerArmRotation(aim?.angle ?? 0);
  const angleLabel = aim
    ? `${aim.angle >= 0 ? "+" : "−"}${Math.abs(aim.angle).toFixed(1)}°`
    : "0,0°";

  return (
    <div
      ref={sceneRef}
      role="group"
      aria-label="3D-Wurfsteuerung für das Dartduell"
      aria-describedby="darts-thrower-help"
      tabIndex={0}
      className="relative mx-auto w-full max-w-[420px] select-none outline-none focus-visible:rounded-2xl focus-visible:ring-2 focus-visible:ring-primary"
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => finishPointer(event, true)}
      onPointerCancel={(event) => finishPointer(event, false)}
    >
      <div className="relative [perspective:1100px]">
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full border-[5px] border-[#443225] bg-gradient-to-b from-[#8c6240] via-[#60432e] to-[#33251d] shadow-[0_22px_25px_rgba(0,0,0,0.45)]"
          style={{
            transform: "rotateX(13deg) translateY(12px) translateZ(-16px)",
            transformStyle: "preserve-3d",
          }}
        />
        <DartsBoard
          svgRef={boardRef}
          throws={throws}
          aim={aim ? { x: aim.point.x, y: aim.point.y, label: aim.hit.label } : undefined}
          className="relative z-10 mx-auto block aspect-square w-full max-w-[420px] select-none rounded-full drop-shadow-xl"
          style={{ transform: "translateZ(16px)" }}
        />
      </div>

      {aim && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
          viewBox={`0 0 ${aim.sceneWidth} ${aim.sceneHeight}`}
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="darts-aim-line" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#facc15" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#facc15" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <line
            x1={aim.lineStart.x}
            y1={aim.lineStart.y}
            x2={aim.lineEnd.x}
            y2={aim.lineEnd.y}
            stroke="url(#darts-aim-line)"
            strokeDasharray="5 5"
            strokeLinecap="round"
            strokeWidth="2"
          />
        </svg>
      )}

      <div
        className="darts-thrower-lane relative mt-1 h-[190px] overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-b from-background/15 via-muted/25 to-background/60"
        aria-label={`Wurfposition: ${getDartsThrowerStanceLabel(stance)}`}
      >
        <div aria-hidden="true" className="darts-thrower-floor" />
        <div
          aria-hidden="true"
          className={`darts-thrower-avatar${throwing ? " darts-thrower-avatar--throwing" : ""}`}
          style={{ left: `calc(50% + ${offset}px)` }}
        >
          <svg viewBox="0 0 160 168" className="h-full w-full overflow-visible">
            <defs>
              <linearGradient id="thrower-jacket" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#183d3a" />
                <stop offset="48%" stopColor="#347a6e" />
                <stop offset="100%" stopColor="#173c39" />
              </linearGradient>
              <linearGradient id="thrower-face" x1="0" y1="0" x2="0.9" y2="1">
                <stop offset="0%" stopColor="#f2c7a3" />
                <stop offset="100%" stopColor="#b87958" />
              </linearGradient>
              <linearGradient id="thrower-pants" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#202c39" />
                <stop offset="55%" stopColor="#3d4c5d" />
                <stop offset="100%" stopColor="#1c2733" />
              </linearGradient>
            </defs>
            <ellipse cx="80" cy="154" rx="44" ry="8" fill="#000" opacity="0.28" />
            <path d="m63 111-7 37 13 2 13-35z" fill="url(#thrower-pants)" />
            <path d="m83 113 5 35 13 1 1-41z" fill="#293747" />
            <path
              d="M53 147q7-5 16 2l4 7q-13 4-23-1zM88 147q8-4 14 2l8 7q-11 5-22-1z"
              fill="#151c24"
            />
            <path
              d="m59 60 12-7 20 4 12 12-6 43-36 4-10-39z"
              fill="url(#thrower-jacket)"
              stroke="#172d2e"
              strokeWidth="2"
            />
            <path d="m73 57 8 7-4 42-8-1z" fill="#d8eee0" opacity="0.82" />
            <path d="m67 55 13-6 13 8-7 12-13-1z" fill="#e7f2ec" />
            <path d="M69 48h20v12H69z" fill="#b87958" />
            <ellipse
              cx="79"
              cy="34"
              rx="19"
              ry="22"
              fill="url(#thrower-face)"
              stroke="#744b39"
              strokeWidth="1.4"
            />
            <path d="M60 32q1-25 21-24 20 2 19 25l-8-9-7-8q-9 10-25 11z" fill="#302821" />
            <path
              d="M71 37q3-2 6 0m8 0q3-2 6 0"
              fill="none"
              stroke="#382a25"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M76 46q4 3 8 0"
              fill="none"
              stroke="#7f4739"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path d="M63 67 54 84l10 9 11-18" fill="#b87958" stroke="#804f3a" strokeWidth="2" />
            <path
              d="M98 68q9-7 15-12"
              fill="none"
              stroke="#163b38"
              strokeWidth="14"
              strokeLinecap="round"
            />
            <g
              className="darts-thrower-arm"
              style={{ transform: `rotate(${throwing ? armRotation + 18 : armRotation}deg)` }}
            >
              <path
                d="M94 66q11-10 21-13"
                fill="none"
                stroke="#24544e"
                strokeWidth="15"
                strokeLinecap="round"
              />
              <path
                d="M108 56 124 48"
                fill="none"
                stroke="#d8a17d"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <path
                d="M120 47q7-5 12 1l-2 9q-6 3-11-2z"
                fill="#edbd98"
                stroke="#986349"
                strokeWidth="1"
              />
            </g>
            <path d="m91 73 8 1-5 22-8-2z" fill="#b7eee1" opacity="0.75" />
          </svg>
        </div>

        <button
          ref={handRef}
          type="button"
          data-throw-handle
          aria-label="Wurfhand greifen und den Dart zur Scheibe ziehen"
          aria-describedby="darts-thrower-help"
          className="darts-thrower-hand absolute z-30 grid h-11 w-11 -translate-x-1/2 place-items-center rounded-full border-2 border-[#f5d7bb] bg-gradient-to-br from-[#ffe2c8] via-[#d99c77] to-[#8e5b41] shadow-[0_5px_10px_rgba(0,0,0,0.48)] outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          style={{ left: `calc(50% + ${offset + 49}px)`, top: "28px", touchAction: "none" }}
        >
          <svg
            viewBox="0 0 48 48"
            aria-hidden="true"
            className="h-7 w-7 -rotate-[27deg] drop-shadow"
          >
            <path d="M23 5 27 21l-3 3h-3l-3-3z" fill="#e8edf0" stroke="#525e66" strokeWidth="1" />
            <path
              d="M20 22h7v4h-7zM20 26h7v11h-7z"
              fill="#717e87"
              stroke="#35424a"
              strokeWidth="1"
            />
            <path
              d="m20 37-8 8q7-1 11-5 4 4 11 5l-8-8z"
              fill="#49a18d"
              stroke="#174e44"
              strokeWidth="1"
            />
            <path d="M22 8 24 22" stroke="white" strokeWidth="1" opacity="0.85" />
          </svg>
        </button>

        <div className="pointer-events-none absolute inset-x-0 bottom-2 z-20 flex justify-center">
          <span className="rounded-full border border-border/70 bg-background/80 px-3 py-1 text-[11px] font-semibold text-muted-foreground shadow-sm">
            {getDartsThrowerStanceLabel(stance)} · 3D-Werfer
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-2 rounded-2xl border border-border bg-background/60 p-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">Steuere den Werfer, ziele, lass los</p>
          <p id="darts-thrower-help" className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Verschiebe deine Standposition mit den Pfeiltasten oder den Tasten unten. Zieh den Dart
            an der Wurfhand zur Scheibe.
          </p>
          {aim && (
            <div className="mt-2 rounded-xl bg-primary/10 px-3 py-2">
              <p className="text-sm font-bold text-primary">{aim.hit.label}</p>
              <p className="text-xs text-muted-foreground">Wurfwinkel {angleLabel}</p>
            </div>
          )}
        </div>

        <div
          aria-hidden="true"
          className="grid h-32 w-28 place-items-center rounded-2xl bg-gradient-to-b from-muted/20 to-muted/70"
        >
          <svg
            viewBox="0 0 64 160"
            className="h-[116px] w-[48px] drop-shadow-[0_9px_7px_rgba(0,0,0,0.45)]"
          >
            <defs>
              <linearGradient id="darts-steel" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#66727b" />
                <stop offset="22%" stopColor="#f8fafc" />
                <stop offset="47%" stopColor="#8d99a1" />
                <stop offset="70%" stopColor="#eef2f4" />
                <stop offset="100%" stopColor="#505b64" />
              </linearGradient>
              <linearGradient id="darts-flight" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#74d4bd" />
                <stop offset="52%" stopColor="#247b69" />
                <stop offset="100%" stopColor="#16463e" />
              </linearGradient>
            </defs>
            <path
              d="M32 5 38 31 35 37h-6l-3-6z"
              fill="url(#darts-steel)"
              stroke="#e5e7eb"
              strokeWidth="1"
            />
            <path d="M30 31h4v6h-4z" fill="#6f7b83" />
            <path
              d="M27 37h10l3 5v34l-4 8h-8l-4-8V42z"
              fill="url(#darts-steel)"
              stroke="#3f4a52"
              strokeWidth="1"
            />
            <path d="M27 48h13M26 57h14M26 67h14" stroke="#53616a" strokeWidth="2" opacity="0.8" />
            <path d="M30 84h4v27h-4z" fill="url(#darts-steel)" stroke="#53616a" strokeWidth="0.8" />
            <path
              d="M30 108 7 150q17-3 25-19 8 16 25 19l-23-42z"
              fill="url(#darts-flight)"
              stroke="#16463e"
              strokeWidth="1.4"
            />
            <path
              d="M32 112v26M16 137l12-17M48 137l-12-17"
              fill="none"
              stroke="#b9f2e4"
              strokeWidth="1.5"
              opacity="0.75"
            />
            <path d="M32 8 34 31" stroke="#fff" strokeWidth="1.2" opacity="0.85" />
          </svg>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-border bg-background/45 p-3">
        <button
          type="button"
          aria-label="Wurfposition nach links verschieben"
          disabled={throwing || stance <= -1}
          onClick={() => setStance((current) => shiftDartsThrowerStance(current, -1))}
          className="min-h-11 min-w-14 rounded-xl border border-border bg-card px-4 text-xl font-bold transition hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
        >
          ←
        </button>
        <p className="text-center text-xs text-muted-foreground" aria-live="polite">
          Standposition:{" "}
          <span className="font-semibold text-foreground">
            {getDartsThrowerStanceLabel(stance)}
          </span>
          <br />
          Tastatur: ← / → oder A / D
        </p>
        <button
          type="button"
          aria-label="Wurfposition nach rechts verschieben"
          disabled={throwing || stance >= 1}
          onClick={() => setStance((current) => shiftDartsThrowerStance(current, 1))}
          className="min-h-11 min-w-14 rounded-xl border border-border bg-card px-4 text-xl font-bold transition hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
        >
          →
        </button>
      </div>

      <p className="sr-only">
        Zieh den Dart an der Wurfhand auf die Scheibe und lass los. Alternativ kannst du den
        Einzelwert per Tastatur eingeben.
      </p>
    </div>
  );
}
