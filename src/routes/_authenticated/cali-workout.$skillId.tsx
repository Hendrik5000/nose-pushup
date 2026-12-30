/**
 * One Calisthenics skill, set after set: hold or repeat, say how hard it was, rest.
 * Every set is saved as a workout of its own. Until then sets stay on the device, also without a
 * connection. All design styles share this one view.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { CaliDone, CaliRest, CaliSets, CaliStage } from "@/components/calisthenics/CaliSession";
import { EffortPanel } from "@/components/training/EffortPanel";
import { exerciseTone } from "@/components/training/ExerciseStage";
import { TrainingPathArt } from "@/components/TrainingPathArt";
import { useAwake } from "@/hooks/useAwake";
import {
  caliGoal,
  changeRest,
  openedSkill,
  READY_SECONDS,
  secondsSince,
  secondsUntil,
} from "@/lib/cali-clock";
import { readCaliSets, storeCaliSets, type CaliSet } from "@/lib/cali-session";
import { allSkills, CALI_PATHS, type CaliSkill } from "@/lib/calisthenics";
import { feedbackRep, feedbackSuccess, feedbackTap } from "@/lib/feedback";
import { saveRowsOrQueue } from "@/lib/offline-queue";
import { offerUndo } from "@/lib/undo";

export const Route = createFileRoute("/_authenticated/cali-workout/$skillId")({
  head: ({ params }) => ({
    meta: [
      {
        title: `${allSkills().find((skill) => skill.id === params.skillId)?.name ?? "Calisthenics"} — Training — Alo`,
      },
    ],
  }),
  component: CaliWorkoutRoute,
});

/** Sets belong to one skill and one account, so either change starts a fresh screen. */
function CaliWorkoutRoute() {
  const { skillId } = Route.useParams();
  const { user } = Route.useRouteContext();
  return <CaliWorkoutScreen key={`${user.id}:${skillId}`} skillId={skillId} userId={user.id} />;
}

const DEFAULT_REST_S = 90;

const backToCalisthenics = (
  <Link
    to="/calisthenics"
    className="alo-page-header-button"
    aria-label="Zurück zu Calisthenics"
    title="Zurück zu Calisthenics"
  >
    <ArrowLeft size={18} aria-hidden="true" />
  </Link>
);

function CaliWorkoutScreen({ skillId, userId }: { skillId: string; userId: string }) {
  const skill = allSkills().find((entry) => entry.id === skillId);
  if (skill) return <CaliSession skill={skill} userId={userId} />;
  return (
    <main data-studio-detail="missing-skill" className="training-session">
      <AppPageHeader title="Skill nicht gefunden" back={backToCalisthenics} />
      <TrainingPathArt />
      <p>Dieser Trainingspfad ist nicht mehr verfügbar. Wähle einen anderen aus.</p>
      <Link to="/calisthenics" className="training-session-main">
        Zurück zu Calisthenics
      </Link>
    </main>
  );
}

type Phase = "idle" | "ready" | "active" | "effort" | "resting" | "done";

