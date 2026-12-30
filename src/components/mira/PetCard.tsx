import { useEffect, useState, type CSSProperties } from "react";
import { Heart } from "lucide-react";
import { usePetLife } from "@/hooks/usePetLife";
import { feedbackPick } from "@/lib/feedback";
import { MIRA_MASCOTS } from "@/lib/mira-mascot";
import { PET_JOINS } from "@/lib/pet-life";
import { MiraMascot } from "./MiraMascot";
import { useMiraMascotPreference } from "./MiraCompanion";
import "./pet.css";

const trainings = (count: number) => `${count} ${count === 1 ? "Training" : "Trainings"}`;

/** The chosen pet with its mood. Both come from real trainings; touching it is just for fun. */
export function PetCard({ userId }: { userId: string }) {
  const { mascot, nickname } = useMiraMascotPreference(userId);
  const life = usePetLife(userId);
  const [touched, setTouched] = useState(0);
  useEffect(() => {
    if (!touched) return;
    const timer = window.setTimeout(() => setTouched(0), 1200);
    return () => window.clearTimeout(timer);
  }, [touched]);
  const name = nickname || MIRA_MASCOTS.find(({ id }) => id === mascot)!.label;
  const known = life !== null && life !== "failed" ? life : null;
  return (
    <section
      className="pet-card"
      data-mascot={mascot}
      data-mood={known?.mood.id}
      aria-label={`Alo Pet ${name}`}
    >
      <button
        type="button"
        className="pet-stage"
        aria-label={`${name} streicheln`}
        onClick={() => {
          feedbackPick();
          setTouched((count) => count + 1);
        }}
      >
        <MiraMascot
          key={touched}
          variant={mascot}
          emotion={touched ? "happy" : (known?.mood.emotion ?? "idle")}
          waving={touched > 0}
          level={known?.stage.level}
          asleep={known?.mood.id === "sleepy"}
        />
        {known?.mood.id === "sleepy" && !touched && (
          <span className="pet-sleep" aria-hidden="true">
            <i>z</i>
            <i>z</i>
            <i>z</i>
          </span>
        )}
        {touched > 0 && (
          <span className="pet-hearts" key={`hearts-${touched}`} aria-hidden="true">
            <Heart />
            <Heart />
            <Heart />
          </span>
        )}
      </button>
      <div className="pet-words">
        <p className="pet-name">{name}</p>
        {known ? (
          <>
            <strong>{known.mood.title}</strong>
            <p>{known.mood.text}</p>
            <div className="pet-way">
              <span>{known.stage.label}</span>
              <i aria-hidden="true" style={{ "--share": known.stage.way } as CSSProperties} />
              <small>
                {known.stage.next
                  ? `Noch ${trainings(known.stage.next.missing)} bis „${known.stage.next.label}“`
                  : `${trainings(known.workouts)} zusammen geschafft`}
              </small>
            </div>
          </>
        ) : (
          <p role="status">
            {life === "failed"
              ? "Eure Trainings konnten gerade nicht geladen werden."
              : "Gleich da …"}
          </p>
        )}
      </div>
    </section>
  );
}

/** The pet at the end of a training, and who has just joined. */
export function PetCheer({ userId }: { userId: string }) {
  const { mascot, nickname, ready } = useMiraMascotPreference(userId);
  const life = usePetLife(userId);
  if (!ready || life === null || life === "failed") return null;
  const joined = MIRA_MASCOTS.find(
    ({ id }) => PET_JOINS[id] > 0 && PET_JOINS[id] === life.workouts,
  );
  const shown = joined?.id ?? mascot;
  const name = joined?.label ?? (nickname || MIRA_MASCOTS.find(({ id }) => id === mascot)!.label);
  return (
    <div className="pet-cheer" data-mascot={shown}>
      <MiraMascot variant={shown} emotion="happy" size="choice" waving level={life.stage.level} />
      <p>
        <strong>{joined ? `${name} ist jetzt dabei` : `${name} freut sich mit dir`}</strong>
        <span>
          {joined
            ? "Du findest das neue Alo Pet in Miras Einstellungen."
            : `Euer ${life.workouts}. Training zusammen`}
        </span>
      </p>
    </div>
  );
}
