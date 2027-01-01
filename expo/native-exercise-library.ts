import { searchExerciseCatalog, onlyFavoriteExercises } from "./exercise-catalog";
import { findSkills, lastSets, pathProgress, type LoggedSet } from "./exercise-library";
import { CALI_PATHS } from "./cali-paths";

export type Exercise = {
  id: string;
  name: string;
  description: string | null;
  unit: "reps" | "seconds";
  detection_type: "touch" | "motion_vertical" | "timer" | "combo";
};

type Bests = Record<string, number>;
type ReadResult<T> = { data: T | null; error?: unknown };
type LibraryData = {
  exercises: Exercise[];
  bests: Bests | null;
  sets: LoggedSet[];
  setsUnavailable: boolean;
};

const validId = (id: unknown): id is string =>
  typeof id === "string" &&
  /^[A-Za-z0-9_.-]{1,120}$/.test(id) &&
  !Object.hasOwn(Object.prototype, id);

const validCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function validExerciseFavorites(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= 12 &&
    value.every(validId) &&
    new Set(value).size === value.length
  );
}

export function toggleNativeExerciseFavorite(ids: string[], id: string) {
  if (!validExerciseFavorites(ids) || !validId(id)) return ids;
  return ids.includes(id) ? ids.filter((entry) => entry !== id) : [id, ...ids].slice(0, 12);
}

export function nativeCaliPath(id: unknown) {
  return typeof id === "string" && CALI_PATHS.some((path) => path.id === id) ? id : null;
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function exercise(row: unknown): Exercise {
  if (
    !record(row) ||
    !validId(row.id) ||
    typeof row.name !== "string" ||
    !row.name.trim() ||
    !(row.description === null || typeof row.description === "string") ||
    (row.unit !== "reps" && row.unit !== "seconds") ||
    !["touch", "motion_vertical", "timer", "combo"].includes(String(row.detection_type))
  )
    throw Error("Invalid exercise row");
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    unit: row.unit,
    detection_type: row.detection_type as Exercise["detection_type"],
  };
}

// Never turn a source failure into a claim of zero or no prior training.
export function nativeExerciseLibraryData(
  catalog: ReadResult<unknown>,
  profile: ReadResult<unknown>,
  history: ReadResult<unknown>,
): LibraryData {
  if (catalog.error || !Array.isArray(catalog.data)) throw Error("Exercise catalog unavailable");
  const exercises = catalog.data.map(exercise);
  if (new Set(exercises.map((item) => item.id)).size !== exercises.length)
    throw Error("Duplicate exercise");
  const known = new Set(exercises.map((item) => item.id));
  const own = profile.data;
  let bests: Bests | null = null;
  if (
    !profile.error &&
    record(own) &&
    (own.personal_bests === null || record(own.personal_bests))
  ) {
    const values = Object.entries(own.personal_bests ?? {});
    if (
      values.every(([id, value]) => validId(id) && validCount(value)) &&
      (own.best_count === null || validCount(own.best_count))
    ) {
      bests = Object.fromEntries(values) as Bests;
      if (validCount(own.best_count) && own.best_count && !bests.pushup)
        bests.pushup = own.best_count;
    }
  }
  const sets: LoggedSet[] = [];
  let setsUnavailable = !!history.error || !Array.isArray(history.data);
  if (!setsUnavailable && Array.isArray(history.data)) {
    for (const row of history.data) {
      if (
        !record(row) ||
        !validId(row.exercise_id) ||
        !validCount(row.count) ||
        typeof row.created_at !== "string" ||
        !Number.isFinite(Date.parse(row.created_at))
      ) {
        // Keep valid rows, but never state that the full history was available.
        setsUnavailable = true;
        continue;
      }
      if (known.has(row.exercise_id))
        sets.push({ exercise_id: row.exercise_id, count: row.count, created_at: row.created_at });
    }
  }
  return { exercises, bests, sets, setsUnavailable };
}

export function nativeExerciseView(
  data: LibraryData,
  query: string,
  favoriteIds: string[],
  favoritesOnly: boolean,
) {
  const standard = data.exercises.filter((entry) => !entry.id.startsWith("cali_"));
  const last = lastSets(data.sets);
  const newest = standard
    .filter((entry) => last[entry.id])
    .sort((a, b) => last[b.id].created_at.localeCompare(last[a.id].created_at))[0];
  const found = onlyFavoriteExercises(
    searchExerciseCatalog(standard, query),
    favoriteIds,
    favoritesOnly,
  );
  const skills = favoritesOnly ? [] : findSkills(query);
  const paths = pathProgress(data.bests);
  return {
    standard,
    last,
    next: newest ?? standard[0],
    found,
    skills,
    paths,
    filtering: !!query.trim() || favoritesOnly,
    hits: found.length + skills.length,
    mastered: data.bests ? paths.reduce((sum, path) => sum + (path.mastered ?? 0), 0) : null,
    steps: paths.reduce((sum, path) => sum + path.steps.length, 0),
  };
}
