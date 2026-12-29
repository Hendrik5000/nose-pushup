import { useRef, useState } from "react";
import { Check, ImagePlus, Plus, X } from "lucide-react";
import { FieldLeft, LineField } from "@/components/alo/AloLineField";
import { calendarDate } from "@/lib/alo-calendar";
import { feedbackSuccess, feedbackTap } from "@/lib/feedback";
import {
  clearMood,
  getMood,
  MOOD_EMOJI,
  MOOD_LABELS,
  setMood as saveMood,
  type MoodLevel,
} from "@/lib/extra-features";
import { photoCopy } from "@/lib/photo-copy";
import { byAisle, splitShopping } from "@/lib/shopping";
import { daysUntil } from "@/lib/countdown";
import { SwipeRow } from "@/components/alo/SwipeRow";
import { RemoveButton, shortDate, type ToolProps } from "./ToolKit";
import { useAloList } from "./use-alo-list";

export function ShoppingTool({ userId }: ToolProps) {
  const list = useAloList("shopping", userId);
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const open = list.rows.filter((row) => !row.done);
  const done = list.rows.filter((row) => row.done);
  return (
    <>
      <form
        className="tool-add"
        onSubmit={(event) => {
          event.preventDefault();
          const known = new Set(open.map((row) => row.name.toLowerCase()));
          const names = splitShopping(text).filter((name) => !known.has(name.toLowerCase()));
          if (
            names.length &&
            !list.add(...names.map((name) => ({ name: name.slice(0, 80), done: false })))
          )
            return;
          setText("");
          field.current?.focus();
        }}
      >
        <LineField
          ref={field}
          value={text}
          maxLength={500}
          enterKeyHint="done"
          aria-label="Was fehlt?"
          placeholder="Milch, 6 Eier und Brot"
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" aria-label="Hinzufügen" disabled={!text.trim()}>
          <Plus aria-hidden="true" />
        </button>
      </form>
      {list.error && <p role="alert">{list.error}</p>}
      {!list.rows.length && (
        <p className="tool-note">Schreib mehrere Dinge auf einmal, Alo sortiert sie.</p>
      )}
      {byAisle(open).map(([aisle, rows]) => (
        <section key={aisle}>
          <h3>{aisle}</h3>
          <ul className="tool-checks">
            {rows.map((row) => (
              <SwipeRow
                as="li"
                key={row.id}
                start={{
                  label: "Im Wagen",
                  Icon: Check,
                  tone: "good",
                  run: () => list.change(row.id, { done: true }),
                }}
                end={{
                  label: "Entfernen",
                  Icon: X,
                  tone: "bad",
                  run: () => list.remove([row.id], row.name),
                }}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={false}
                  onClick={() => {
                    feedbackTap();
                    list.change(row.id, { done: true });
                  }}
                >
                  <i aria-hidden="true" />
                  {row.name}
                </button>
                <RemoveButton label={row.name} onClick={() => list.remove([row.id], row.name)} />
              </SwipeRow>
            ))}
          </ul>
        </section>
      ))}
      {done.length > 0 && (
        <section>
          <h3>Im Wagen</h3>
          <ul className="tool-checks">
            {done.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked
                  onClick={() => list.change(row.id, { done: false })}
                >
                  <i aria-hidden="true">
                    <Check />
                  </i>
                  {row.name}
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="tool-main"
            onClick={() => {
              if (
                list.remove(
                  done.map((row) => row.id),
                  "Einkauf",
                )
              )
                feedbackSuccess();
            }}
          >
            Einkauf abschließen
          </button>
        </section>
      )}
    </>
  );
}

export function CountdownTool({ userId }: ToolProps) {
  const list = useAloList("countdown", userId);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const today = calendarDate();
  const rows = [...list.rows].sort((a, b) => {
    const [left, right] = [daysUntil(a.date, today), daysUntil(b.date, today)];
    return left < 0 !== right < 0 ? (left < 0 ? 1 : -1) : Math.abs(left) - Math.abs(right);
  });
  return (
    <>
      {rows.length > 0 && (
        <ul className="tool-countdowns">
          {rows.map((row, index) => {
            const days = daysUntil(row.date, today);
            return (
              <li key={row.id} data-turn={index % 4} data-past={days < 0 || undefined}>
                <strong>{Math.abs(days) || "Heute"}</strong>
                <span>
                  {days > 0
                    ? days === 1
                      ? "Tag"
                      : "Tage"
                    : days < 0
                      ? days === -1
                        ? "Tag her"
                        : "Tage her"
                      : "ist es so weit"}
                </span>
                <b>{row.title}</b>
                <small>{shortDate(row.date, true)}</small>
                <RemoveButton label={row.title} onClick={() => list.remove([row.id], row.title)} />
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="tool-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!list.add({ title: title.trim(), date })) return;
          feedbackSuccess();
          setTitle("");
          setDate("");
        }}
      >
        <label className="tool-field">
          Worauf wartest du?
          <input
            required
            maxLength={80}
            value={title}
            placeholder="Sommerferien"
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label className="tool-field">
          Datum
          <input
            required
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <button type="submit" className="tool-main" disabled={!title.trim() || !date}>
          Countdown starten
        </button>
      </form>
      {list.error && <p role="alert">{list.error}</p>}
    </>
  );
}

const MOODS = [1, 2, 3, 4, 5] as const;
export function DiaryTool({ userId }: ToolProps) {
  const list = useAloList("diary", userId);
  const today = calendarDate();
  const [draft, setDraft] = useState<{
    mood: MoodLevel | null;
    text: string;
    photo: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const saved = list.rows.find((row) => row.date === today);
  const now = draft ?? {
    mood: saved?.mood ?? readMood(),
    text: saved?.text ?? "",
    photo: saved?.photo ?? "",
  };
  const older = list.rows
    .filter((row) => row.date !== today)
    .sort((a, b) => b.date.localeCompare(a.date));
  const change = (values: Partial<typeof now>) => {
    setProblem("");
    setDraft({ ...now, ...values });
  };
  const save = () => {
    if (!(saved ? list.change(saved.id, now) : list.add({ ...now, date: today }))) return;
    // The same feeling as in Health, so nobody has to enter it twice.
    if (now.mood) saveMood(now.mood);
    else clearMood();
    feedbackSuccess();
    setDraft(null);
  };
  return (
    <>
      <div className="tool-moods" role="group" aria-label="Wie war dein Tag?">
        {MOODS.map((level) => (
          <button
            key={level}
            type="button"
            aria-label={MOOD_LABELS[level]}
            aria-pressed={now.mood === level}
            onClick={() => change({ mood: now.mood === level ? null : level })}
          >
            <span aria-hidden="true">{MOOD_EMOJI[level]}</span>
          </button>
        ))}
      </div>
      <label className="tool-field">
        Heute
        <textarea
          rows={5}
          maxLength={4000}
          value={now.text}
          placeholder="Was war schön? Was war schwer?"
          onChange={(event) => change({ text: event.target.value })}
        />
      </label>
      <FieldLeft value={now.text} max={4000} />
      {now.photo ? (
        <div className="tool-photo">
          <img src={now.photo} alt="Dein Foto von heute" />
          <button type="button" aria-label="Foto entfernen" onClick={() => change({ photo: "" })}>
            <X aria-hidden="true" />
          </button>
        </div>
      ) : (
        <label className="tool-upload">
          <ImagePlus aria-hidden="true" /> {busy ? "Foto wird verkleinert…" : "Foto dazu"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setBusy(true);
              try {
                change({ photo: await photoCopy(file) });
              } catch {
                setProblem("Dieses Bild lässt sich nicht verwenden.");
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
      )}
      <button
        type="button"
        className="tool-main"
        disabled={busy || !draft || !(now.mood || now.text.trim() || now.photo)}
        onClick={save}
      >
        {saved && !draft ? "Gespeichert" : "Speichern"}
      </button>
      {(problem || list.error) && <p role="alert">{problem || list.error}</p>}
      {older.length > 0 && (
        <ol className="tool-diary">
          {older.map((row) => (
            <li key={row.id}>
              <header>
                {row.mood && (
                  <span role="img" aria-label={MOOD_LABELS[row.mood]}>
                    {MOOD_EMOJI[row.mood]}
                  </span>
                )}
                <strong>
                  {new Date(`${row.date}T12:00:00`).toLocaleDateString("de-DE", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                </strong>
                <RemoveButton
                  label={`Eintrag vom ${shortDate(row.date)}`}
                  onClick={() => list.remove([row.id], "Eintrag")}
                />
              </header>
              {row.photo && <img src={row.photo} alt="" loading="lazy" />}
              {row.text && <p>{row.text}</p>}
            </li>
          ))}
        </ol>
      )}
      <p className="tool-note">
        Nur auf diesem Gerät. Fotos werden als kleine Kopie ohne Ortsangabe gespeichert.
      </p>
    </>
  );
}
function readMood(): MoodLevel | null {
  try {
    return getMood();
  } catch {
    return null;
  }
}
