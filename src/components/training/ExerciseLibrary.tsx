import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Dumbbell, Hand, Play, Search, Smartphone, Star, Timer, X, Zap } from "lucide-react";
import { getFavoriteExercises, toggleFavoriteExercise } from "@/lib/extra-features";
import { searchExerciseCatalog } from "@/lib/exercise-catalog";
import {
  amount,
  daysAgo,
  findSkills,
  lastSets,
  pathProgress,
  type LoggedSet,
} from "@/lib/exercise-library";
import type { DetectionType, ExerciseMeta } from "@/lib/exercises";
import { ExerciseFigure, hasFigure } from "./ExerciseFigure";
import "./exercise-library.css";

const COUNTED_BY: Record<DetectionType, { label: string; Icon: typeof Hand }> = {
  touch: { label: "Nase", Icon: Hand },
  motion_vertical: { label: "Sensor", Icon: Smartphone },
  timer: { label: "Stoppuhr", Icon: Timer },
  combo: { label: "Nase und Sprung", Icon: Zap },
};

const Figure = ({ id }: { id: string }) => (
  <span className="alo-exercise-stage">
    {hasFigure(id) ? <ExerciseFigure id={id} /> : <Dumbbell aria-hidden="true" />}
  </span>
);

/** The best of an exercise, or why there is none to show. */
function Best({ best, unit }: { best: number | null; unit: ExerciseMeta["unit"] }) {
  if (best === null) return <span className="alo-exercise-none">Bestwert nicht geladen</span>;
  if (best === 0) return <span className="alo-exercise-none">Noch kein Bestwert</span>;
  return (
    <span className="alo-exercise-best">
      <span>Bestwert</span> <b>{amount(best, unit)}</b>
    </span>
  );
}

/** One tap back into the exercise that was trained last, or into the first one. */
function Next({
  exercise,
  last,
  best,
}: {
  exercise: ExerciseMeta;
  last: LoggedSet | undefined;
  best: number;
}) {
  const unit = exercise.unit === "seconds" ? "" : " Wiederholungen";
  return (
    <Link
      to="/workout/$exerciseId"
      params={{ exerciseId: exercise.id }}
      className="alo-exercise-next"
      data-figure-card=""
    >
      <Figure id={exercise.id} />
      <span className="alo-exercise-next-text">
        <span>{last ? "Weiter mit" : "Dein Start"}</span>
        <strong>{exercise.name}</strong>
        <span>
          {last
            ? `Zuletzt ${daysAgo(last.created_at)}: ${amount(last.count, exercise.unit)}${unit}`
            : best > 0
              ? `Bestwert ${amount(best, exercise.unit)}`
              : exercise.description}
        </span>
      </span>
      <span className="alo-exercise-go">
        <Play aria-hidden="true" />
        Starten
      </span>
    </Link>
  );
}

function ExerciseCard({
  exercise,
  best,
  last,
  favorite,
  onFavorite,
}: {
  exercise: ExerciseMeta;
  best: number | null;
  last: LoggedSet | undefined;
  favorite: boolean;
  onFavorite: () => void;
}) {
  const { label, Icon } = COUNTED_BY[exercise.detection_type];
  return (
    <li className="alo-exercise-card" data-figure-card="">
      <Link to="/workout/$exerciseId" params={{ exerciseId: exercise.id }}>
        <Figure id={exercise.id} />
        <strong>{exercise.name}</strong>
        <span className="alo-exercise-how">
          <Icon aria-hidden="true" />
          <span className="sr-only">Gezählt mit </span>
          {label}
        </span>
        <Best best={best} unit={exercise.unit} />
        {last && <span className="alo-exercise-last">Zuletzt {daysAgo(last.created_at)}</span>}
      </Link>
      <button
        type="button"
        aria-pressed={favorite}
        aria-label={`${exercise.name} als Favorit`}
        onClick={onFavorite}
      >
        <Star aria-hidden="true" />
      </button>
    </li>
  );
}

/**
 * Everything there is to train, once for all design styles: what comes next, the exercises and the
 * calisthenics paths. The page around it brings its own heading.
 */
