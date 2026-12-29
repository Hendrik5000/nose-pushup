import { useEffect, useRef, useState } from "react";
import type { Panel } from "./Studio";
import { download, checkScope } from "@/lib/studio";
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
export function Media(p: Panel) {
  switch (p.tool) {
    case "check":
      return <Connection {...p} />;
    case "pdf":
      return <Pdf {...p} />;
    case "image":
      return <ImageEditor {...p} />;
    default:
      return <TextTools {...p} />;
  }
}
function Pdf(p: Panel) {
  const [pages, set] = useState<Sheet[]>([]);
  function move(i: number, d: number) {
    const next = pages.slice();
    next.splice(i + d, 0, ...next.splice(i, 1));
    set(next);
  }
  return (
    <>
      <p>
        Lokale Kopie aus bis zu 300 Seiten. Interaktive Formulare und Signaturen bleiben beim
        Zusammenführen möglicherweise nicht erhalten.
      </p>
      <label>
        PDFs hinzufügen
        <input
          type="file"
          multiple
          accept="application/pdf"
          disabled={p.busy}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            void p.run(async () => {
              const next = pages.slice();
              if (
                [...new Set([...pages.map((x) => x.file), ...files])].reduce(
                  (n, f) => n + f.size,
                  0,
                ) > 50000000
              )
                throw Error("Maximal 50 MB insgesamt.");
              for (const file of files) {
                next.push(...(await inspectPdf(file)));
                if (next.length > 300) throw Error("Maximal 300 Seiten.");
              }
              set(next);
            });
          }}
        />
      </label>
      {pages.map(({ file, page, turns, key }, i) => (
        <article key={key} aria-label={"Seite " + (i + 1)}>
          <h2>
            {i + 1}. {file.name} · Seite {page + 1} · +{turns * 90}°
          </h2>
          <div className="actions">
            <button disabled={p.busy || !i} onClick={() => move(i, -1)}>
              Nach oben
            </button>
            <button disabled={p.busy || i === pages.length - 1} onClick={() => move(i, 1)}>
              Nach unten
            </button>
            <button
              disabled={p.busy}
              onClick={() =>
                set(pages.map((s, j) => (i === j ? { ...s, turns: (s.turns + 1) % 4 } : s)))
              }
            >
              90° drehen
            </button>
            <button disabled={p.busy} onClick={() => set(pages.filter((s) => s.key !== key))}>
              Entfernen
            </button>
          </div>
        </article>
      ))}
      <button
        className="primary"
        disabled={!pages.length || p.busy}
        onClick={() =>
          void p.run(async () => {
            const blob = await composePdf(pages);
            checkScope(p);
            download(blob, "Alo-Dokument.pdf");
          })
        }
      >
        PDF herunterladen ({pages.length})
      </button>
    </>
  );
}
function ImageEditor(p: Panel) {
  const [img, set] = useState<ImageBitmap>(),
    [format, choose] = useState("png");
  const [box, change] = useState([0, 0, 1, 1, 1]);
  const preview = useRef<HTMLCanvasElement>(null);
  const [x, y, w, h, size] = box;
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
    const canvas = preview.current;
    if (!canvas || !valid || !img) return;
    canvas.width = size;
    canvas.height = Math.max(1, Math.round((size * h) / w));
    const ctx = canvas.getContext("2d")!;
    if (format === "jpeg") {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, size, canvas.height);
    }
    ctx.drawImage(img, x, y, w, h, 0, 0, size, canvas.height);
  }, [img, x, y, w, h, size, format, valid]);
  return (
    <>
      <label>
        Bild auswählen
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={p.busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f)
              void p.run(async () => {
                const image = await bitmap(f);
                set(image);
                change([0, 0, image.width, image.height, Math.min(image.width, 4096)]);
              });
          }}
        />
      </label>
      {img && (
        <>
          <p>
            Original {img.width} × {img.height} px. Der Ausschnitt beginnt links oben.
          </p>
          <div className="grid-fields">
            {["Links", "Oben", "Breite", "Höhe", "Ausgabebreite"].map((label, i) => (
              <label key={label}>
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
            ))}
          </div>
          <label>
            Format
            <select value={format} onChange={(e) => choose(e.target.value)}>
              {["png", "jpeg", "webp"].map((f) => (
                <option key={f} value={f}>
                  {f.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
          {!valid && (
            <p role="alert">
              Ausschnitt innerhalb des Originals wählen. Ausgabe höchstens 8192 px je Seite.
            </p>
          )}
          <canvas hidden={!valid} ref={preview} aria-label="Vorschau des Ausschnitts" />
          <button
            className="primary"
            disabled={!valid || p.busy}
            onClick={() =>
              void p.run(async () => {
                const blob = await canvasBlob(preview.current!, "image/" + format);
                checkScope(p);
                download(blob, "Alo-Bild." + format);
              })
            }
          >
            Bild herunterladen
          </button>
        </>
      )}
    </>
  );
}
function TextTools(p: Panel) {
  const [text, set] = useState(""),
    [made, show] = useState(false),
    [result, read] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  return p.tool === "qr" ? (
    <>
      <label>
        Text oder Link
        <textarea
          value={text}
          disabled={p.busy}
          onChange={(e) => {
            set(e.target.value);
            show(false);
          }}
        />
      </label>
      <button
        disabled={p.busy || !text.trim()}
        onClick={() =>
          void p.run(async () => {
            await makeQr(text, canvas.current!);
            show(true);
          })
        }
      >
        QR-Code erzeugen
      </button>
      <canvas ref={canvas} hidden={!made} aria-label="Erzeugter QR-Code" />
      {made && (
        <button
          onClick={() =>
            void p.run(async () => {
              const b = await canvasBlob(canvas.current!);
              checkScope(p);
              download(b, "Alo-Code.png");
            })
          }
        >
          PNG speichern
        </button>
      )}
      <label>
        QR- oder Barcode aus Bild lesen
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={p.busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            read("");
            if (file) void p.run(async () => read(await decodeImage(file)));
          }}
        />
      </label>
      {result && <output>Erkannter Inhalt · ungeprüft, wird nicht geöffnet: {result}</output>}
    </>
  ) : (
    <>
      <p>Nur selbst eingefügter Text. Beim Schließen wird der Inhalt verworfen.</p>
      <label>
        Text einfügen
        <textarea
          spellCheck={false}
          autoComplete="off"
          value={text}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="actions">
        <button onClick={() => set(text.trim().replace(/[ \t]+/g, " "))}>
          Leerzeichen bereinigen
        </button>
        <button onClick={() => set(text.toUpperCase())}>Großbuchstaben</button>
        <button onClick={() => set(text.toLowerCase())}>Kleinbuchstaben</button>
        <button onClick={() => set([...new Set(text.split("\n"))].join("\n"))}>
          Doppelte Zeilen entfernen
        </button>
        <button
          disabled={!text}
          onClick={() => void p.run(async () => navigator.clipboard.writeText(text), "Kopiert.")}
        >
          Kopieren
        </button>
        <button
          onClick={() => {
            set("");
            p.notice("");
          }}
        >
          Sofort löschen
        </button>
      </div>
    </>
  );
}
