import { useEffect, useId, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { CountUp } from "@/components/alo/CountUp";
import { feedbackSuccess, feedbackTap } from "@/lib/feedback";
import {
  changeDay,
  FOOD_LOG_EVENT,
  foodEntry,
  foodWeek,
  MEALS,
  mealNow,
  readFoodLog,
  resized,
  total,
  usualFood,
  type FoodEntry,
  type FoodLog,
  type MealId,
  type Nutrients,
} from "@/lib/food-log";
import { findFoods, readMeal } from "@/lib/foods";
import { formatPlain } from "@/lib/format-number";
import { dateKeyOffset } from "@/lib/sleep-log";
import { offerUndo } from "@/lib/undo";
import { Choice, NumberField, RemoveButton, shortDate, type ToolProps } from "./ToolKit";
import "./food.css";

const NUTRIENTS = [
  ["protein", "Eiweiß"],
  ["carbs", "Kohlenhydrate"],
  ["fat", "Fett"],
] as const;
const gram = (value: number) => `${formatPlain(value, value < 10 ? 1 : 0)} g`;
const kcal = (value: number) => `${formatPlain(value)} kcal`;
const nameOfDay = (back: number) =>
  back === 0 ? "Heute" : back === 1 ? "Gestern" : shortDate(dateKeyOffset(back));

/** A diary of meals. It shows what was eaten and sets nobody a goal. */
export function FoodTool({ start }: ToolProps) {
  const [log, setLog] = useState<FoodLog>(readFoodLog);
  const [back, setBack] = useState(0);
  const [meal, setMeal] = useState<MealId>(mealNow);
  const [words, setWords] = useState(start ?? "");
  const [own, setOwn] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const field = useId();
  useEffect(() => {
    const refresh = () => setLog(readFoodLog());
    window.addEventListener(FOOD_LOG_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(FOOD_LOG_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const day = dateKeyOffset(back);
  const entries = log[day] ?? [];
  const sum = total(entries);
  const change = (how: (entries: readonly FoodEntry[]) => readonly FoodEntry[]) => {
    const saved = changeDay(day, how);
    setFailed(!saved);
    return saved;
  };
  const add = (rows: readonly FoodEntry[]) => {
    if (!rows.length || !change((all) => [...all, ...rows])) return false;
    feedbackSuccess();
    return true;
  };
  const remove = (entry: FoodEntry) => {
    if (!change((all) => all.filter(({ id }) => id !== entry.id))) return;
    offerUndo(`${entry.name} gelöscht`, () => changeDay(day, (all) => [...all, entry]));
  };

  const read = readMeal(words);
  const unknown = read.unknown.join(", ");
  const close = unknown ? findFoods(read.unknown.at(-1)!, 5) : [];
  const usual = words.trim() ? [] : usualFood(log, meal);
  return (
    <>
      <div className="food-day">
        <button
          type="button"
          aria-label="Einen Tag zurück"
          disabled={back >= 119}
          onClick={() => setBack(back + 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <strong aria-live="polite">{nameOfDay(back)}</strong>
        <button
          type="button"
          aria-label="Einen Tag weiter"
          disabled={back === 0}
          onClick={() => setBack(back - 1)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
      <Sum sum={sum} empty={!entries.length} />

      <form
        className="food-write"
        onSubmit={(event) => {
          event.preventDefault();
          const rows = read.found.map(({ food, grams }) => foodEntry(food, grams, meal));
          // What it did not know stays in the field, so nothing gets lost unseen.
          if (add(rows)) setWords(unknown);
        }}
      >
        <Choice
          label="Mahlzeit"
          value={meal}
          options={MEALS.map(({ id, label }) => [id, label] as const)}
          onChange={setMeal}
        />
        <label className="tool-field" htmlFor={field}>
          Was gab es?
          <textarea
            id={field}
            rows={1}
            maxLength={400}
            value={words}
            placeholder="2 Brötchen mit Käse und 200 g Quark"
            onChange={(event) => {
              setWords(event.target.value);
              setOwn(null);
            }}
          />
        </label>
        {read.found.length > 0 && (
          <ul className="food-found" aria-label="Erkannt">
            {read.found.map(({ food, grams }, index) => (
              <li key={index}>
                <span>{food.name}</span>
                <small>
                  {gram(grams)}, {kcal((food.kcal * grams) / 100)}
                </small>
              </li>
            ))}
          </ul>
        )}
        {unknown && (
          <p className="tool-note" role="status">
            {close.length > 0 ? `Meinst du für „${unknown}“:` : `„${unknown}“ kenne ich nicht.`}
          </p>
        )}
        {close.length > 0 && (
          <div className="food-chips">
            {close.map((food) => (
              <button
                key={food.id}
                type="button"
                onClick={() => {
                  if (add([foodEntry(food, food.portion, meal)]))
                    setWords(
                      read.unknown.length > 1 || read.found.length
                        ? words.replace(read.unknown.at(-1)!, "").replace(/^[\s,]+|[\s,]+$/g, "")
                        : "",
                    );
                }}
              >
                {food.name}
              </button>
            ))}
          </div>
        )}
        {read.found.length > 0 && (
          <button type="submit" className="tool-main">
            {read.found.length === 1 ? "Eintragen" : `${read.found.length} eintragen`}
          </button>
        )}
        {unknown && own === null && (
          <button type="button" onClick={() => setOwn(read.unknown.at(-1)!)}>
            Eigene Werte eingeben
          </button>
        )}
      </form>
      {own !== null && (
        <OwnFood
          name={own}
          onSave={(food, grams) => {
            if (!add([foodEntry(food, grams, meal)])) return;
            setOwn(null);
            setWords("");
          }}
        />
      )}
      {usual.length > 0 && (
        <section>
          <h3>Oft gegessen</h3>
          <div className="food-chips">
            {usual.map((entry) => (
              <button
                key={entry.name}
                type="button"
                onClick={() => add([{ ...entry, id: crypto.randomUUID(), meal }])}
              >
                {entry.name}
              </button>
            ))}
          </div>
        </section>
      )}
      {failed && <p role="alert">Das ließ sich auf diesem Gerät nicht speichern.</p>}

      {MEALS.map(({ id, label }) => {
        const rows = entries.filter((entry) => entry.meal === id);
        if (!rows.length) return null;
        return (
          <section key={id} className="food-meal">
            <h3>
              {label} <small>{kcal(total(rows).kcal)}</small>
            </h3>
            <ul className="tool-rows">
              {rows.map((entry) => (
                <FoodRow
                  key={entry.id}
                  entry={entry}
                  onResize={(grams) =>
                    change((all) =>
                      all.map((row) => (row.id === entry.id ? resized(row, grams) : row)),
                    )
                  }
                  onRemove={() => remove(entry)}
                />
              ))}
            </ul>
          </section>
        );
      })}
      <Week log={log} day={day} onPick={setBack} />
      <p className="tool-note">
        Alle Werte sind gerundete Richtwerte und bleiben auf diesem Gerät. Wie viel dir guttut, ist
        bei jedem anders.
      </p>
    </>
  );
}

function Sum({ sum, empty }: { sum: Nutrients; empty: boolean }) {
  const all = sum.protein + sum.carbs + sum.fat || 1;
  if (empty) return <p className="food-sum">Noch nichts eingetragen.</p>;
  return (
    <div className="food-sum">
      <p>
        <strong>
          <CountUp value={sum.kcal} />
        </strong>{" "}
        kcal
      </p>
      <div className="food-share" aria-hidden="true">
        {NUTRIENTS.map(([id]) => (
          <i
            key={id}
            data-nutrient={id}
            style={{ "--share": (sum[id] / all).toFixed(3) } as CSSProperties}
          />
        ))}
      </div>
      <dl>
        {NUTRIENTS.map(([id, label]) => (
          <div key={id} data-nutrient={id}>
            <dt>{label}</dt>
            <dd>{gram(sum[id])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function FoodRow({
  entry,
  onResize,
  onRemove,
}: {
  entry: FoodEntry;
  onResize: (grams: number) => void;
  onRemove: () => void;
}) {
  // Small things in small steps, a plate in larger ones.
  const step = entry.grams <= 30 ? 5 : entry.grams <= 150 ? 10 : 50;
  const set = (grams: number) => {
    feedbackTap();
    onResize(Math.min(5000, Math.max(step, grams)));
  };
  return (
    <li>
      <span>
        <strong>{entry.name}</strong>
        <small>
          {gram(entry.grams)}, {kcal(entry.kcal)}
        </small>
      </span>
      <button
        type="button"
        aria-label={`Weniger ${entry.name}`}
        disabled={entry.grams <= step}
        onClick={() => set(entry.grams - step)}
      >
        <Minus aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={`Mehr ${entry.name}`}
        disabled={entry.grams >= 5000}
        onClick={() => set(entry.grams + step)}
      >
        <Plus aria-hidden="true" />
      </button>
      <RemoveButton label={entry.name} onClick={onRemove} />
    </li>
  );
}

function OwnFood({
  name: first,
  onSave,
}: {
  name: string;
  onSave: (food: Nutrients & { name: string }, grams: number) => void;
}) {
  const [name, setName] = useState(first);
  const [grams, setGrams] = useState(100);
  const [values, setValues] = useState<Nutrients>({ kcal: 100, protein: 0, carbs: 0, fat: 0 });
  const set = (part: Partial<Nutrients>) => setValues((before) => ({ ...before, ...part }));
  return (
    <section className="tool-form">
      <h3>Werte je 100 g, wie auf der Packung</h3>
      <label className="tool-field">
        Name
        <input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
      </label>
      <div className="tool-pair">
        <NumberField
          label="Energie"
          unit="kcal"
          value={values.kcal}
          onChange={(kcal) => set({ kcal })}
          step={10}
          min={0}
          max={900}
        />
        {NUTRIENTS.map(([id, label]) => (
          <NumberField
            key={id}
            label={label}
            unit="g"
            value={values[id]}
            onChange={(value) => set({ [id]: value })}
            step={1}
            min={0}
            max={100}
          />
        ))}
        <NumberField
          label="Gegessen"
          unit="g"
          value={grams}
          onChange={setGrams}
          step={10}
          min={1}
          max={5000}
        />
      </div>
      <button
        type="button"
        className="tool-main"
        disabled={!name.trim()}
        onClick={() => onSave({ name: name.trim(), ...values }, grams)}
      >
        Eintragen
      </button>
    </section>
  );
}

function Week({ log, day, onPick }: { log: FoodLog; day: string; onPick: (back: number) => void }) {
  const week = foodWeek(log);
  const most = Math.max(...week.map(({ sum }) => sum?.kcal ?? 0));
  if (week.filter(({ sum }) => sum).length < 2) return null;
  return (
    <section>
      <h3>Letzte sieben Tage</h3>
      <ol className="food-week">
        {week.map(({ day: date, sum }, index) => (
          <li key={date}>
            <button
              type="button"
              aria-pressed={date === day}
              aria-label={`${shortDate(date)}: ${sum ? kcal(sum.kcal) : "nichts eingetragen"}`}
              onClick={() => onPick(6 - index)}
            >
              <i
                aria-hidden="true"
                style={{ "--share": sum && most ? sum.kcal / most : 0 } as CSSProperties}
              />
              <span aria-hidden="true">
                {new Date(`${date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short" })}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
