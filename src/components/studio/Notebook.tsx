import { useEffect, useRef, useState } from "react";
import { Backpack, Copy, Globe, ListPlus, Pencil, X } from "lucide-react";
import { LineField } from "@/components/alo/AloLineField";
import { MiraHandoff } from "@/components/alo/MiraHandoff";
import { saveAloSharedCopy } from "@/lib/alo-share-copy";
import { listAlo } from "@/lib/alo-store";
import {
  checkScope,
  download,
  entries,
  newItem,
  SKETCH,
  type Entry,
  type Tool,
} from "@/lib/studio";
import { bitmap, canvasBlob } from "@/lib/studio-media";
import { offlineCopy } from "@/lib/studio-travel";
import { offerUndo } from "@/lib/undo";
import type { Panel } from "./Studio";
import { Sketch } from "./Sketch";
import { DeleteButton, FilePick, NewEntry, SavedFile } from "./StudioParts";

const WORDS: Partial<Record<Tool, { add: string; about: string; text: string; hint: string }>> = {
  prompts: {
    add: "Neue Vorlage",
    about: "Fragen an Mira, die du öfter brauchst. Gesendet wird erst, wenn du es in Mira tust.",
    text: "Prompt",
    hint: "Erkläre mir … in drei Sätzen.",
  },
  inbox: {
    add: "Neuer Eintrag",
    about: "Text, Links und Dateien an einem Ort. Am PC kannst du sie auch hierher ziehen.",
    text: "Text oder Link",
    hint: "Einfügen oder schreiben",
  },
  travel: {
    add: "Neue Reise",
    about: "Buchungen und Packliste. Für unterwegs lässt sich eine Kopie ohne Internet speichern.",
    text: "Buchungsnotizen und Checkliste",
    hint: "Zug 8:14 Uhr, Gleis 5",
  },
  board: {
    add: "Neue Skizze",
    about: "Zeichnen und dazu notieren.",
    text: "Text oder Link",
    hint: "Was gehört dazu?",
  },
};

