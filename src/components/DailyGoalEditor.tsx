import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DAILY_GOAL_MAX,
  DAILY_GOAL_MIN,
  parseDailyGoal,
  saveDailyGoal,
  stepDailyGoal,
} from "@/lib/daily-goal";

/** The daily goal in one line, and a small form to change it in place. */
export function DailyGoalEditor({
  userId,
  goal,
  onSaved,
}: {
  userId: string;
  goal: number;
  onSaved: (goal: number) => void;
}) {
  const fieldId = useId();
  const openButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    kind: "saved" | "error";
    text: string;
  } | null>(null);

  // Focus the newly mounted button in React's commit, not a frame that may
  // run before the asynchronous save has finished updating the DOM.
  useLayoutEffect(() => {
    if (draft === null && restoreFocus.current && openButton.current) {
      restoreFocus.current = false;
      openButton.current.focus();
    }
  }, [draft]);

  const close = () => {
    restoreFocus.current = true;
    setDraft(null);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || draft === null) return;
    const next = parseDailyGoal(draft);
    if (next === null) {
      setMessage({
        kind: "error",
        text: `Bitte eine ganze Zahl von ${DAILY_GOAL_MIN} bis ${DAILY_GOAL_MAX} eingeben.`,
      });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      if (next !== goal) await saveDailyGoal(userId, next);
      onSaved(next);
      setMessage({ kind: "saved", text: "Gespeichert." });
      close();
    } catch {
      setMessage({
        kind: "error",
        text: "Das Ziel konnte nicht gespeichert werden. Bitte versuche es noch einmal.",
      });
    } finally {
      setSaving(false);
    }
  };

  const step = (direction: 1 | -1) => {
    setMessage(null);
    setDraft((current) => String(stepDailyGoal(parseDailyGoal(current ?? "") ?? goal, direction)));
  };

  return (
    <div className="mt-2 text-sm">
      {draft === null ? (
        <div className="flex flex-wrap items-center gap-x-2">
          <span className="text-muted-foreground">
            Tagesziel: <strong className="text-foreground tabular-nums">{goal}</strong> Liegestütze
          </span>
          <button
            ref={openButton}
            type="button"
            aria-label="Tagesziel ändern"
            onClick={() => {
              setMessage(null);
              setDraft(String(goal));
            }}
            className="inline-flex min-h-11 items-center rounded-lg px-2 font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Ändern
          </button>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(event) => void save(event)}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
          className="mt-3 rounded-2xl border border-border bg-background/50 p-3"
        >
          <label htmlFor={fieldId} className="font-semibold">
            Liegestütze pro Tag
          </label>
          <div className="mt-2 flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="size-11 shrink-0"
              aria-label="Weniger"
              disabled={parseDailyGoal(draft) === DAILY_GOAL_MIN}
              onClick={() => step(-1)}
            >
              <Minus aria-hidden="true" />
            </Button>
            <input
              id={fieldId}
              autoFocus
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={draft}
              onChange={(event) => {
                setMessage(null);
                setDraft(event.target.value);
              }}
              onFocus={(event) => event.target.select()}
              aria-invalid={message?.kind === "error"}
              aria-describedby={`${fieldId}-hint`}
              className="h-11 w-full min-w-0 max-w-28 rounded-xl border border-input bg-background text-center text-lg font-bold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button
              type="button"
              variant="outline"
              className="size-11 shrink-0"
              aria-label="Mehr"
              disabled={parseDailyGoal(draft) === DAILY_GOAL_MAX}
              onClick={() => step(1)}
            >
              <Plus aria-hidden="true" />
            </Button>
          </div>
          <p id={`${fieldId}-hint`} className="mt-2 text-xs text-muted-foreground">
            Dein Wochenziel ist das Siebenfache davon. Andere Übungen zählen nicht zum Tagesziel.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="submit" className="min-h-11" disabled={saving}>
              {saving ? "Wird gespeichert …" : "Speichern"}
            </Button>
            <Button type="button" variant="ghost" className="min-h-11" onClick={close}>
              Abbrechen
            </Button>
          </div>
        </form>
      )}
      <p
        role={message?.kind === "error" ? "alert" : "status"}
        className={message?.kind === "error" ? "mt-2 text-destructive" : "sr-only"}
      >
        {message?.text}
      </p>
    </div>
  );
}
