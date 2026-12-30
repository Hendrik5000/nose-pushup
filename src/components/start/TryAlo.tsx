import { useState, type CSSProperties } from "react";
import { ArrowRight, Dumbbell, PawPrint, Utensils } from "lucide-react";
import { MiraMascot } from "@/components/mira/MiraMascot";
import { readMeal } from "@/lib/foods";
import { MIRA_MASCOTS, type MiraMascotId } from "@/lib/mira-mascot";
import { PET_JOINS } from "@/lib/pet-life";
import "@/components/mira/pet.css";
import "./try-alo.css";

const PARTS = [
  { id: "move", label: "Training", Icon: Dumbbell },
  { id: "food", label: "Essen", Icon: Utensils },
  { id: "pet", label: "Begleiter", Icon: PawPrint },
] as const;
type Part = (typeof PARTS)[number]["id"];

const GOAL = 10;
const MEALS = ["Müsli mit Milch", "2 Brötchen mit Käse", "200 g Quark und Banane"];
const PETS = MIRA_MASCOTS.filter(({ id }) => PET_JOINS[id] === 0);
const LATER = MIRA_MASCOTS.length - PETS.length;
const whole = (value: number) => Math.round(value).toLocaleString("de-DE");

/** A first day in Alo without an account. It counts and reads like the real thing and keeps nothing. */
export function TryAlo({ onKeep }: { onKeep: () => void }) {
  const [part, setPart] = useState<Part>("move");
  const [count, setCount] = useState(0);
  const [words, setWords] = useState("");
  const [pet, setPet] = useState<MiraMascotId>("mochi");
  const meal = readMeal(words);
  const energy = meal.found.reduce((sum, { food, grams }) => sum + (food.kcal * grams) / 100, 0);
  const name = MIRA_MASCOTS.find(({ id }) => id === pet)!.label;
  const said =
    count >= GOAL
      ? `${count} Liegestütze. ${name} ist stolz auf dich.`
      : count > 0
        ? `${name} zählt mit: noch ${GOAL - count} bis ${GOAL}.`
        : energy > 0
          ? `${name} hat mitgeschrieben.`
          : `${name} ist startklar. Und du?`;

  return (
    <section className="try-alo" aria-label="Alo ausprobieren">
      <div className="try-alo-stage">
        <span className="try-alo-pet" key={`${pet}-${count >= GOAL}`}>
          <MiraMascot
            variant={pet}
            emotion={count > 0 || energy > 0 ? "happy" : "idle"}
            waving={count >= GOAL}
            level={1}
          />
        </span>
        <p role="status">{said}</p>
      </div>
      <div className="try-alo-panel">
        <div className="try-alo-parts" role="group" aria-label="Was möchtest du ausprobieren?">
          {PARTS.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-pressed={part === id} onClick={() => setPart(id)}>
              <Icon aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {part === "move" && (
          <button
            type="button"
            className="try-alo-count"
            aria-label={`Tippe für jeden Liegestütz, bisher ${count}`}
            onClick={() => setCount((value) => value + 1)}
            style={{ "--done": Math.min(1, count / GOAL) } as CSSProperties}
          >
            <strong key={count}>{count}</strong>
            <span>Tippe für jeden Liegestütz</span>
          </button>
        )}

        {part === "food" && (
          <div className="try-alo-food">
            <label htmlFor="try-alo-meal">Was gab es heute?</label>
            <textarea
              id="try-alo-meal"
              rows={1}
              maxLength={200}
              value={words}
              placeholder="Schreib es einfach auf"
              onChange={(event) => setWords(event.target.value)}
            />
            {meal.found.length > 0 ? (
              <ul aria-label="Erkannt">
                {meal.found.map(({ food, grams }, index) => (
                  <li key={index}>
                    <span>{food.name}</span>
                    <small>
                      {whole(grams)} g, {whole((food.kcal * grams) / 100)} kcal
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="try-alo-examples">
                {MEALS.map((example) => (
                  <button key={example} type="button" onClick={() => setWords(example)}>
                    {example}
                  </button>
                ))}
              </div>
            )}
            {words.trim() !== "" && meal.unknown.length > 0 && (
              <p>„{meal.unknown.join(", ")}“ kenne ich noch nicht.</p>
            )}
          </div>
        )}

        {part === "pet" && (
          <div className="try-alo-pets">
            <div role="group" aria-label="Begleiter wählen">
              {PETS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  className="pet-choice"
                  data-mascot={id}
                  aria-pressed={pet === id}
                  onClick={() => setPet(id)}
                >
                  <MiraMascot variant={id} emotion="idle" />
                  {label}
                </button>
              ))}
            </div>
            <p>{LATER} weitere kommen mit deinen Trainings dazu.</p>
          </div>
        )}

        <button type="button" className="try-alo-keep" onClick={onKeep}>
          Mit Konto loslegen <ArrowRight aria-hidden="true" />
        </button>
        <p className="try-alo-note">Nur zum Ausprobieren, hier wird nichts gespeichert.</p>
      </div>
    </section>
  );
}
