import { useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { miraRoutineDraft, saveMiraRoutine } from "@/lib/alo-personal-training";
export function MiraSaveTrainingPlan({ userId, plan }: { userId: string; plan: unknown }) {
  const currentEpoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [epoch] = useState(getAloOwnerEpoch);
  const [status, setStatus] = useState("");
  const draft = miraRoutineDraft(plan);
  if (getAloOwner() !== userId || currentEpoch !== epoch || !draft) return null;
  const done = status === "Plan gespeichert." || status === "Plan bereits gespeichert.";
  return (
    <div className="mt-3 space-y-1 border-t border-border pt-2">
      <p className="text-xs text-muted-foreground">
        Lokal im Trainingsstudio speichern: {draft.moves[0].name} · {draft.rounds} ×{" "}
        {draft.moves[0].target} {draft.moves[0].unit === "seconds" ? "Sekunden" : "Wiederholungen"}{" "}
        · {draft.restSeconds}s Pause. Kein absolviertes Workout und keine Punktevergabe.
      </p>
      {!done && (
        <button
          type="button"
          className="min-h-11 rounded-xl border border-border px-3 text-xs"
          onClick={() => {
            try {
              const result = saveMiraRoutine(userId, epoch, plan);
              setStatus(result === "saved" ? "Plan gespeichert." : "Plan bereits gespeichert.");
            } catch (e) {
              setStatus(e instanceof Error ? e.message : "Nicht gespeichert.");
            }
          }}
        >
          Als eigenen Trainingsplan speichern
        </button>
      )}
      {status && (
        <p role="status" className="text-xs">
          {status}
        </p>
      )}
    </div>
  );
}
