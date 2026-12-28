import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { DartsBoard, type BoardMarker } from "@/components/DartsBoard";
import {
  applyDartsThrowAngle,
  getDartsThrowAngleDegrees,
  mapDartsPointerToBoard,
  scoreDartAt,
  type DartsBoardHit,
} from "@/lib/darts-board";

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

export function DartsThrowStage({ throws, onThrow }: Props) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<SVGSVGElement>(null);
  const pointerRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const [aim, setAim] = useState<AimPreview | null>(null);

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
    if (pointerRef.current) return;
    event.preventDefault();
    pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    setAim(null);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = pointerRef.current;
    if (!start || start.id !== event.pointerId) return;
    event.preventDefault();
    setAim(readAim(event, start));
  };

  const finishPointer = (event: ReactPointerEvent<HTMLDivElement>, shouldThrow: boolean) => {
    const start = pointerRef.current;
    if (!start || start.id !== event.pointerId) return;
    const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    const finalAim = shouldThrow && moved >= 24 ? readAim(event, start) : null;
    pointerRef.current = null;
    setAim(null);
    if (finalAim) {
      onThrow({ ...finalAim.hit, x: finalAim.point.x, y: finalAim.point.y });
    }
  };

  const angleLabel = aim
    ? `${aim.angle >= 0 ? "+" : "−"}${Math.abs(aim.angle).toFixed(1)}°`
    : "0,0°";

  return (
    <div
      ref={sceneRef}
      role="group"
      aria-label="3D-Wurfsteuerung für das Dartduell"
      className="relative mx-auto w-full max-w-[420px] select-none"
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

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-2 rounded-2xl border border-border bg-background/60 p-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">Zieh, ziele, lass los</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Zieh den Pfeil am Griff auf die Scheibe. Richtung und Winkel bestimmen den Treffer.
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
          className="relative z-30 grid h-32 w-28 cursor-grab touch-none place-items-center rounded-2xl bg-gradient-to-b from-muted/20 to-muted/70 active:cursor-grabbing"
          style={{ touchAction: "none" }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => finishPointer(event, true)}
          onPointerCancel={(event) => finishPointer(event, false)}
        >
          <div className="absolute bottom-2 left-5 right-5 h-3 rounded-full bg-black/30 blur-md" />
          <svg
            viewBox="0 0 64 160"
            className="relative h-[116px] w-[48px] drop-shadow-[0_9px_7px_rgba(0,0,0,0.45)] transition-transform duration-75 ease-out"
            style={{ transform: `rotate(${aim?.angle ?? 0}deg)`, transformOrigin: "50% 86%" }}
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
      <p className="sr-only">
        Zieh den Dart am Griff auf die Scheibe und lass los. Alternativ kannst du den Einzelwert per
        Tastatur eingeben.
      </p>
    </div>
  );
}
