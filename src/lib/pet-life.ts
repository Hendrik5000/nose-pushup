import type { MiraMascotEmotion, MiraMascotId } from "./mira-mascot";
import type { LiveStreak } from "./training-streak";

/** How an Alo Pet is doing. It follows the training days of its owner and never scolds: a break
    makes it sleepy, not sick, and it wakes up again with the next training. */
export type PetMood = {
  id: "proud" | "ready" | "guarded" | "sleepy" | "curious";
  emotion: MiraMascotEmotion;
  title: string;
  text: string;
};

const run = (days: number) => `${days} ${days === 1 ? "Tag" : "Tage"}`;

export function petMood(streak: LiveStreak, trainedEver: boolean): PetMood {
  if (streak.trainedToday)
    return {
      id: "proud",
      emotion: "happy",
      title: "Richtig stolz auf dich",
      text:
        streak.days > 1
          ? `${run(streak.days)} in Folge. Für heute hast du alles geschafft.`
          : "Dein Training für heute ist geschafft.",
    };
  if (streak.bridged)
    return {
      id: "guarded",
      emotion: "idle",
      title: "Passt auf deine Serie auf",
      text: `Ein Schutz hält deine ${run(streak.days)}. Mit einem Training heute geht es weiter.`,
    };
  if (streak.days > 0)
    return {
      id: "ready",
      emotion: "idle",
      title: "Bereit für heute",
      text: `${run(streak.days)} in Folge. Ein Training heute macht ${streak.days + 1} daraus.`,
    };
  return trainedEver
    ? {
        id: "sleepy",
        emotion: "idle",
        title: "Macht ein Nickerchen",
        text: "Pausen gehören dazu. Beim nächsten Training ist es sofort wieder wach.",
      }
    : {
        id: "curious",
        emotion: "idle",
        title: "Neugierig auf dich",
        text: "Es wartet auf euer erstes gemeinsames Training.",
      };
}

/** Which pets are there from the start and which join after a number of trainings. */
export const PET_JOINS: Record<MiraMascotId, number> = {
  pixel: 0,
  orbit: 0,
  nova: 0,
  mochi: 0,
  koa: 0,
  pip: 5,
  flux: 10,
  axel: 20,
  terra: 35,
  luna: 50,
  drako: 100,
};

export const petJoined = (id: MiraMascotId, workouts: number): boolean => workouts >= PET_JOINS[id];

/** The next one to join, null once all are there. */
export function nextPet(workouts: number): { id: MiraMascotId; missing: number } | null {
  const next = (Object.entries(PET_JOINS) as [MiraMascotId, number][])
    .filter(([, needed]) => needed > workouts)
    .sort((a, b) => a[1] - b[1])[0];
  return next ? { id: next[0], missing: next[1] - workouts } : null;
}

/** A pet grows with the trainings done together. Nothing is ever taken away again. */
export const PET_STAGES = [
  { from: 0, label: "Frisch geschlüpft" },
  { from: 5, label: "Trainingspartner" },
  { from: 20, label: "Fester Begleiter" },
  { from: 50, label: "Alter Hase" },
  { from: 100, label: "Legende" },
] as const;

export function petStage(workouts: number) {
  const level = PET_STAGES.filter(({ from }) => workouts >= from).length - 1;
  const from = PET_STAGES[level].from;
  const next = PET_STAGES[level + 1];
  return {
    level,
    label: PET_STAGES[level].label,
    way: next ? (workouts - from) / (next.from - from) : 1,
    next: next ? { label: next.label, missing: next.from - workouts } : null,
  };
}
