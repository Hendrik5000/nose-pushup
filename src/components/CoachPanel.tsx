import { useMemo, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Flame, Play, Repeat, Shield } from "lucide-react";
import { levelProgress, XP_PER_REP } from "@/lib/level";
import { historyExercise } from "@/lib/workout-history";
import { liveStreak, type StreakColumns } from "@/lib/training-streak";
import { ExerciseStage, exerciseTone } from "@/components/training/ExerciseStage";
import "./coach-panel.css";

type Workout = {
  id: string;
  count: number;
  duration_ms: number;
  created_at: string;
  exercise_id?: string | null;
};

type ProfileLike = StreakColumns & {
  xp: number;
  longest_streak: number;
  best_count: number;
};

type Props = { profile: ProfileLike; workouts: Workout[] };

function daysBetween(a: string, b: string) {
  return Math.round((+new Date(a) - +new Date(b)) / 86400000);
}

export function CoachPanel({ profile, workouts }: Props) {
  const today = new Date().toISOString().slice(0, 10);

  const lp = levelProgress(profile.xp ?? 0);
  const { days: streak, trainedToday: workedOutToday, bridged, freezes } = liveStreak(profile);
  const streakActive = streak > 0;

  // Suggested target for today: push best_count by ~10%, min +2, capped for sanity.
  const repsPerSet = Math.max(3, Math.min(20, Math.round((profile.best_count || 9) / 3)));
  const targetToday = 3 * repsPerSet;

  // Detect dominant recent exercise.
  const recent = workouts.slice(0, 8);
  const counts = recent.reduce<Record<string, number>>((acc, w) => {
    const k = w.exercise_id || "pushup";
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});
  const dominant = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "pushup";
  const suggestNext = dominant === "pushup" ? "situp" : "pushup";

  // 7-day rolling reps.
  const weekWiederholungen = useMemo(() => {
    const cutoff = Date.now() - 7 * 86400000;
    return workouts
      .filter(
        (w) =>
          +new Date(w.created_at) >= cutoff && historyExercise(w.exercise_id).unit !== "seconds",
      )
      .reduce((s, w) => s + w.count, 0);
  }, [workouts]);

  const status = useMemo(() => {
    if (!profile.last_workout_date) {
      return {
        tone: "start" as const,
        title: "Los geht’s!",
        text: "Starte dein erstes Training und beginne deine Serie.",
      };
    }
    if (workedOutToday) {
      return {
        tone: "good" as const,
        title: "Heute erledigt",
        text: `Deine Serie steht bei ${streak} ${streak === 1 ? "Tag" : "Tagen"}.`,
      };
    }
    if (streakActive) {
      return {
        tone: "warn" as const,
        title: "Deine Serie ist in Gefahr",
        text: bridged
          ? `Gestern fehlt. Trainierst du heute, hält ein Schutz deine Serie von ${streak}.`
          : `Trainiere heute, sonst reißt deine Serie von ${streak}.`,
      };
    }
    const gap = daysBetween(today, profile.last_workout_date);
    return {
      tone: "reset" as const,
      title: "Zurück auf die Matte",
      text: `${gap} Tage Pause – ein kurzer Satz reicht, um neu zu starten.`,
    };
  }, [profile.last_workout_date, workedOutToday, streakActive, streak, bridged, lp, today]);

  if (workouts.length === 0) {
    return (
      <div className="coach-panel">
        <section className="coach-next" data-figure-card="" {...exerciseTone("pushup")}>
          <ExerciseStage id="pushup" />
          <div>
            <h3>Unverbindlicher Startvorschlag</h3>
            <p>
              Wenn du dich fit fühlst: Probiere einen lockeren Satz mit bis zu 3 Liegestützen. Passe
              die Anzahl an dich an und höre bei Schmerzen auf. Das ist keine persönliche
              Auswertung.
            </p>
          </div>
          <Link
            to="/workout/$exerciseId"
            params={{ exerciseId: "pushup" }}
            search={{ mode: "manual" }}
          >
            <Play aria-hidden="true" />
            Manuelle Erfassung öffnen
          </Link>
        </section>
        <div className="coach-status" data-tone="reset">
          <strong>Noch keine Trainingsgrundlage</strong>
          <span>
            Ohne erfasste Einheiten kann Alo keine persönliche Empfehlung aus deinem Verlauf
            ableiten.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="coach-panel">
      <section className="coach-next" data-figure-card="" {...exerciseTone(suggestNext)}>
        <ExerciseStage id={suggestNext} />
        <div>
          <p>Nächstes Training</p>
          <h3>{historyExercise(suggestNext).name}</h3>
          <p>3 Sätze mit je {repsPerSet} Wiederholungen</p>
          <p>
            Zusammen {targetToday}, das sind +{targetToday * XP_PER_REP} XP.
            {dominant !== suggestNext &&
              ` Zuletzt war es oft ${historyExercise(dominant).name}, das hier gleicht aus.`}
          </p>
        </div>
        <Link
          to="/workout/$exerciseId"
          params={{ exerciseId: suggestNext }}
          search={{ sets: 3, reps: repsPerSet, rest_s: 90, title: "Techniktraining" }}
        >
          <Play aria-hidden="true" />
          Jetzt starten
        </Link>
      </section>

      <div className="coach-status" data-tone={status.tone}>
        <strong>{status.title}</strong>
        <span>{status.text}</span>
      </div>

      <div className="coach-level">
        <p>
          <strong>Level {lp.level}</strong>
          <span>
            {lp.isMax
              ? "Höchstes Level"
              : `Noch ${lp.xpToNext.toLocaleString("de-DE")} XP bis Level ${lp.level + 1}`}
          </span>
        </p>
        <progress value={lp.progress} max={1} aria-label={`Fortschritt in Level ${lp.level}`} />
      </div>

      <dl className="coach-values">
        <Value icon={<Flame aria-hidden="true" />} tone="streak" label="Serie">
          {streak} {streak === 1 ? "Tag" : "Tage"}
        </Value>
        <Value icon={<Repeat aria-hidden="true" />} tone="week" label="In 7 Tagen">
          {weekWiederholungen.toLocaleString("de-DE")} Wdh.
        </Value>
        <Value icon={<Shield aria-hidden="true" />} tone="shield" label="Schutz">
          {freezes}
        </Value>
      </dl>

      <ul className="coach-tips">
        <li>Kurze Pausen von 60 bis 90 Sekunden zwischen den Sätzen.</li>
        <li>Saubere Form zählt mehr als Tempo.</li>
      </ul>
    </div>
  );
}

function Value({
  icon,
  tone,
  label,
  children,
}: {
  icon: ReactNode;
  tone: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div data-tone={tone}>
      <dt>
        {icon}
        {label}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}
