import { useEffect, useState } from "react";
import { LineField } from "@/components/alo/AloLineField";
import {
  createPersonalChallenge,
  personalChallengeProgress,
  personalChallengeWeek,
  readPersonalChallenges,
  removePersonalChallenge,
  setPersonalChallengeStep,
  PERSONAL_CHALLENGES_CHANGED,
  type PersonalWeeklyChallenge,
} from "@/lib/alo-personal-challenges";

export function PersonalWeeklyChallenges({ userId, epoch }: { userId: string; epoch: number }) {
  const [rows, setRows] = useState<PersonalWeeklyChallenge[]>([]);
  const [ready, setReady] = useState(false);
  const [week, setWeek] = useState(personalChallengeWeek);
  const [title, setTitle] = useState("");
  const [steps, setSteps] = useState<string[]>([""]);
  const [message, setMessage] = useState("");
  const [removeId, setRemoveId] = useState<string | null>(null);
  useEffect(() => {
    const refresh = () => {
      setWeek(personalChallengeWeek());
      try {
        setRows(readPersonalChallenges(userId, epoch));
        setReady(true);
      } catch (e) {
        setReady(false);
        setRows([]);
        setMessage(e instanceof Error ? e.message : "Ziele nicht verfügbar.");
      }
    };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener(PERSONAL_CHALLENGES_CHANGED, refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener(PERSONAL_CHALLENGES_CHANGED, refresh);
      window.clearInterval(timer);
    };
  }, [userId, epoch]);
  const apply = (fn: () => PersonalWeeklyChallenge[], success: string) => {
    try {
      setRows(fn());
      setMessage(success);
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Nicht gespeichert.");
      return false;
    }
  };
  const active = rows.filter((c) => c.weekStart === week.weekStart);
  const history = rows.filter((c) => c.weekStart !== week.weekStart);
  const card = (challenge: PersonalWeeklyChallenge, current: boolean) => {
    const progress = personalChallengeProgress(challenge);
    return (
      <article key={challenge.id} className="space-y-2 rounded-xl border border-border p-3">
        <div className="flex items-start justify-between gap-2">
          <h4 className="min-w-0 break-words font-medium">{challenge.title}</h4>
          <span className="shrink-0 text-xs tabular-nums">
            {progress.completed}/{progress.total}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          {challenge.weekStart} – {challenge.weekEnd}
        </p>
        <progress
          className="h-2 w-full"
          aria-label={`Fortschritt ${challenge.title}`}
          max={progress.total}
          value={progress.completed}
        />
        <ul className="space-y-1">
          {challenge.steps.map((step) => (
            <li key={step.id}>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={step.completedOn !== null}
                  disabled={!ready || !current}
                  onChange={(event) =>
                    apply(
                      () =>
                        setPersonalChallengeStep(
                          userId,
                          epoch,
                          challenge.id,
                          step.id,
                          event.target.checked,
                        ),
                      "Teilziel gespeichert.",
                    )
                  }
                />
                <span className="min-w-0 break-words">
                  {step.title}
                  {step.completedOn && (
                    <small className="ml-1 text-muted-foreground">· {step.completedOn}</small>
                  )}
                </span>
              </label>
            </li>
          ))}
        </ul>
        {removeId === challenge.id ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-11 rounded-xl border px-3 text-xs"
              disabled={!ready}
              onClick={() => {
                if (
                  apply(
                    () => removePersonalChallenge(userId, epoch, challenge.id),
                    "Persönliches Ziel entfernt.",
                  )
                )
                  setRemoveId(null);
              }}
            >
              Entfernen bestätigen
            </button>
            <button
              type="button"
              className="min-h-11 rounded-xl border px-3 text-xs"
              onClick={() => setRemoveId(null)}
            >
              Abbrechen
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="min-h-11 rounded-xl border px-3 text-xs"
            disabled={!ready}
            onClick={() => setRemoveId(challenge.id)}
          >
            Ziel entfernen …
          </button>
        )}
      </article>
    );
  };
  return (
    <details className="alo-fold">
      <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">
        Meine Wochenziele · {active.length}
      </summary>
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Private, selbst bestätigte Teilziele für {week.weekStart} bis {week.weekEnd}. Keine XP,
          Ranglistenpunkte oder automatische Trainingsmessung.
        </p>
        {active.map((c) => card(c, true))}
        {ready && !active.length && (
          <p className="text-xs text-muted-foreground">Noch kein Wochenziel.</p>
        )}
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!ready) return;
            if (
              apply(
                () =>
                  createPersonalChallenge(userId, epoch, title, steps, new Date(), week.weekStart),
                "Wochenziel erstellt.",
              )
            ) {
              setTitle("");
              setSteps([""]);
            }
          }}
        >
          <label className="block text-xs font-medium">
            Name des Wochenziels
            <LineField
              className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 text-sm"
              required
              maxLength={100}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              disabled={!ready}
            />
          </label>
          {steps.map((step, index) => (
            <div className="flex items-end gap-2" key={index}>
              <label className="block min-w-0 flex-1 text-xs">
                Teilziel {index + 1}
                <LineField
                  className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 text-sm"
                  required
                  maxLength={100}
                  value={step}
                  onChange={(event) =>
                    setSteps((prev) =>
                      prev.map((value, i) => (i === index ? event.target.value : value)),
                    )
                  }
                  disabled={!ready}
                />
              </label>
              {steps.length > 1 && (
                <button
                  type="button"
                  aria-label={`Teilziel ${index + 1} entfernen`}
                  className="min-h-11 rounded-xl border px-3"
                  onClick={() => setSteps((prev) => prev.filter((_, i) => i !== index))}
                >
                  −
                </button>
              )}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-11 rounded-xl border px-3 text-xs"
              disabled={!ready || steps.length >= 8}
              onClick={() => setSteps((prev) => [...prev, ""])}
            >
              + Teilziel
            </button>
            <button
              type="submit"
              className="min-h-11 rounded-xl bg-primary px-4 text-sm text-primary-foreground"
              disabled={!ready || !title.trim() || steps.some((step) => !step.trim())}
            >
              Wochenziel anlegen
            </button>
          </div>
        </form>
        {history.length > 0 && (
          <details>
            <summary className="cursor-pointer py-2 text-xs font-medium">
              Frühere Wochen · {history.length}
            </summary>
            <div className="space-y-2">{history.map((c) => card(c, false))}</div>
          </details>
        )}
        {message && (
          <p className="text-xs" role="status">
            {message}
          </p>
        )}
      </div>
    </details>
  );
}
