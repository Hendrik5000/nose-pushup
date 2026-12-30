import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STREAK_COLUMNS } from "../src/lib/training-streak.ts";
import { test } from "node:test";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const profile = read("routes/_authenticated/profile-page-impl.tsx");
const history = read("components/WorkoutHistory.tsx");
const log = read("components/training/WorkoutLog.tsx");
const categoryRoute = read("routes/_authenticated/settings.$category.tsx");
const categoryRegistry = read("lib/profile-settings.ts");

test("category routes accept only declared settings pages and return safely to the hub", () => {
  assert.match(categoryRoute, /beforeLoad:[\s\S]*?isProfileSettingsCategory\(params\.category\)/);
  assert.match(categoryRoute, /throw redirect\(\{ to: "\/profile" \}\)/);
  assert.match(categoryRoute, /return <ProfilePage sectionId=\{category\} \/>/);
  assert.match(categoryRegistry, /value === "string"[\s\S]*?PROFILE_SETTINGS_CATEGORIES\.some/);
  assert.match(profile, /to="\/profile"[\s\S]*?aria-label="Zurück zu Einstellungen"/);
});

test("training records are fetched only for Training and Trainingsverlauf", () => {
  assert.match(profile, /const needsWorkouts = sectionId === "training";/);
  assert.match(
    profile,
    /const profileRequest = needsWorkouts[\s\S]*?select\(PROFILE_TRAINING_COLS\)[\s\S]*?select\(PROFILE_SETTINGS_COLS\)/,
  );
  assert.match(profile, /const workoutRequest = needsWorkouts[\s\S]*?from\("workouts"\)/);
  assert.match(profile, /case "training":[\s\S]*?<CoachPanel[\s\S]*?workouts=\{workouts\}/);
  assert.match(profile, /case "history":[\s\S]*?Letzte Trainings/);
  // The history loads its own rows, for the account the page was opened with.
  assert.match(profile, /<WorkoutHistory userId=\{props\.accountId\} \/>/);
  assert.match(profile, /setAccountId\(auth\.user\.id\)/);
});

test("failed or pending workout reads are not presented as an empty history", () => {
  assert.match(profile, /const \[workoutsLoading, setWorkoutsLoading\] = useState\(true\)/);
  assert.match(profile, /const \[workoutsError, setWorkoutsError\] = useState\(false\)/);
  assert.match(profile, /workoutResult\?\.error/);
  assert.match(history, /if \(loading\)[\s\S]*?Trainings werden geladen/);
  assert.match(
    profile,
    /workoutsError \|\| profileError \? \([\s\S]*?workoutsLoading \|\| profileLoading \? \([\s\S]*?<CoachPanel/,
  );
  assert.ok(profile.includes("Trainingsverlauf konnte nicht geladen werden."));
  assert.match(
    history,
    /if \(loading\)[\s\S]*?if \(loadError\)[\s\S]*?if \(!recentWorkouts\.length\)/,
  );
  assert.match(history, /Trainingsverlauf konnte nicht vollständig geladen werden/);
});

test("settings profile queries do not load unrelated health and body-measurement fields", () => {
  assert.match(
    profile,
    /const PROFILE_SETTINGS_COLS =\s*`id, display_name, avatar_url, xp, share_activity, theme, sound_enabled, haptics_enabled, \$\{STREAK_COLUMNS\}`/,
  );
  assert.match(
    profile,
    /const PROFILE_TRAINING_COLS =\s*`\$\{PROFILE_SETTINGS_COLS\}, best_count, longest_streak`/,
  );
  assert.equal(
    STREAK_COLUMNS,
    "current_streak, last_workout_date, streak_freezes, streak_freeze_week",
  );
  assert.doesNotMatch(profile, /birth_year|height_cm|weight_kg|daily_goal/);
});

test("history labels known units and still deletes only the selected workout", () => {
  assert.match(log, /unit === "seconds"\) return `\$\{value\} Sek\.`/);
  assert.match(log, /unit === "reps" \? `\$\{value\} Wdh\.` : value/);
  assert.match(log, /onRemove=\{\(\) => void onRemove\(row\.id\)/);
  assert.match(
    log,
    /aria-label=\{`\$\{name\} von \$\{dayName\(day, today\)\}, \$\{time\} Uhr, löschen`\}/,
  );
});