export function Notebook(p: Panel) {
  const [edit, select] = useState<Entry>(),
    [title, name] = useState(""),
    [text, write] = useState(""),
    [file, choose] = useState<File>(),
    [tag, group] = useState(""),
    [drawn, setDrawn] = useState(false),
    [collection, destination] = useState(""),
    [open, setOpen] = useState(!p.rows.length);
  const board = p.tool === "board",
    inbox = p.tool === "inbox",
    travel = p.tool === "travel",
    prompts = p.tool === "prompts";
  const words = WORDS[p.tool]!;
  const canvas = useRef<HTMLCanvasElement>(null),
    resetSketch = useRef<(() => void) | null>(null),
    first = useRef<HTMLTextAreaElement>(null),
    jump = useRef(false),
    draftRevision = useRef(0);
  const changed = () => {
    draftRevision.current += 1;
  };
  // The fields are locked while something runs, so the cursor waits for the end of it.
  useEffect(() => {
    if (p.busy || !jump.current) return;
    jump.current = false;
    first.current?.focus();
  }, [p.busy]);
  const clear = () => {
    canvas.current?.getContext("2d")?.clearRect(0, 0, SKETCH.width, SKETCH.height);
    resetSketch.current?.();
  };
  const collections = inbox ? listAlo("collection", p.owner) : [];
  const draft = !!(title || text || file || tag || (board && drawn));
  const reset = () => {
    changed();
    select(undefined);
    name("");
    write("");
    choose(undefined);
    group("");
    setDrawn(false);
    clear();
  };
  function discard() {
    const picture = drawn
      ? canvas.current?.getContext("2d")?.getImageData(0, 0, SKETCH.width, SKETCH.height)
      : undefined;
    reset();
    const revision = draftRevision.current;
    offerUndo("Entwurf verworfen", () => {
      if (draftRevision.current !== revision)
        throw Error("Ein neuer Entwurf wurde inzwischen begonnen. Er bleibt erhalten.");
      changed();
      select(edit);
      name(title);
      write(text);
      choose(file);
      group(tag);
      if (picture) canvas.current?.getContext("2d")?.putImageData(picture, 0, 0);
      setDrawn(!!picture);
      setOpen(true);
    });
  }
  function save() {
    void p.run(async () => {
      let next = file;
      if (board && canvas.current) {
        // Light lines need their dark paper, or the saved picture looks empty elsewhere.
        const ctx = canvas.current.getContext("2d")!;
        ctx.save();
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = SKETCH.paper;
        ctx.fillRect(0, 0, SKETCH.width, SKETCH.height);
        ctx.restore();
        next = new File([await canvasBlob(canvas.current)], "Skizze.png", { type: "image/png" });
      }
      const row = edit ?? newItem("");
      await p.save({
        ...row,
        title: title.trim() || file?.name || "",
        text,
        file: next,
        tag: tag.trim(),
      });
      reset();
      setOpen(false);
    }, "Auf diesem Gerät gespeichert.");
  }
  function load(row: Entry) {
    if (draft && !confirm("Der angefangene Eintrag wird ersetzt. Fortfahren?")) return;
    changed();
    void p.run(async () => {
      if (board) clear();
      if (board && row.file) {
        const img = await bitmap(row.file);
        canvas.current?.getContext("2d")?.drawImage(img, 0, 0);
        img.close();
      }
      select(row);
      name(row.title);
      write(row.text);
      choose(row.file);
      group(row.tag ?? "");
      setDrawn(board);
      setOpen(true);
      jump.current = true;
    });
  }
  return (
    <>
      <p className="studio-about">{words.about}</p>
      <NewEntry label={edit ? "Eintrag bearbeiten" : words.add} open={open} onOpen={setOpen}>
        <fieldset
          className="tool-form"
          disabled={p.busy}
          onInputCapture={changed}
          onChangeCapture={changed}
          onDropCapture={changed}
          onDragOver={(e) => {
            if (inbox) e.preventDefault();
          }}
          onDrop={(e) => {
            if (!inbox) return;
            e.preventDefault();
            const value =
              e.dataTransfer.getData("text/plain") || e.dataTransfer.getData("text/uri-list");
            if ((text || file) && !confirm("Der angefangene Eintrag wird ersetzt. Fortfahren?"))
              return;
            if (e.dataTransfer.files.length > 1) {
              p.notice("Bitte eine Datei je Eintrag auswählen.");
              return;
            }
            choose(e.dataTransfer.files[0]);
            write(value);
            if (!title) name(e.dataTransfer.files[0]?.name ?? value.slice(0, 70));
          }}
        >
          <label className="tool-field">
            Titel
            <LineField
              ref={first}
              maxLength={150}
              value={title}
              onChange={(e) => name(e.target.value)}
            />
          </label>
          {board && (
            <Sketch
              canvas={canvas}
              resetHistory={resetSketch}
              onDrawn={(value) => {
                changed();
                setDrawn(value);
              }}
            />
          )}
          <label className="tool-field">
            {words.text}
            <textarea
              rows={3}
              maxLength={50000}
              value={text}
              placeholder={words.hint}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          {travel && (
            <button
              type="button"
              onClick={() => {
                changed();
                write(text + (text ? "\n" : "") + "[ ] ");
              }}
            >
              <ListPlus aria-hidden="true" /> Zeile zum Abhaken
            </button>
          )}
          {(travel || inbox) &&
            (file ? (
              <button
                type="button"
                className="studio-file"
                aria-label={file.name + " entfernen"}
                onClick={() => {
                  changed();
                  choose(undefined);
                }}
              >
                <span>{file.name}</span> <X aria-hidden="true" />
              </button>
            ) : (
              <FilePick
                label="Datei dazu"
                hint="Eine Datei bis 10 MB"
                disabled={p.busy}
                onFiles={([one]) => {
                  changed();
                  choose(one);
                }}
              />
            ))}
          {inbox && (
            <label className="tool-field">
              Ordner
              <LineField
                value={tag}
                maxLength={60}
                placeholder="Zum Beispiel Schule"
                onChange={(e) => group(e.target.value)}
              />
            </label>
          )}
          <div className="tool-actions">
            <button
              type="button"
              className="tool-main"
              disabled={!title.trim() && !file}
              onClick={save}
            >
              {edit ? "Änderungen speichern" : "Speichern"}
            </button>
            {draft && (
              <button type="button" onClick={discard}>
                Verwerfen
              </button>
            )}
          </div>
        </fieldset>
      </NewEntry>
      {inbox && p.rows.length > 0 && collections.length > 0 && (
        <label className="tool-field">
          Kopien landen in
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
          {r.tag && <small className="studio-tag">{r.tag}</small>}
          <header>
            <h2>{r.title}</h2>
            <button type="button" aria-label="Bearbeiten" disabled={p.busy} onClick={() => load(r)}>
              <Pencil aria-hidden="true" />
            </button>
            <DeleteButton
              disabled={p.busy}
              onClick={() =>
                p.remove(r, () => {
                  if (edit?.id === r.id) reset();
                })
              }
            />
          </header>
          {travel ? <Checklist row={r} p={p} /> : r.text && <p>{r.text}</p>}
          {r.file && <SavedFile file={r.file} />}
          {!board && (
            <div className="tool-actions">
              {prompts && (
                <MiraHandoff
                  userId={p.owner}
                  text={r.text}
                  source={r.title}
                  label="In Mira öffnen"
                  className="tool-main"
                />
              )}
              {inbox && r.text.trim() && (
                <button
                  type="button"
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
                  <Copy aria-hidden="true" /> In die Ablage
                </button>
              )}
              {inbox && (
                <button
                  type="button"
                  onClick={() =>
                    void p.run(async () => {
                      await entries(p, "travel", newItem(r.title, r.text, r.file));
                    }, "Zur Reisemappe kopiert.")
                  }
                >
                  <Backpack aria-hidden="true" /> In die Reisemappe
                </button>
              )}
              {travel && (
                <button
                  type="button"
                  onClick={() =>
                    void p.run(async () => {
                      if (
                        !confirm(
                          "Kopie mit Notizen und Datei speichern? Wer die Kopie hat, kann sie lesen.",
                        )
                      )
                        return;
                      const blob = await offlineCopy(r);
                      checkScope(p);
                      download(blob, "Alo-Reise.html");
                    })
                  }
                >
                  <Globe aria-hidden="true" /> Kopie für offline
                </button>
              )}
            </div>
          )}
        </article>
      ))}
      <p className="tool-note">Nur auf diesem Gerät gespeichert.</p>
    </>
  );
}

