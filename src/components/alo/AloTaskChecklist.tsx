import { useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronDown, Copy, Plus, Trash2 } from "lucide-react";
import { LineField } from "@/components/alo/AloLineField";
import {
  MAX_TASK_STEPS,
  MAX_TASK_STEP_TITLE,
  readTaskChecklist,
  taskChecklistText,
  type TaskChecklist,
  type TaskStepAction,
} from "@/lib/alo-task-checklist";

export function AloTaskChecklistProgress({ body }: { body: Record<string, unknown> }) {
  const list = readTaskChecklist(body);
  if (!list?.steps.length) return null;
  return (
    <span className="shrink-0 rounded-full bg-secondary px-2 py-1 text-xs text-muted-foreground">
      {list.steps.filter((step) => step.done).length} von {list.steps.length}
    </span>
  );
}

export function AloTaskChecklist({
  body,
  onChange,
}: {
  body: Record<string, unknown>;
  onChange: (expected: TaskChecklist, action: TaskStepAction) => boolean;
}) {
  const list = readTaskChecklist(body);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  if (!list)
    return (
      <p className="text-xs text-muted-foreground">
        Teilschritte nicht lesbar. Daten bleiben erhalten.
      </p>
    );
  const count = list.steps.filter((step) => step.done).length;
  const next = list.steps.find((step) => step.id === list.nextId);
  const commit = (action: TaskStepAction, success: string) => {
    if (!onChange(list, action)) {
      setMessage("Nicht geändert. Bitte aktualisierte Aufgabe prüfen.");
      return false;
    }
    setMessage(success);
    return true;
  };
  const append = () => {
    if (!title.trim() || list.steps.length >= MAX_TASK_STEPS) return;
    if (commit({ type: "add", id: crypto.randomUUID(), title }, "Teilschritt hinzugefügt."))
      setTitle("");
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(taskChecklistText(list));
      setMessage("Checkliste kopiert.");
    } catch {
      setMessage("Kopieren nicht möglich.");
    }
  };
  return (
    <details className="group mt-2 min-w-0">
      <summary className="flex min-h-11 list-none cursor-pointer items-center gap-2 rounded-lg text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block">
            Teilschritte{list.steps.length ? ` · ${count} von ${list.steps.length}` : ""}
          </span>
          {next && (
            <span className="block break-words text-xs text-muted-foreground">
              Nächster Schritt: {next.title}
            </span>
          )}
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className="shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      {list.steps.length > 0 && (
        <div className="pb-2">
          <progress
            aria-label="Fortschritt der Teilschritte"
            value={count}
            max={list.steps.length}
            className="w-full accent-foreground"
          />
        </div>
      )}
      <ul className="space-y-2" aria-label="Teilschritte">
        {list.steps.map((step, index) => (
          <li key={step.id} className="rounded-xl bg-secondary/60 p-2">
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="accent-foreground"
                checked={step.done}
                onChange={(e) =>
                  commit(
                    { type: "toggle", id: step.id, done: e.target.checked },
                    "Teilschritt aktualisiert.",
                  )
                }
              />
              <span
                className={`min-w-0 flex-1 break-words ${step.done ? "line-through text-muted-foreground" : ""}`}
              >
                {step.title}
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full disabled:opacity-30"
                aria-label={`${step.title} nach oben`}
                disabled={index === 0}
                onClick={() =>
                  commit(
                    { type: "move", id: step.id, direction: -1 },
                    `Position ${index} von ${list.steps.length}.`,
                  )
                }
              >
                <ArrowUp size={16} />
              </button>
              <button
                type="button"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full disabled:opacity-30"
                aria-label={`${step.title} nach unten`}
                disabled={index === list.steps.length - 1}
                onClick={() =>
                  commit(
                    { type: "move", id: step.id, direction: 1 },
                    `Position ${index + 2} von ${list.steps.length}.`,
                  )
                }
              >
                <ArrowDown size={16} />
              </button>
              {!step.done && (
                <button
                  type="button"
                  aria-pressed={list.nextId === step.id}
                  aria-label={`${step.title} als nächsten Schritt markieren`}
                  className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-xs"
                  onClick={() =>
                    commit(
                      { type: "mark", id: list.nextId === step.id ? null : step.id },
                      "Nächster Schritt aktualisiert.",
                    )
                  }
                >
                  {list.nextId === step.id && <Check size={14} />} Nächstes
                </button>
              )}
              <button
                type="button"
                className="ml-auto inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-muted-foreground"
                aria-label={`${step.title} entfernen`}
                onClick={() => {
                  if (
                    window.confirm(
                      "Diesen Teilschritt entfernen? Die Hauptaufgabe bleibt erhalten.",
                    )
                  )
                    commit({ type: "remove", id: step.id }, "Teilschritt entfernt.");
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {list.steps.length < MAX_TASK_STEPS && (
        <form
          className="mt-2 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            append();
          }}
        >
          <LineField
            className="min-w-0 flex-1"
            aria-label="Neuer Teilschritt"
            placeholder="Nächster kleiner Schritt"
            value={title}
            maxLength={MAX_TASK_STEP_TITLE}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button
            type="submit"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-secondary"
            aria-label="Teilschritt hinzufügen"
            disabled={!title.trim()}
          >
            <Plus size={18} />
          </button>
        </form>
      )}
      {list.steps.length > 0 && (
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground"
          onClick={() => void copy()}
        >
          <Copy size={16} /> Checkliste kopieren
        </button>
      )}
      <p role="status" className="text-xs text-muted-foreground">
        {message}
      </p>
    </details>
  );
}
