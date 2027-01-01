import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  ImagePlus,
  QrCode,
  RotateCcw,
  RotateCw,
  ScanLine,
  X,
} from "lucide-react";
import { Choice } from "@/components/tools/ToolKit";
import { CompareSlider } from "@/components/alo/CompareSlider";
import { applyTone, checkScope, cropTo, download, PLAIN_TONE, type Tone } from "@/lib/studio";
import { formatStudioText, studioTextStats, STUDIO_TEXT_FORMATS } from "@/lib/studio-text";
import {
  bitmap,
  canvasBlob,
  composePdf,
  inspectPdf,
  makeQr,
  decodeImage,
  type Sheet,
} from "@/lib/studio-media";
import { Connection } from "./Connection";
import type { Panel } from "./Studio";
import { FilePick } from "./StudioParts";

const PICTURES = "image/png,image/jpeg,image/webp";
export function Media(p: Panel) {
  switch (p.tool) {
    case "check":
      return <Connection {...p} />;
    case "pdf":
      return <Pdf {...p} />;
    case "image":
      return <ImageEditor {...p} />;
    case "qr":
      return <Codes {...p} />;
    default:
      return <CleanText {...p} />;
  }
}
function Pdf(p: Panel) {
  const [pages, set] = useState<Sheet[]>([]);
  function move(i: number, d: number) {
    const next = pages.slice();
    next.splice(i + d, 0, ...next.splice(i, 1));
    set(next);
  }
  function add(files: File[]) {
    void p.run(async () => {
      const next = pages.slice();
      const all = new Set([...pages.map((x) => x.file), ...files]);
      if ([...all].reduce((n, f) => n + f.size, 0) > 50000000)
        throw Error("Maximal 50 MB insgesamt.");
      for (const file of files) {
        next.push(...(await inspectPdf(file)));
        if (next.length > 300) throw Error("Maximal 300 Seiten.");
      }
      set(next);
    });
  }
  return (
    <>
      <FilePick
        label={pages.length ? "Weitere PDFs" : "PDFs auswählen"}
        hint="Mehrere auf einmal, bis 300 Seiten"
        accept="application/pdf"
        multiple
        disabled={p.busy}
        onFiles={add}
      />
      {pages.length > 0 && (
        <div className="studio-pages">
          {pages.map(({ file, page, turns, key }, i) => (
            <article key={key} aria-label={"Seite " + (i + 1)}>
              <span
                className="studio-sheet"
                style={{ "--turns": turns } as CSSProperties}
                aria-hidden="true"
              >
                <i>{i + 1}</i>
              </span>
              <div>
                <h2>{file.name}</h2>
                <p>
                  Seite {page + 1}
                  {turns % 4 > 0 && ` · ${(turns % 4) * 90}° gedreht`}
                </p>
              </div>
              <div className="studio-buttons">
                <button
                  type="button"
                  aria-label="Nach oben"
                  disabled={p.busy || !i}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Nach unten"
                  disabled={p.busy || i === pages.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="90° drehen"
                  disabled={p.busy}
                  onClick={() =>
                    set(pages.map((s, j) => (i === j ? { ...s, turns: s.turns + 1 } : s)))
                  }
                >
                  <RotateCw aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Entfernen"
                  disabled={p.busy}
                  onClick={() => set(pages.filter((s) => s.key !== key))}
                >
                  <X aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {pages.length > 0 && (
        <button
          type="button"
          className="tool-main"
          disabled={p.busy}
          onClick={() =>
            void p.run(async () => {
              const blob = await composePdf(pages);
              checkScope(p);
              download(blob, "Alo-Dokument.pdf");
            }, "PDF ist fertig.")
          }
        >
          <Download aria-hidden="true" /> PDF herunterladen ({pages.length})
        </button>
      )}
      <p className="tool-note">
        Bleibt auf deinem Gerät. Ausfüllbare Felder und Unterschriften können beim Zusammenfügen
        verloren gehen.
      </p>
    </>
  );
}
const SHAPES = [
  ["Ganzes Bild", 0],
  ["Quadrat", 1],
  ["Breit 16:9", 16 / 9],
  ["Hoch 9:16", 9 / 16],
] as const;
const TONES = [
  ["light", "Helligkeit"],
  ["contrast", "Kontrast"],
  ["colour", "Farbe"],
] as const;
function paint(
  canvas: HTMLCanvasElement,
  img: ImageBitmap,
  [x, y, w, h]: number[],
  width: number,
  format: string,
  tone: Tone,
) {
  canvas.width = width;
  canvas.height = Math.max(1, Math.round((width * h) / w));
  const ctx = canvas.getContext("2d")!;
  if (format === "jpeg") {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, width, canvas.height);
  }
  ctx.drawImage(img, x, y, w, h, 0, 0, width, canvas.height);
  if (!Object.values(tone).some(Boolean)) return;
  const all = ctx.getImageData(0, 0, width, canvas.height);
  applyTone(all.data, tone);
  ctx.putImageData(all, 0, 0);
}
function ImageEditor(p: Panel) {
  const [img, set] = useState<ImageBitmap>(),
    [format, choose] = useState<"png" | "jpeg" | "webp">("png");
  const [box, change] = useState([0, 0, 1, 1, 1]);
  const [tone, mix] = useState(PLAIN_TONE);
  const preview = useRef<HTMLCanvasElement>(null);
  const original = useRef<HTMLCanvasElement>(null);
  const [x, y, w, h, size] = box;
  const changed = Object.values(tone).some(Boolean);
  const valid =
    !!img &&
    box.every(Number.isInteger) &&
    x >= 0 &&
    y >= 0 &&
    w > 0 &&
    h > 0 &&
    x + w <= img.width &&
    y + h <= img.height &&
    size > 0 &&
    size <= Math.min(w, 8192) &&
    (size * h) / w <= 8192;
  useEffect(() => () => img?.close(), [img]);
  useEffect(() => {
    if (!valid || !img) return;
    // What is shown stays small, so the sliders answer at once; saving draws the full size.
    const shown = Math.min(size, 1000);
    if (preview.current) paint(preview.current, img, box, shown, format, tone);
    if (changed && original.current) paint(original.current, img, box, shown, format, PLAIN_TONE);
  }, [img, box, size, format, valid, tone, changed]);
  const crop = (ratio: number, picture: ImageBitmap) => {
    const [left, top, width, height] = cropTo(ratio, picture.width, picture.height);
    change([left, top, width, height, Math.min(width, 4096)]);
  };
  const field = (label: string, i: number) => (
    <label className="tool-field" key={label}>
      {label} (px)
      <input
        type="number"
        min={i < 2 ? 0 : 1}
        value={Number.isFinite(box[i]) ? box[i] : ""}
        onChange={(e) => {
          const b = box.slice();
          b[i] = e.target.valueAsNumber;
          if (i === 2 && b[i] > 0) b[4] = Math.min(b[i], b[4]);
          change(b);
        }}
      />
    </label>
  );
  return (
    <>
      <FilePick
        label={img ? "Anderes Bild" : "Bild auswählen"}
        hint="PNG, JPEG oder WebP bis 20 MB"
        icon={ImagePlus}
        accept={PICTURES}
        disabled={p.busy}
        onFiles={([file]) =>
          void p.run(async () => {
            const image = await bitmap(file);
            set(image);
            mix(PLAIN_TONE);
            crop(0, image);
          })
        }
      />
      {img && (
        <>
          {valid && changed ? (
            <CompareSlider
              before={<canvas ref={original} />}
              after={<canvas ref={preview} aria-label="Vorschau des Ausschnitts" />}
            />
          ) : (
            <canvas
              className="studio-picture"
              hidden={!valid}
              ref={preview}
              aria-label="Vorschau des Ausschnitts"
            />
          )}
          {!valid && (
            <p role="alert">
              Ausschnitt innerhalb des Originals wählen. Ausgabe höchstens 8192 px je Seite.
            </p>
          )}
          <div className="tool-choice" role="group" aria-label="Zuschneiden">
            {SHAPES.map(([label, ratio]) => (
              <button
                key={label}
                type="button"
                aria-pressed={cropTo(ratio, img.width, img.height).every((n, i) => n === box[i])}
                onClick={() => crop(ratio, img)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="studio-tones" role="group" aria-label="Licht und Farbe">
            {TONES.map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={tone[key]}
                  onChange={(event) => mix({ ...tone, [key]: event.target.valueAsNumber })}
                />
              </label>
            ))}
            {changed && (
              <button type="button" onClick={() => mix(PLAIN_TONE)}>
                <RotateCcw aria-hidden="true" /> Zurücksetzen
              </button>
            )}
          </div>
          <div className="tool-pair">
            {field("Ausgabebreite", 4)}
            <div className="tool-field">
              Format
              <Choice
                label="Format"
                value={format}
                options={[
                  ["png", "PNG"],
                  ["jpeg", "JPEG"],
                  ["webp", "WebP"],
                ]}
                onChange={choose}
              />
            </div>
          </div>
          <details className="studio-more">
            <summary>Ausschnitt genau einstellen</summary>
            <div className="studio-fields">{["Links", "Oben", "Breite", "Höhe"].map(field)}</div>
            <p className="tool-note">
              Original {img.width} × {img.height} px, gezählt von links oben.
            </p>
          </details>
          <button
            type="button"
            className="tool-main"
            disabled={!valid || p.busy}
            onClick={() =>
              void p.run(async () => {
                const full = document.createElement("canvas");
                paint(full, img, box, size, format, tone);
                const blob = await canvasBlob(full, "image/" + format);
                checkScope(p);
                download(blob, "Alo-Bild." + format);
              }, "Bild ist fertig.")
            }
          >
            <Download aria-hidden="true" /> Bild herunterladen
          </button>
        </>
      )}
    </>
  );
}
function Codes(p: Panel) {
  const [text, set] = useState(""),
    [made, show] = useState(false),
    [result, read] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  return (
    <>
      <label className="tool-field">
        Text oder Link
        <textarea
          rows={2}
          value={text}
          placeholder="https://…"
          disabled={p.busy}
          onChange={(e) => {
            set(e.target.value);
            show(false);
          }}
        />
      </label>
      <canvas className="studio-code" ref={canvas} hidden={!made} aria-label="Erzeugter QR-Code" />
      {made ? (
        <button
          type="button"
          className="tool-main"
          onClick={() =>
            void p.run(async () => {
              const b = await canvasBlob(canvas.current!);
              checkScope(p);
              download(b, "Alo-Code.png");
            })
          }
        >
          <Download aria-hidden="true" /> Als Bild speichern
        </button>
      ) : (
        <button
          type="button"
          className="tool-main"
          disabled={p.busy || !text.trim()}
          onClick={() =>
            void p.run(async () => {
              await makeQr(text, canvas.current!);
              show(true);
            })
          }
        >
          <QrCode aria-hidden="true" /> QR-Code erzeugen
        </button>
      )}
      <FilePick
        label="Code aus einem Bild lesen"
        hint="QR-Code oder Barcode"
        icon={ScanLine}
        accept={PICTURES}
        disabled={p.busy}
        onFiles={([file]) => {
          read("");
          void p.run(async () => read(await decodeImage(file)));
        }}
      />
      {result && (
        <article>
          <h2>Das steht im Code</h2>
          <output>{result}</output>
          <button
            type="button"
            onClick={() =>
              void p.run(async () => navigator.clipboard.writeText(result), "Kopiert.")
            }
          >
            <Copy aria-hidden="true" /> Kopieren
          </button>
          <p className="tool-note">Ungeprüft. Alo öffnet Links aus Codes nicht von selbst.</p>
        </article>
      )}
    </>
  );
}
function CleanText(p: Panel) {
  const [text, set] = useState("");
  const { words, characters } = studioTextStats(text);
  return (
    <>
      <label className="tool-field">
        Text einfügen
        <textarea
          rows={6}
          spellCheck={false}
          autoComplete="off"
          value={text}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <p className="tool-note">
        {words.toLocaleString("de-DE")} {words === 1 ? "Wort" : "Wörter"} ·{" "}
        {characters.toLocaleString("de-DE")} Zeichen
      </p>
      <div className="tool-choice" role="group" aria-label="Text ändern">
        {STUDIO_TEXT_FORMATS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            disabled={!text}
            onClick={() => set(formatStudioText(text, id))}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="tool-actions">
        <button
          type="button"
          className="tool-main"
          disabled={!text}
          onClick={() => void p.run(async () => navigator.clipboard.writeText(text), "Kopiert.")}
        >
          <Copy aria-hidden="true" /> Kopieren
        </button>
        <button
          type="button"
          disabled={!text}
          onClick={() => {
            set("");
            p.notice("");
          }}
        >
          Sofort löschen
        </button>
      </div>
      <p className="tool-note">Beim Schließen wird der Text verworfen.</p>
    </>
  );
}
