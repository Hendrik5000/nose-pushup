type ExerciseOption = { name: string; sessions: number };

/** Counts only loaded rows, not all-time activity or incompatible rep/second totals. */
export function recentWorkoutExerciseOptions<T>(
  rows: readonly T[],
  exerciseName: (row: T) => string,
): ExerciseOption[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const name = exerciseName(row);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts]
    .map(([name, sessions]) => ({ name, sessions }))
    .sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name, "de"));
}

export function recentWorkoutExerciseFilter<T>(
  rows: readonly T[],
  name: string,
  exerciseName: (row: T) => string,
): T[] {
  return name ? rows.filter((row) => exerciseName(row) === name) : [...rows];
}