function CaliSession({ skill, userId }: { skill: CaliSkill; userId: string }) {
  const skillId = skill.id;
  const isHold = skill.unit === "seconds";
  /** null until it is loaded: then nothing is announced as a new best. */
  const [prevBest, setPrevBest] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [sets, setSets] = useState<CaliSet[]>(() =>
    readCaliSets(window.localStorage, userId, skillId),
  );
  const [restored, setRestored] = useState(sets.length > 0);
  const [count, setCount] = useState(0);
  /** When the hold is counted from, and when the pause is over. */
  const [startsAt, setStartsAt] = useState(0);
  const [rest, setRest] = useState({ length: DEFAULT_REST_S, end: 0 });
  const [now, setNow] = useState(() => Date.now());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    note: string;
    best: number;
    isBest: boolean;
    opened: CaliSkill | null;
  } | null>(null);

  useEffect(() => {
    let current = true;
    void (async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("personal_bests")
        .eq("id", userId)
        .maybeSingle();
      if (!current || error) return;
      const bests = (data?.personal_bests ?? {}) as Record<string, number>;
      setPrevBest(bests[skillId] ?? 0);
    })();
    return () => {
      current = false;
    };
  }, [skillId, userId]);

  useEffect(() => {
    if (phase !== "done") storeCaliSets(window.localStorage, userId, skillId, sets);
  }, [phase, sets, skillId, userId]);

  // While something runs the screen stays on and no menu lies beside the surface.
  const running = phase === "ready" || phase === "active";
  useAwake(running || phase === "resting");
  useEffect(() => {
    if (!running) return;
    document.documentElement.dataset.aloRunning = "true";
    return () => {
      delete document.documentElement.dataset.aloRunning;
    };
  }, [running]);

  const ticking = phase === "ready" || phase === "resting" || (phase === "active" && isHold);
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 200);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [ticking]);

  const readyLeft = secondsUntil(startsAt, now);
  const restLeft = secondsUntil(rest.end, now);
  const held = secondsSince(startsAt, now);
  useEffect(() => {
    if (phase !== "ready") return;
    if (readyLeft > 0) return feedbackTap();
    feedbackSuccess();
    setPhase("active");
  }, [phase, readyLeft]);
  const heard = useRef(0);
  useEffect(() => {
    if (phase !== "active" || !isHold) {
      heard.current = 0;
    } else if (held !== heard.current) {
      heard.current = held;
      setCount(held);
      feedbackRep(held);
    }
  }, [phase, isHold, held]);
  useEffect(() => {
    if (phase !== "resting" || restLeft > 0) return;
    feedbackSuccess();
    setPhase("idle");
  }, [phase, restLeft]);

  const startSet = () => {
    const begin = Date.now();
    setNow(begin);
    setCount(0);
    setStartsAt(begin + (isHold ? READY_SECONDS * 1000 : 0));
    setPhase(isHold ? "ready" : "active");
  };
  const stopSet = () => {
    // The last second counts even when the next tick has not come yet.
    const final = isHold ? secondsSince(startsAt) : count;
    setCount(final);
    // Started by accident: a set without a single repetition is not a set.
    setPhase(phase === "active" && final > 0 ? "effort" : "idle");
  };
  const touchStage = useCallback(() => {
    if (phase === "ready") setStartsAt(Date.now());
    else if (phase === "active" && !isHold) {
      feedbackRep(count + 1);
      setCount(count + 1);
    }
  }, [phase, isHold, count]);

  const keepSet = (rpe: number) => {
    setSets((before) => [
      ...before,
      { id: crypto.randomUUID(), count, rpe, createdAt: new Date().toISOString() },
    ]);
    setCount(0);
    setNow(Date.now());
    setRest((before) => ({ ...before, end: Date.now() + before.length * 1000 }));
    setPhase("resting");
  };

  const removeSet = (id: string) => {
    const before = sets;
    setSets(sets.filter((set) => set.id !== id));
    offerUndo("Satz entfernt", () => setSets(before));
  };
  const discardSets = () => {
    const before = sets;
    setSets([]);
    setRestored(false);
    setSaveError(null);
    offerUndo("Sätze verworfen", () => {
      setSets(before);
      setRestored(true);
    });
  };

  const finishWorkout = async () => {
    if (saving || sets.length === 0) return;
    setSaving(true);
    setSaveError(null);

    // Each set is its own workout row
    const best = Math.max(...sets.map((set) => set.count));
    const { queued, error } = await saveRowsOrQueue(
      "workouts",
      sets.map((set) => ({
        id: set.id,
        created_at: set.createdAt,
        user_id: userId,
        exercise_id: skillId,
        count: set.count,
        duration_ms: isHold ? set.count * 1000 : 0,
      })),
    );
    setSaving(false);
    if (error) {
      setPhase("idle");
      setSaveError("Speichern hat nicht geklappt. Deine Sätze sind noch da, versuche es erneut.");
      return;
    }
    storeCaliSets(window.localStorage, userId, skillId, []);
    feedbackSuccess();
    const amount = `${sets.length} ${sets.length === 1 ? "Satz" : "Sätze"}`;
    const isBest = !queued && prevBest !== null && best > prevBest;
    if (isBest) {
      // The database already keeps the best value of saved rows; this is a second safeguard.
      void (
        supabase.rpc as unknown as (
          fn: string,
          args: Record<string, unknown>,
        ) => PromiseLike<unknown>
      )("update_personal_best", {
        p_user_id: userId,
        p_exercise_id: skillId,
        p_count: best,
      }).then(undefined, () => undefined);
      setPrevBest(best);
    }
    setResult({
      note: queued
        ? `${amount} auf diesem Gerät gespeichert. Alo überträgt sie, sobald die Verbindung wieder da ist.`
        : `${amount} gespeichert`,
      best,
      isBest,
      opened: queued ? null : openedSkill(skill, prevBest, best),
    });
    setPhase("done");
  };

  const again = () => {
    setSets([]);
    setRestored(false);
    setResult(null);
    setCount(0);
    setPhase("idle");
  };

  const goal = caliGoal(skill, prevBest);
  const finish = sets.length > 0 && (
    <button
      type="button"
      className="training-session-second"
      onClick={finishWorkout}
      disabled={saving}
    >
      {saving
        ? "Speichere …"
        : `Training beenden (${sets.length} ${sets.length === 1 ? "Satz" : "Sätze"})`}
    </button>
  );

  return (
    <main className="training-session" data-phase={phase} {...exerciseTone(skillId)}>
      <AppPageHeader
        title={skill.name}
        subtitle={CALI_PATHS.find((path) => path.skills.includes(skill))?.name}
        back={backToCalisthenics}
      />
      {phase === "done" ? (
        result && <CaliDone skill={skill} sets={sets} {...result} onAgain={again} />
      ) : (
        <>
          {phase === "effort" ? (
            <EffortPanel
              title={`Satz ${sets.length + 1} geschafft`}
              count={count}
              seconds={isHold}
              hint="Antippen behält den Satz."
              onCount={setCount}
              onEffort={keepSet}
              back={{
                label: "Satz nicht behalten",
                onClick: () => {
                  setCount(0);
                  setPhase("idle");
                },
              }}
            />
          ) : phase === "resting" ? (
            <CaliRest
              left={restLeft}
              length={rest.length}
              onChange={(by) => setRest((before) => changeRest(before, by))}
              onSkip={() => setPhase("idle")}
            />
          ) : (
            <CaliStage
              skill={skill}
              phase={phase}
              number={sets.length + 1}
              count={count}
              readyLeft={readyLeft}
              goal={goal}
              best={prevBest}
              onTouch={touchStage}
            />
          )}
          <div className="training-session-side">
            <div className="training-session-actions">
              {phase === "idle" && sets.length > 0 && (saveError || restored) && (
                <div className="training-session-note">
                  {saveError ? (
                    <p role="alert">{saveError}</p>
                  ) : (
                    <>
                      <p>
                        Von{" "}
                        {new Date(sets[0].createdAt).toLocaleTimeString("de-DE", {
                          timeStyle: "short",
                        })}{" "}
                        Uhr, noch nicht gespeichert
                      </p>
                      <button type="button" onClick={discardSets}>
                        Verwerfen
                      </button>
                    </>
                  )}
                </div>
              )}
              {phase === "idle" && (
                <button type="button" className="training-session-main" onClick={startSet}>
                  {sets.length === 0 ? "Ersten Satz starten" : "Nächsten Satz starten"}
                </button>
              )}
              {running && (
                <button type="button" className="training-session-main" onClick={stopSet}>
                  {phase === "ready" ? "Abbrechen" : isHold ? "Stopp" : "Satz beenden"}
                </button>
              )}
              {(phase === "idle" || phase === "resting") && finish}
            </div>
            {/* On a phone the running set has the screen to itself, see training-session.css. */}
            <div className="training-session-more">
              <CaliSets
                sets={sets}
                isHold={isHold}
                onRemove={saving || running || phase === "effort" ? undefined : removeSet}
              />
              <p className="training-session-tip">
                <strong>So geht’s</strong> {skill.tip}
              </p>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
