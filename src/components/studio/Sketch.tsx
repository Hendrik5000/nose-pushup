import {
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type RefObject,
} from "react";
import { Eraser, Trash2, Undo2 } from "lucide-react";
import { SKETCH } from "@/lib/studio";

const PENS = [
  ["Weiß", "#ffffff"],
  ["Blau", "#7cc7ff"],
  ["Grün", "#7ee0a0"],
  ["Gelb", "#ffd75e"],
  ["Rot", "#ff8a80"],
] as const;
const STEPS = 12;
const { width: W, height: H } = SKETCH;

/** A drawing in pen, with a way back for every stroke. `onDrawn` tells whether anything is on it. */
export function Sketch({
  canvas,
  resetHistory,
  onDrawn,
}: {
  canvas: RefObject<HTMLCanvasElement | null>;
  resetHistory: RefObject<(() => void) | null>;
  onDrawn: (drawn: boolean) => void;
}) {
  const last = useRef<[number, number] | null>(null),
    cursor = useRef([W / 2, H / 2]),
    before = useRef<ImageData[]>([]);
  const [down, setDown] = useState(false),
    [steps, count] = useState(0),
    [color, pick] = useState<string>(PENS[0][1]),
    [erasing, erase] = useState(false);
  // A new or loaded entry must never restore pixels from another drawing.
  useImperativeHandle(
    resetHistory,
    () => () => {
      before.current = [];
      last.current = null;
      cursor.current = [W / 2, H / 2];
      count(0);
      setDown(false);
    },
    [],
  );
  const context = () => canvas.current!.getContext("2d")!;
  const keep = () => {
    before.current = [...before.current, context().getImageData(0, 0, W, H)].slice(-STEPS);
    count(before.current.length);
    onDrawn(true);
  };
  const draw = (x: number, y: number) => {
    const ctx = context();
    ctx.save();
    ctx.globalCompositeOperation = erasing ? "destination-out" : "source-over";
    ctx.strokeStyle = color;
    ctx.lineWidth = erasing ? 44 : 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(...(last.current ?? ([x - 1, y] as [number, number])));
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.restore();
    last.current = [x, y];
    cursor.current = [x, y];
  };
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    draw(
      Math.round(((e.clientX - rect.left) * W) / rect.width),
      Math.round(((e.clientY - rect.top) * H) / rect.height),
    );
  }
  return (
    <div className="studio-sketch">
      <canvas
        ref={canvas}
        width={W}
        height={H}
        tabIndex={0}
        aria-label="Skizze"
        aria-describedby="studio-sketch-keys"
        style={{ background: SKETCH.paper }}
        onPointerDown={(e) => {
          last.current = null;
          e.currentTarget.setPointerCapture(e.pointerId);
          keep();
          point(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
        }}
        onLostPointerCapture={() => {
          last.current = null;
        }}
        onKeyDown={(e) => {
          if (e.key === " ") {
            e.preventDefault();
            last.current = null;
            if (!down) keep();
            setDown(!down);
            return;
          }
          if (!e.key.startsWith("Arrow")) return;
          e.preventDefault();
          const step = (plus: string, minus: string) =>
            e.key === plus ? 10 : e.key === minus ? -10 : 0;
          const x = Math.min(W, Math.max(0, cursor.current[0] + step("ArrowRight", "ArrowLeft"))),
            y = Math.min(H, Math.max(0, cursor.current[1] + step("ArrowDown", "ArrowUp")));
          if (down) draw(x, y);
          else cursor.current = [x, y];
        }}
      />
      <div className="studio-pens" role="group" aria-label="Stift">
        {PENS.map(([name, value]) => (
          <button
            key={value}
            type="button"
            aria-label={name}
            aria-pressed={!erasing && color === value}
            style={{ "--pen": value } as CSSProperties}
            onClick={() => {
              pick(value);
              erase(false);
            }}
          />
        ))}
        <button
          type="button"
          aria-label="Radierer"
          aria-pressed={erasing}
          onClick={() => erase(true)}
        >
          <Eraser aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Letzten Strich zurücknehmen"
          disabled={!steps}
          onClick={() => {
            const image = before.current.pop();
            if (image) context().putImageData(image, 0, 0);
            count(before.current.length);
          }}
        >
          <Undo2 aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Zeichnung leeren"
          onClick={() => {
            keep();
            context().clearRect(0, 0, W, H);
          }}
        >
          <Trash2 aria-hidden="true" />
        </button>
      </div>
      <p className="tool-note" id="studio-sketch-keys">
        Mit der Tastatur: Leertaste setzt den Stift auf oder hebt ihn ab, Pfeile bewegen ihn.
      </p>
      <output className="sr-only">{down ? "Stift aufgesetzt" : "Stift abgehoben"}</output>
    </div>
  );
}