/** Notes line by line; a line that starts with [ ] can be ticked. */
function Checklist({ row, p }: { row: Entry; p: Panel }) {
  const lines = row.text.split("\n");
  const isTick = (line: string) => /^\[[xX ]\]/.test(line);
  const ticks = lines.filter(isTick);
  const done = ticks.filter((line) => line[1] !== " ").length;
  return (
    <>
      {ticks.length > 0 && (
        <p className="studio-progress">
          <progress aria-label="Erledigt" value={done} max={ticks.length} />
          {done} von {ticks.length}
        </p>
      )}
      <div className="studio-lines">
        {lines.map((line, i) =>
          isTick(line) ? (
            <label key={i}>
              <input
                type="checkbox"
                disabled={p.busy}
                checked={line[1] !== " "}
                onChange={() =>
                  void p.run(() =>
                    p.save({
                      ...row,
                      text: lines
                        .map((s, j) =>
                          j === i ? (line[1] === " " ? "[x]" : "[ ]") + line.slice(3) : s,
                        )
                        .join("\n"),
                    }),
                  )
                }
              />
              <span>{line.slice(3).trim() || "Ohne Text"}</span>
            </label>
          ) : (
            line && <p key={i}>{line}</p>
          ),
        )}
      </div>
    </>
  );
}
