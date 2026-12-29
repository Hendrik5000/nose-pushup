import { getAloOwner, listAlo } from "@/lib/alo-store";
import { readLocal } from "@/lib/local-store";
import { recordedSleepHours, type LogStore } from "@/lib/sleep-log";
import { useEffect, useState } from "react";
import { useDeviceList } from "./useDeviceList";
import { annualMemories, validMemory, type Memory } from "@/lib/alo-journal";
import { localDateKey } from "@/lib/training-dates";
import { prefersReducedMotion } from "@/lib/alo-motion";
async function thumbnail(file: File) {
  if (!file.size) return "";
  if (file.size > 6000000 || !["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw Error();
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw Error();
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL("image/jpeg", 0.76);
    if (!result.startsWith("data:image/jpeg;base64,") || result.length > 600000) throw Error();
    return result;
  } finally {
    bitmap.close();
  }
}
function Recap({ items, close }: { items: Memory[]; close: () => void }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const item = items[index];
  useEffect(() => {
    if (!playing || index >= items.length - 1) return;
    const timer = setTimeout(() => setIndex(index + 1), 5000);
    return () => clearTimeout(timer);
  }, [playing, index, items.length]);
  if (!item) return null;
  return (
    <section aria-label="Mein Reisejahr">
      <div key={item.id} className="alo-memory" aria-live="polite">
        <strong>
          {index + 1} / {items.length} · {item.place}
        </strong>
        <p>{item.date}</p>
        {item.photo && <img alt={item.place} src={item.photo} className="max-h-60 rounded-xl" />}
        <p className="whitespace-pre-wrap">{item.text}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={!index} onClick={() => setIndex(index - 1)}>
          Zurück
        </button>
        {index < items.length - 1 && (
          <>
            <button type="button" onClick={() => setPlaying(!playing)}>
              {playing ? "Pause" : "Fortsetzen"}
            </button>
            <button type="button" onClick={() => setIndex(index + 1)}>
              Weiter
            </button>
          </>
        )}
        <button type="button" onClick={close}>
          Beenden
        </button>
      </div>
    </section>
  );
}
export function TravelDiary({ owner }: { owner: string }) {
  const { items, save, ready, error, reload } = useDeviceList(owner, "alo-trip", validMemory);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [review, setReview] = useState<Memory[]>([]);
  const [tasks, setTasks] = useState(false);
  const [sleep, setSleep] = useState(false);
  const today = localDateKey(new Date());
  const memories = annualMemories(items, today);
  return (
    <details
      className="alo-fold mt-3 text-sm [overflow-wrap:anywhere]"
      onToggle={(event) => {
        if (!event.currentTarget.open) setReview([]);
      }}
    >
      <summary>Reisetagebuch</summary>
      <p>
        Privat auf diesem Gerät. Fotos werden als verkleinerte Kopien ohne Standortdaten
        gespeichert.
      </p>
      {error && (
        <p role="alert">
          {error}{" "}
          <button type="button" onClick={reload}>
            Neu laden
          </button>
        </p>
      )}
      {review.length ? (
        <Recap items={review} close={() => setReview([])} />
      ) : (
        <>
          <fieldset className="my-3 grid gap-2">
            <legend>Mein Alo-Jahr · auf Wunsch zusätzlich einblenden</legend>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={tasks}
                onChange={(event) => setTasks(event.target.checked)}
              />{" "}
              Erledigte Aufgaben
            </label>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={sleep}
                onChange={(event) => setSleep(event.target.checked)}
              />{" "}
              Schlafprotokoll
            </label>
          </fieldset>
          {(memories.length > 0 || tasks || sleep) && (
            <button
              type="button"
              className="my-2 min-h-11 rounded-xl bg-muted p-2"
              onClick={() => {
                if (getAloOwner() !== owner) return;
                const slides = [...memories];
                const year = today.slice(0, 4);
                if (tasks) {
                  const n = listAlo("task", owner).filter(
                    (t) =>
                      t.body.done === true &&
                      Number.isFinite(Date.parse(t.updatedAt)) &&
                      localDateKey(new Date(t.updatedAt)).startsWith(year) &&
                      Date.parse(t.updatedAt) <= Date.now(),
                  ).length;
                  slides.push({
                    id: "tasks",
                    date: year,
                    place: "Aufgaben",
                    text: n + " erledigte Aufgaben, die dieses Jahr zuletzt bearbeitet wurden.",
                    photo: "",
                  });
                }
                if (sleep) {
                  const entries = Object.entries(readLocal<LogStore>("sleep-log", {}) ?? {})
                    .filter(
                      ([date, item]) =>
                        date.startsWith(year + "-") && date <= today && item?.date === date,
                    )
                    .map(([, entry]) => recordedSleepHours(entry))
                    .filter((v): v is number => v !== null);
                  slides.push({
                    id: "sleep",
                    date: year,
                    place: "Schlaf",
                    text: entries.length
                      ? entries.length +
                        " protokollierte Tage · Ø " +
                        (entries.reduce((a, b) => a + b, 0) / entries.length).toLocaleString(
                          "de-DE",
                          { maximumFractionDigits: 1 },
                        ) +
                        " h"
                      : "Keine Schlafdauer erfasst.",
                    photo: "",
                  });
                }
                setReview(slides);
              }}
            >
              {tasks || sleep ? "Mein Alo-Jahr ansehen" : "Mein Reisejahr ansehen"}
            </button>
          )}
          <form
            className="grid gap-2 py-3"
            onSubmit={async (event) => {
              event.preventDefault();
              if (busy) return;
              const form = event.currentTarget;
              const data = new FormData(form);
              const file = data.get("photo");
              setBusy(true);
              setMessage("");
              try {
                const photo = file instanceof File ? await thumbnail(file) : "";
                if (!form.isConnected) return;
                const entry = {
                  id: crypto.randomUUID(),
                  date: String(data.get("date")),
                  place: String(data.get("place")).trim(),
                  text: String(data.get("note")).trim(),
                  photo,
                };
                if (!validMemory(entry)) {
                  setMessage("Bitte Ort und Datum prüfen.");
                  return;
                }
                if (save([entry, ...items])) {
                  form.reset();
                  setMessage("Erinnerung gespeichert.");
                }
              } catch {
                setMessage(
                  "Bild nicht lesbar oder zu groß. Bitte PNG, JPEG oder WebP bis 6 MB wählen.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <fieldset
              disabled={busy || !ready}
              className="grid min-w-0 gap-2 [&>input]:min-w-0 [&>input]:w-full [&>input]:rounded-lg [&>input]:bg-muted [&>input]:p-2"
            >
              <input name="place" aria-label="Ort" placeholder="Ort" required maxLength={100} />
              <input name="date" type="date" aria-label="Reisetag" defaultValue={today} required />
              <textarea
                name="note"
                aria-label="Erinnerung"
                placeholder="Was möchtest du behalten?"
                className="rounded-lg bg-muted p-2"
                maxLength={1500}
              />
              <input
                name="photo"
                aria-label="Foto bis 6 MB"
                type="file"
                accept="image/jpeg,image/png,image/webp"
              />
              <button className="min-h-11 rounded-xl bg-primary text-primary-foreground">
                Erinnerung speichern
              </button>
            </fieldset>
          </form>
          <p role="status">{message}</p>
          {items.map((item) => (
            <article key={item.id} className="my-3 border-t py-2">
              <strong>{item.place}</strong> · {item.date}
              {item.photo && (
                <img loading="lazy" src={item.photo} className="my-2 rounded-xl" alt={item.place} />
              )}
              <p className="whitespace-pre-wrap">{item.text}</p>
              <button
                disabled={busy}
                type="button"
                className="min-h-11"
                onClick={() => {
                  if (window.confirm("Diese Erinnerung mit Foto löschen?"))
                    save(items.filter((row) => row.id !== item.id));
                }}
              >
                Löschen
              </button>
            </article>
          ))}
        </>
      )}
    </details>
  );
}
