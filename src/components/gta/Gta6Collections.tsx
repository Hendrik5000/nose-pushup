import { useId, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronRight, Minus, Plus, X } from "lucide-react";
import { AloDisclosureSummary } from "@/components/alo/AloDisclosureSummary";
import {
  GTA6_GOAL_COUNT,
  GTA6_GOAL_GROUPS,
  GTA6_GOALS,
  type Gta6Goal,
  type Gta6GoalGroup,
} from "@/lib/gta6-completion";
import {
  formatGta6Count,
  gta6GoalMax,
  gta6GoalsDone,
  gta6GoalStep,
  gta6GoalValue,
  gta6StoryDone,
  setGta6Goal,
} from "@/lib/gta6-guide";
import {
  addGta6Collectible,
  GTA6_COLLECTIBLE_CATEGORIES,
  removeGta6Collectible,
  toggleGta6Collectible,
  type Gta6Progress,
} from "@/lib/gta6-progress";
import { GTA6_STORY_TOTAL } from "@/lib/gta6-story";
import { CheckRow, Meter, SectionBanner, Segments } from "./gta6-parts";
import type { Gta6Mutate } from "./gta6-sections";

type Gta6CollectionsProps = {
  progress: Gta6Progress;
  mutate: Gta6Mutate;
};

const filters = [
  ["Alle", "Alle"],
  ...GTA6_GOAL_GROUPS.map((group) => [group, group] as const),
] as readonly (readonly ["Alle" | Gta6GoalGroup, string])[];

export function Gta6Collections({ progress, mutate }: Gta6CollectionsProps) {
  const [group, setGroup] = useState<"Alle" | Gta6GoalGroup>("Alle");
  const story = gta6StoryDone(progress);
  const done = gta6GoalsDone(progress);
  return (
    <div className="gta-stack">
      <SectionBanner
        title="100 %"
        value={`${done} von ${GTA6_GOAL_COUNT} Punkten geschafft`}
        region="leonida-keys"
        phase="day"
      />
      <Segments label="Bereich der Liste" options={filters} value={group} onChange={setGroup} />
      {GTA6_GOAL_GROUPS.filter((entry) => group === "Alle" || group === entry).map((entry) => (
        <section key={entry} aria-label={entry} className="gta-panel gta-goals">
          <h3 className="gta-subhead">{entry}</h3>
          <ul>
            {entry === "Aktivitäten" && (
              <li className="gta-goal" data-done={story === GTA6_STORY_TOTAL || undefined}>
                <Link to="/gta6" hash="missions" className="gta-goal-link">
                  <span>
                    <strong>Story durchspielen</strong>
                    <small>
                      {story} von {GTA6_STORY_TOTAL} Missionen
                    </small>
                  </span>
                  <ChevronRight size={18} aria-hidden="true" />
                </Link>
                <Meter value={story} max={GTA6_STORY_TOTAL} />
              </li>
            )}
            {GTA6_GOALS.filter((goal) => goal.group === entry).map((goal) => (
              <GoalRow key={goal.id} goal={goal} progress={progress} mutate={mutate} />
            ))}
          </ul>
        </section>
      ))}
      <p className="gta-note">
        Die Liste erscheint im Spiel erst nach der Story, zählt aber von Anfang an mit. Verpassen
        kannst du dafür nichts.
      </p>
      <OwnCollectibles progress={progress} mutate={mutate} />
    </div>
  );
}

function GoalRow({ goal, progress, mutate }: Gta6CollectionsProps & { goal: Gta6Goal }) {
  const id = useId();
  const value = gta6GoalValue(progress, goal);
  const [draft, setDraft] = useState<string | null>(null);
  const done = value >= goal.target;
  const step = gta6GoalStep(goal);
  const set = (next: number) => mutate((entry) => setGta6Goal(entry, goal.id, next));
  // Abgehakte Modelle aus der Fahrzeugliste zählen immer mit, darunter geht es nicht.
  const floor = goal.id === "vehicles" ? progress.guide.vehicles.length : 0;
  const commit = () => {
    if (draft !== null) set(Math.max(floor, Number(draft.replace(/\D/g, "")) || 0));
    setDraft(null);
  };
  return (
    <li className="gta-goal" data-done={done || undefined}>
      <div>
        <label htmlFor={id}>
          <strong>{goal.label}</strong>
          <small>{goal.hint}</small>
        </label>
        <span className="gta-goal-target">
          {done && <Check size={15} strokeWidth={3} aria-hidden="true" />}
          {done
            ? "Geschafft"
            : `Ziel ${formatGta6Count(goal, goal.target)}${goal.total && goal.total !== goal.target ? ` von ${goal.total}` : ""}`}
        </span>
      </div>
      <div className="gta-counter">
        <button
          type="button"
          aria-label={`${goal.label}: weniger`}
          disabled={value <= floor}
          onClick={() => set(Math.max(floor, value - step))}
        >
          <Minus size={17} aria-hidden="true" />
        </button>
        <input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          data-wide={goal.money}
          value={draft ?? formatGta6Count(goal, value)}
          onFocus={(event) => {
            setDraft(value ? String(value) : "");
            const field = event.currentTarget;
            requestAnimationFrame(() => field.select());
          }}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
        <button
          type="button"
          aria-label={`${goal.label}: mehr`}
          disabled={value >= gta6GoalMax(goal)}
          onClick={() => set(value + step)}
        >
          <Plus size={17} aria-hidden="true" />
        </button>
      </div>
      <Meter value={value} max={goal.target} />
    </li>
  );
}

function OwnCollectibles({ progress, mutate }: Gta6CollectionsProps) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>(GTA6_COLLECTIBLE_CATEGORIES[0]);
  const found = progress.collectibles.filter((entry) => entry.found).length;
  return (
    <details className="gta-panel">
      <AloDisclosureSummary
        title="Eigene Fundliste"
        meta={progress.collectibles.length ? `${found}/${progress.collectibles.length}` : undefined}
      />
      <form
        className="gta-form"
        aria-label="Fundstück hinzufügen"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          mutate((draft) => addGta6Collectible(draft, name, category));
          setName("");
        }}
      >
        <label className="sr-only" htmlFor="gta6-collectible-name">
          Name
        </label>
        <input
          id="gta6-collectible-name"
          placeholder="Zum Beispiel: Paket am Pier"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <label className="sr-only" htmlFor="gta6-collectible-category">
          Kategorie
        </label>
        <select
          id="gta6-collectible-category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          {GTA6_COLLECTIBLE_CATEGORIES.map((entry) => (
            <option key={entry} value={entry}>
              {entry}
            </option>
          ))}
        </select>
        <button type="submit" className="gta-primary" disabled={!name.trim()}>
          Hinzufügen
        </button>
      </form>
      {progress.collectibles.length === 0 ? (
        <p className="gta-note">Hier ist Platz für alles, was du im Spiel selbst suchst.</p>
      ) : (
        <ul className="gta-rows">
          {progress.collectibles.map((entry) => (
            <li key={entry.id} className="gta-row-with-action">
              <CheckRow
                done={entry.found}
                onToggle={() => mutate((draft) => toggleGta6Collectible(draft, entry.id))}
                title={entry.name}
                detail={entry.category}
              />
              <button
                type="button"
                className="gta-icon-button"
                aria-label={`Fundstück ${entry.name} löschen`}
                onClick={() => mutate((draft) => removeGta6Collectible(draft, entry.id))}
              >
                <X size={17} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
