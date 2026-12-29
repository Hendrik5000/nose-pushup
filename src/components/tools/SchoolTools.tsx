import { useState } from "react";
import { Camera, ChevronLeft, ChevronRight } from "lucide-react";
import { useAskMira } from "@/components/mira/use-ask-mira";
import { calendarDate, readCalendar } from "@/lib/alo-calendar";
import { addFlashcards } from "@/lib/alo-personal-tools";
import { getAloOwnerEpoch } from "@/lib/alo-store";
import { feedbackSuccess } from "@/lib/feedback";
import { formatPlain } from "@/lib/format-number";
import { readLocal, writeLocal } from "@/lib/local-store";
import {
  freeSpans,
  gradeAverage,
  neededGrade,
  parseCards,
  parseGrade,
  type GradeSystem,
} from "@/lib/school-tools";
import { readTimetable, timetableDayIndex, timetableEntriesForDay } from "@/lib/timetable";
import { Big, Choice, RemoveButton, shortDate, type ToolProps } from "./ToolKit";
import { useAloList } from "./use-alo-list";

const WEIGHTS = [
  ["1", "Einfach"],
  ["2", "Doppelt"],
  ["0.5", "Halb"],
] as const;
type Weight = (typeof WEIGHTS)[number][0];

export function GradesTool({ userId }: ToolProps) {
  const list = useAloList("grade", userId);
  const [system, setSystem] = useState<GradeSystem>(() =>
    readLocal<string>("grade-system", "") === "points" ? "points" : "grades",
  );
  const [open, setOpen] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [typed, setTyped] = useState("");
  const [weight, setWeight] = useState<Weight>("1");
  const [goal, setGoal] = useState("");
  const value = parseGrade(typed, system);
  const subjects = [...new Set(list.rows.map((row) => row.subject))].sort((a, b) =>
    a.localeCompare(b, "de"),
  );
  const chosen = open && subjects.includes(open) ? open : null;
  const rows = list.rows.filter((row) => row.subject === chosen);
  const average = gradeAverage(rows);
  const all = subjects.map((name) =>
    gradeAverage(list.rows.filter((row) => row.subject === name))!,
  );
  const whole = all.length ? all.reduce((sum, one) => sum + one, 0) / all.length : null;
  const target = Number(goal.replace(",", "."));
  const wanted =
    goal.trim() &&
    target >= (system === "points" ? 0 : 1) &&
    target <= (system === "points" ? 15 : 6)
      ? neededGrade(rows, target, Number(weight), system)
      : null;
  const unit = system === "points" ? "Punkte" : "Note";
  return (
    <>
      {chosen ? (
        <button type="button" className="tool-back" onClick={() => setOpen(null)}>
          <ChevronLeft aria-hidden="true" /> Alle Fächer
        </button>
      ) : (
        list.rows.length === 0 && (
          <Choice
            label="Bewertung"
            value={system}
            options={[
              ["grades", "Noten 1 bis 6"],
              ["points", "Punkte 0 bis 15"],
            ]}
            onChange={(next) => {
              setSystem(next);
              writeLocal("grade-system", next);
            }}
          />
        )
      )}
      {(chosen ? average : whole) !== null && (
        <Big
          value={formatPlain((chosen ? average : whole)!, 2)}
          label={chosen ? `Durchschnitt in ${chosen}` : "Durchschnitt aller Fächer"}
        />
      )}
      {!chosen && subjects.length > 0 && (
        <ul className="tool-rows">
          {subjects.map((name, index) => (
            <li key={name}>
              <button type="button" onClick={() => setOpen(name)}>
                <strong>{name}</strong>
                <b>{formatPlain(all[index], 2)}</b>
                <ChevronRight aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {chosen && (
        <ul className="tool-rows">
          {rows.map((row) => (
            <li key={row.id}>
              <span>
                <strong>
                  {unit === "Note" ? `Note ${formatPlain(row.value, 2)}` : `${row.value} Punkte`}
                </strong>
                <small>
                  {shortDate(row.date, true)}
                  {row.weight !== 1 &&
                    `, ${row.weight === 2 ? "zählt doppelt" : `zählt ${formatPlain(row.weight)}-fach`}`}
                </small>
              </span>
              <RemoveButton
                label={`${unit} ${formatPlain(row.value, 2)}`}
                onClick={() => list.remove([row.id], unit === "Note" ? "Note" : "Punkte")}
              />
            </li>
          ))}
        </ul>
      )}
      <form
        className="tool-form"
        onSubmit={(event) => {
          event.preventDefault();
          const name = (chosen ?? subject).trim();
          if (!name || value === null) return;
          if (
            !list.add({
              subject: subjects.find((one) => one.toLowerCase() === name.toLowerCase()) ?? name,
              value,
              weight: Number(weight),
              date: calendarDate(),
            })
          )
            return;
          feedbackSuccess();
          setTyped("");
        }}
      >
        {!chosen && (
          <label className="tool-field">
            Fach
            <input
              required
              maxLength={60}
              list="tool-subjects"
              value={subject}
              placeholder="Mathe"
              onChange={(event) => setSubject(event.target.value)}
            />
            <datalist id="tool-subjects">
              {[...new Set([...subjects, ...lessonNames(userId)])].map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </label>
        )}
        <label className="tool-field">
          {unit}
          <input
            required
            inputMode={system === "points" ? "numeric" : "text"}
            maxLength={5}
            value={typed}
            placeholder={system === "points" ? "11" : "2+"}
            aria-invalid={typed !== "" && value === null}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        <Choice label="Gewicht" value={weight} options={WEIGHTS} onChange={setWeight} />
        <button type="submit" className="tool-main" disabled={value === null}>
          {unit === "Note" ? "Note eintragen" : "Punkte eintragen"}
        </button>
      </form>
      {list.error && <p role="alert">{list.error}</p>}
      {chosen && (
        <section>
          <h3>Welche Note brauche ich noch?</h3>
          <label className="tool-field">
            Gewünschter Durchschnitt
            <input
              inputMode="decimal"
              maxLength={4}
              value={goal}
              placeholder={system === "points" ? "10" : "2,0"}
              onChange={(event) => setGoal(event.target.value)}
            />
          </label>
          {wanted && (
            <p className="tool-line" role="status">
              {wanted.state === "impossible"
                ? "Mit der nächsten Note allein geht das nicht mehr."
                : wanted.state === "safe"
                  ? "Das hast du sicher, egal was kommt."
                  : system === "points"
                    ? `Du brauchst mindestens ${Math.ceil(wanted.value)} Punkte.`
                    : `Du brauchst eine ${formatPlain(Math.floor(wanted.value * 100) / 100, 2)} oder besser.`}{" "}
              {wanted.state === "possible" &&
                `Gerechnet mit dem Gewicht „${WEIGHTS.find(([id]) => id === weight)![1]}“.`}
            </p>
          )}
        </section>
      )}
    </>
  );
}
function lessonNames(userId: string): string[] {
  try {
    return readTimetable(window.localStorage, userId).map(({ title }) => title);
  } catch {
    return [];
  }
}

const EXAMPLE = "Photosynthese: Pflanzen machen aus Licht Zucker\nHauptstadt von Peru = Lima";
export function CardsTool({ userId, close }: ToolProps) {
  const ask = useAskMira(userId);
  const [text, setText] = useState("");
  const [deck, setDeck] = useState("");
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const { cards, skipped } = parseCards(text);
  return (
    <>
      <label className="tool-field">
        Deine Notizen, je Zeile eine Karte
        <textarea
          rows={6}
          value={text}
          maxLength={20_000}
          placeholder={EXAMPLE}
          onChange={(event) => {
            setText(event.target.value);
            setMessage(null);
          }}
        />
      </label>
      {cards.length > 0 && (
        <>
          <ul className="tool-cards" aria-label="Vorschau">
            {cards.slice(0, 6).map((card, index) => (
              <li key={index}>
                <strong>{card.front}</strong>
                <span>{card.back}</span>
              </li>
            ))}
          </ul>
          <label className="tool-field">
            Stapel
            <input
              maxLength={80}
              value={deck}
              placeholder="Allgemein"
              onChange={(event) => setDeck(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="tool-main"
            onClick={() => {
              try {
                addFlashcards(userId, getAloOwnerEpoch(), deck.trim() || "Allgemein", cards);
                feedbackSuccess();
                setText("");
                setMessage({ text: `${cards.length} Karten gespeichert.` });
              } catch (error) {
                setMessage({
                  text: error instanceof Error ? error.message : "Nicht gespeichert.",
                  error: true,
                });
              }
            }}
          >
            {cards.length === 1 ? "1 Karte speichern" : `${cards.length} Karten speichern`}
          </button>
        </>
      )}
      {text.trim() && skipped > 0 && (
        <p className="tool-note">
          {skipped === 1 ? "1 Zeile hat" : `${skipped} Zeilen haben`} keine Trennung und{" "}
          {skipped === 1 ? "wird" : "werden"} ausgelassen. Schreibe „Frage: Antwort“ oder „Frage =
          Antwort“.
        </p>
      )}
      {message && <p role={message.error ? "alert" : "status"}>{message.text}</p>}
      <div className="tool-actions">
        <button
          type="button"
          onClick={() => {
            close();
            void ask("Mach aus dem Foto Lernkarten mit kurzer Frage und kurzer Antwort.");
          }}
        >
          <Camera aria-hidden="true" /> Aus Foto mit Mira
        </button>
        <button
          type="button"
          onClick={() => {
            close();
            window.dispatchEvent(
              new CustomEvent("alo-open-workspace", {
                cancelable: true,
                detail: { userId, tab: "personal-tools" },
              }),
            );
          }}
        >
          Karten lernen
        </button>
      </div>
    </>
  );
}

export function FreeTimeTool({ userId, start }: ToolProps) {
  const today = calendarDate();
  const [date, setDate] = useState(() =>
    /^\d{4}-\d{2}-\d{2}$/.test(start ?? "") ? start! : today,
  );
  const [plan] = useState(() => {
    try {
      return {
        lessons: readTimetable(window.localStorage, userId),
        appointments: readCalendar(userId),
      };
    } catch {
      return null;
    }
  });
  if (!plan) return <p role="alert">Stundenplan oder Kalender sind gerade nicht lesbar.</p>;
  const day = new Date(`${date}T12:00:00`);
  const lessons = timetableEntriesForDay(plan.lessons, timetableDayIndex(day));
  const appointments = plan.appointments.filter((entry) => entry.date === date);
  const now = new Date();
  const from =
    date === today && now.getHours() >= 8
      ? `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
      : "08:00";
  const spans = from < "21:00" ? freeSpans(lessons, appointments, { from }) : [];
  const move = (days: number) => {
    const next = new Date(day);
    next.setDate(next.getDate() + days);
    setDate(calendarDate(next));
  };
  return (
    <>
      <div className="tool-day">
        <button type="button" aria-label="Tag davor" onClick={() => move(-1)}>
          <ChevronLeft aria-hidden="true" />
        </button>
        <strong aria-live="polite">
          {day.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}
        </strong>
        <button type="button" aria-label="Tag danach" onClick={() => move(1)}>
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
      <ol className="tool-timeline">
        {[
          ...spans.map((span) => ({ ...span, name: "Frei", free: true })),
          ...lessons.map((one) => ({
            start: one.start,
            end: one.end,
            name: one.title,
            free: false,
          })),
          ...appointments.map((one) => ({
            start: one.time,
            end: "",
            name: one.title,
            free: false,
          })),
        ]
          .sort((a, b) => a.start.localeCompare(b.start))
          .map((slot, index) => (
            <li key={index} data-free={slot.free || undefined}>
              <span>
                {slot.start}
                {slot.end && ` bis ${slot.end}`}
              </span>
              <strong>{slot.name}</strong>
            </li>
          ))}
      </ol>
      {!spans.length && (
        <p className="tool-line">An diesem Tag ist keine freie halbe Stunde mehr.</p>
      )}
      <p className="tool-note">
        Zwischen 8 und 21 Uhr, aus deinem Stundenplan und Kalender. Termine zählen als eine Stunde.
      </p>
    </>
  );
}
