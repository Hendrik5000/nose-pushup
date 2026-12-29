import { useEffect, useRef, useState } from "react";
import type { Panel } from "./Studio";
import { checkScope, download, entries, newItem, type Entry } from "@/lib/studio";
import { listAlo } from "@/lib/alo-store";
import { saveAloSharedCopy } from "@/lib/alo-share-copy";
import { offlineCopy } from "@/lib/studio-travel";
import { MiraHandoff } from "@/components/alo/MiraHandoff";
import { canvasBlob, bitmap } from "@/lib/studio-media";
function Sketch({
  canvas,
  clear,
}: {
  canvas: React.RefObject<HTMLCanvasElement | null>;
  clear: () => void;
}) {
  const last = useRef<[number, number] | null>(null),
    cursor = useRef([450, 300]);
  const [pen, set] = useState(false);
  const draw = (x: number, y: number) => {
    const ctx = canvas.current!.getContext("2d")!;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(...(last.current ?? ([x - 1, y] as [number, number])));
    ctx.lineTo(x, y);
    ctx.stroke();
    last.current = [x, y];
    cursor.current = [x, y];
  };
  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    draw(
      Math.round(((e.clientX - rect.left) * 900) / rect.width),
      Math.round(((e.clientY - rect.top) * 600) / rect.height),
    );
  }
  return (
    <>
      <p>
        Zeichne mit Finger oder Stift. Tastatur: Leertaste schaltet den Stift um, Pfeile bewegen
        ihn.
      </p>
      <canvas
        ref={canvas}
        width="900"
        height="600"
        tabIndex={0}
        aria-label="Skizze"
        style={{
          touchAction: "none",
          width: "100%",
          background: "#121212",
          border: "1px solid #444",
        }}
        onPointerDown={(e) => {
          last.current = null;
          e.currentTarget.setPointerCapture(e.pointerId);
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
            set(!pen);
            return;
          }
          if (!e.key.startsWith("Arrow")) return;
          e.preventDefault();
          const x = Math.min(
              900,
              Math.max(
                0,
                cursor.current[0] + (e.key === "ArrowLeft" ? -10 : e.key === "ArrowRight" ? 10 : 0),
              ),
            ),
            y = Math.min(
              600,
              Math.max(
                0,
                cursor.current[1] + (e.key === "ArrowDown" ? 10 : e.key === "ArrowUp" ? -10 : 0),
              ),
            );
          if (pen) draw(x, y);
          else cursor.current = [x, y];
        }}
      />
      <output>Stift per Tastatur {pen ? "aktiv" : "angehoben"}</output>
      <button
        onClick={() => {
          if (confirm("Aktuelle Zeichnung leeren?")) clear();
        }}
      >
        Zeichnung leeren
      </button>
    </>
  );
}
export function Notebook(p: Panel) {
  const [edit, select] = useState<Entry>(),
    [title, name] = useState(""),
    [text, write] = useState(""),
    [file, choose] = useState<File>(),
    [tag, group] = useState(""),
    [collection, destination] = useState("");
  const board = p.tool === "board",
    inbox = p.tool === "inbox",
    travel = p.tool === "travel",
    prompts = p.tool === "prompts";
  const canvas = useRef<HTMLCanvasElement>(null),
    fileInput = useRef<HTMLInputElement>(null);
  const clear = () => canvas.current?.getContext("2d")?.clearRect(0, 0, 900, 600);
  const collections = inbox ? listAlo("collection", p.owner) : [];
  const reset = () => {
    select(undefined);
    name("");
    write("");
    choose(undefined);
    group("");
    clear();
    if (fileInput.current) fileInput.current.value = "";
  };
  useEffect(() => {
    if (!board) return;
    return () => {
      clear();
    };
  }, [board]);
  function save() {
    void p.run(async () => {
      let next = file;
      if (board && canvas.current)
        next = new File([await canvasBlob(canvas.current)], "Skizze.png", { type: "image/png" });
      const row = edit ?? newItem("");
      await p.save({
        ...row,
        title: title.trim() || file?.name || "",
        text,
        file: next,
        tag: tag.trim(),
      });
      reset();
    }, "Auf diesem Gerät gespeichert.");
  }
  return (
    <>
      <p>
        {prompts
          ? "Private Vorlagen. Die Übergabe an Mira öffnet einen Entwurf."
          : inbox
            ? "Text oder Links selbst einfügen, Dateien aus anderen Apps hierher ziehen oder auswählen."
            : travel
              ? "Nur ausgewählte Inhalte. Für den Offline-Start eine eigenständige Kopie speichern."
              : "Private Skizze und Notizen auf diesem Gerät."}
      </p>
      <fieldset
        disabled={p.busy}
        onDragOver={(e) => {
          if (inbox) e.preventDefault();
        }}
        onDrop={(e) => {
          if (!inbox) return;
          e.preventDefault();
          const value =
            e.dataTransfer.getData("text/plain") || e.dataTransfer.getData("text/uri-list");
          if ((text || file) && !confirm("Aktuelle Eingabe ersetzen?")) return;
          if (e.dataTransfer.files.length > 1) {
            p.notice("Bitte eine Datei je Eintrag auswählen.");
            return;
          }
          choose(e.dataTransfer.files[0]);
          write(value);
          if (!title) name(e.dataTransfer.files[0]?.name ?? value.slice(0, 70));
        }}
      >
        <label>
          Titel
          <input maxLength={150} value={title} onChange={(e) => name(e.target.value)} />
        </label>
        <label>
          {prompts ? "Prompt" : travel ? "Buchungsnotizen und Checkliste" : "Text oder Link"}
          <textarea maxLength={50000} value={text} onChange={(e) => write(e.target.value)} />
        </label>
        {board && <Sketch canvas={canvas} clear={clear} />}
        {travel && (
          <button onClick={() => write(text + (text ? "\n" : "") + "[ ] ")}>
            Checkpunkt hinzufügen
          </button>
        )}
        {(travel || inbox) && (
          <>
            <label>
              Datei bis 10 MB
              <input type="file" ref={fileInput} onChange={(e) => choose(e.target.files?.[0])} />
            </label>
            {file && (
              <button
                onClick={() => {
                  choose(undefined);
                  if (fileInput.current) fileInput.current.value = "";
                }}
              >
                {file.name} entfernen
              </button>
            )}
          </>
        )}
        {inbox && (
          <label>
            Ordner
            <input value={tag} maxLength={60} onChange={(e) => group(e.target.value)} />
          </label>
        )}
        <div className="actions">
          <button className="primary" disabled={!title.trim() && !file} onClick={save}>
            {edit ? "Änderungen speichern" : "Lokal speichern"}
          </button>
          <button
            onClick={() => {
              if (confirm("Entwurf verwerfen?")) reset();
            }}
          >
            Verwerfen
          </button>
        </div>
      </fieldset>
      {inbox && (
        <label>
          Ziel für Textkopien
          <select value={collection} onChange={(e) => destination(e.target.value)}>
            <option value="">Schnellablage</option>
            {collections.map((r) => (
              <option key={r.id} value={r.id}>
                {String(r.body.title)}
              </option>
            ))}
          </select>
        </label>
      )}
      {p.rows.map((r) => (
        <article key={r.id}>
          <h2>
            {r.tag ? r.tag + " · " : ""}
            {r.title}
          </h2>
          {travel ? (
            r.text.split("\n").map((line, i) =>
              /^\[[xX ]\]/.test(line) ? (
                <label className="tick" key={i}>
                  <input
                    type="checkbox"
                    disabled={p.busy}
                    checked={line[1] !== " "}
                    onChange={() =>
                      void p.run(() =>
                        p.save({
                          ...r,
                          text: r.text
                            .split("\n")
                            .map((s, j) =>
                              j === i ? (line[1] === " " ? "[x]" : "[ ]") + line.slice(3) : s,
                            )
                            .join("\n"),
                        }),
                      )
                    }
                  />
                  {line.slice(3)}
                </label>
              ) : (
                <p key={i}>{line}</p>
              ),
            )
          ) : (
            <p>{r.text}</p>
          )}
          <div className="actions">
            <button
              disabled={p.busy}
              onClick={() => {
                if (
                  (title || text || file || board) &&
                  !confirm(
                    "Ausgewählten Eintrag in den Editor laden? Ungespeicherte Eingaben werden ersetzt.",
                  )
                )
                  return;
                void p.run(async () => {
                  if (board && r.file) {
                    const img = await bitmap(r.file);
                    clear();
                    canvas.current?.getContext("2d")?.drawImage(img, 0, 0);
                    img.close();
                  }
                  select(r);
                  name(r.title);
                  write(r.text);
                  choose(r.file);
                  group(r.tag ?? "");
                  document.querySelector<HTMLElement>(".alo-studio input")?.focus();
                });
              }}
            >
              Bearbeiten
            </button>
            {prompts && (
              <MiraHandoff userId={p.owner} text={r.text} source={r.title} label="In Mira prüfen" />
            )}
            {inbox && r.text.trim() && (
              <button
                onClick={() =>
                  void p.run(() => {
                    checkScope(p);
                    saveAloSharedCopy({
                      userId: p.owner,
                      title: r.title,
                      text: r.text,
                      requestId: r.version,
                      source: "Sharebox",
                      collectionId: collection || undefined,
                    });
                  }, "Text kopiert.")
                }
              >
                Text in Ablage kopieren
              </button>
            )}
            {inbox && (
              <button
                onClick={() =>
                  void p.run(async () => {
                    await entries(p, "travel", newItem(r.title, r.text, r.file));
                  }, "Zur Reisemappe kopiert.")
                }
              >
                In Reisemappe kopieren
              </button>
            )}
            {travel && (
              <button
                onClick={() =>
                  void p.run(async () => {
                    if (
                      !confirm(
                        "Lokale HTML-Kopie mit Notizen und Datei speichern? Wer die Kopie hat, kann sie lesen.",
                      )
                    )
                      return;
                    const blob = await offlineCopy(r);
                    checkScope(p);
                    download(blob, "Alo-Reise.html");
                  })
                }
              >
                Offline-Kopie speichern
              </button>
            )}
            {r.file && (
              <button onClick={() => download(r.file!, r.file!.name)}>
                Datei speichern · {r.file.name}
              </button>
            )}
            <button
              disabled={p.busy}
              onClick={() => {
                if (confirm("Diesen lokalen Eintrag löschen?"))
                  void p.run(async () => {
                    await p.save(r, true);
                    if (edit?.id === r.id) reset();
                  });
              }}
            >
              Löschen
            </button>
          </div>
        </article>
      ))}
    </>
  );
}