export function ExerciseLibrary({
  exercises,
  bests,
  sets,
}: {
  exercises: readonly ExerciseMeta[];
  /** null while the bests are unknown: then the page claims none. */
  bests: Record<string, number> | null;
  sets: readonly LoggedSet[];
}) {
  const [query, setQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState(getFavoriteExercises);

  const standard = exercises.filter((exercise) => !exercise.id.startsWith("cali_"));
  const found = searchExerciseCatalog(standard, query).filter(
    (exercise) => !favoritesOnly || favorites.includes(exercise.id),
  );
  const skills = favoritesOnly ? [] : findSkills(query);
  const filtering = !!query.trim() || favoritesOnly;
  const hits = found.length + skills.length;

  const last = lastSets(sets);
  const newest = standard
    .filter((exercise) => last[exercise.id])
    .sort((a, b) => last[b.id].created_at.localeCompare(last[a.id].created_at))[0];
  const next = newest ?? standard[0];
  const paths = pathProgress(bests);
  const mastered = paths.reduce((sum, path) => sum + (path.mastered ?? 0), 0);
  const steps = paths.reduce((sum, path) => sum + path.steps.length, 0);

  return (
    <div className="alo-exercises">
      <div className="alo-exercise-tools">
        <label>
          <Search aria-hidden="true" />
          <input
            type="search"
            autoComplete="off"
            aria-label="Übungen durchsuchen"
            value={query}
            maxLength={80}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Übung oder Skill"
          />
        </label>
        <button
          type="button"
          aria-pressed={favoritesOnly}
          aria-label="Nur Favoriten"
          title="Nur Favoriten"
          onClick={() => setFavoritesOnly((on) => !on)}
        >
          <Star aria-hidden="true" />
        </button>
      </div>
      <div className="alo-exercise-hits" data-shown={filtering || undefined}>
        <span role="status">{hits} Treffer</span>
        {filtering && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setFavoritesOnly(false);
            }}
          >
            <X aria-hidden="true" />
            Filter zurücksetzen
          </button>
        )}
      </div>

      {!filtering && next && (
        <Next exercise={next} last={last[next.id]} best={bests?.[next.id] ?? 0} />
      )}

      {hits === 0 && (
        <p className="alo-exercise-empty">
          {favoritesOnly && favorites.length === 0
            ? "Noch keine Favoriten markiert. Tippe bei einer Übung auf den Stern."
            : "Keine passende Übung gefunden."}
        </p>
      )}

      {found.length > 0 && (
        <section aria-labelledby="alo-exercise-all">
          <h2 id="alo-exercise-all">{favoritesOnly ? "Favoriten" : "Alle Übungen"}</h2>
          <ul data-rise="" className="alo-exercise-grid">
            {found.map((exercise) => (
              <ExerciseCard
                key={exercise.id}
                exercise={exercise}
                best={bests && (bests[exercise.id] ?? 0)}
                last={last[exercise.id]}
                favorite={favorites.includes(exercise.id)}
                onFavorite={() => setFavorites(toggleFavoriteExercise(exercise.id))}
              />
            ))}
          </ul>
        </section>
      )}

      {skills.length > 0 && (
        <section aria-labelledby="alo-exercise-skills">
          <h2 id="alo-exercise-skills">Skills</h2>
          <ul className="alo-exercise-skills">
            {skills.map(({ skill, pathId, pathName, step }) => (
              <li key={skill.id}>
                <Link to="/calisthenics" search={{ path: pathId }}>
                  <strong>{skill.name}</strong>
                  <span>
                    {pathName}, Stufe {step}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!filtering && (
        <section aria-labelledby="alo-exercise-paths">
          <div className="alo-exercise-heading">
            <h2 id="alo-exercise-paths">Calisthenics</h2>
            <span>
              {bests ? mastered : "–"} von {steps} Skills
            </span>
          </div>
          <ul data-rise="" className="alo-exercise-paths">
            {paths.map((path) => (
              <li key={path.id} data-figure-card="">
                <Link to="/calisthenics" search={{ path: path.id }}>
                  <Figure id={path.id} />
                  <span className="alo-exercise-path-text">
                    <strong>{path.name}</strong>
                    <span>{path.next ? `Als Nächstes ${path.next}` : "Stand nicht geladen"}</span>
                    <span
                      className="alo-exercise-steps"
                      role="img"
                      aria-label={
                        path.mastered === null
                          ? `${path.steps.length} Stufen`
                          : `${path.mastered} von ${path.steps.length} Stufen geschafft`
                      }
                    >
                      {path.steps.map((step) => (
                        <i key={step.id} data-status={step.status ?? undefined} />
                      ))}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
