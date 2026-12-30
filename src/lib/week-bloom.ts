/** How the last seven days went, as five petals. Every one comes from what was really written down
    or measured; a petal without a single day stays closed and says so. */
export type BloomWeek = {
  /** Days with at least one meal. */
  food: number;
  training: number;
  /** Measured steps of each day, null without a measurement. */
  steps: readonly (number | null)[];
  stepsGoal: number;
  /** Hours of each night, null without an entry. */
  sleep: readonly (number | null)[];
  /** Days without a training since training was recorded in this week. */
  rest: number;
};

export type Petal = {
  id: "food" | "training" | "steps" | "sleep" | "rest";
  label: string;
  /** 0 to 1, null while there is nothing to say. */
  open: number | null;
  text: string;
};

const share = (value: number) => Math.min(1, Math.max(0, value));
const known = (values: readonly (number | null)[]) =>
  values.filter((value): value is number => value !== null && value > 0);
const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;
const days = (count: number) => `${count} ${count === 1 ? "Tag" : "Tage"}`;

export function weekBloom(week: BloomWeek): Petal[] {
  const steps = known(week.steps);
  const sleep = known(week.sleep);
  const hours = sleep.length ? mean(sleep) : 0;
  return [
    {
      id: "food",
      label: "Essen",
      open: week.food ? share(week.food / 7) : null,
      text: week.food ? `An ${week.food} von 7 Tagen eingetragen` : "Noch nichts eingetragen",
    },
    {
      id: "training",
      label: "Training",
      open: week.training ? share(week.training / 3) : null,
      text: week.training ? `${days(week.training)} trainiert` : "Noch kein Training",
    },
    {
      id: "steps",
      label: "Bewegung",
      open: steps.length ? share(mean(steps) / week.stepsGoal) : null,
      text: steps.length
        ? `Im Schnitt ${Math.round(mean(steps)).toLocaleString("de-DE")} Schritte`
        : "Keine Schritte erfasst",
    },
    {
      id: "sleep",
      label: "Schlaf",
      // Eight hours open it fully; much more does not open it any further.
      open: sleep.length ? share(hours / 8) : null,
      text: sleep.length
        ? `Im Schnitt ${hours.toLocaleString("de-DE", { maximumFractionDigits: 1 })} Stunden`
        : "Kein Schlaf erfasst",
    },
    {
      id: "rest",
      label: "Erholung",
      open: week.training ? share(week.rest / 2) : null,
      text: week.training ? `${days(week.rest)} Pause` : "Zählt ab dem ersten Training",
    },
  ];
}
