import { useState } from "react";
import type { AloBody } from "@/lib/alo-store";
import { taskPriority, taskPriorityFingerprint, type TaskPriority } from "@/lib/alo-task-priority";

export function AloTaskPriority({
  body,
  onSave,
}: {
  body: AloBody;
  onSave: (expected: string, value: TaskPriority) => boolean;
}) {
  const [status, setStatus] = useState("");
  if (body.done) return null;
  return (
    <div className="space-y-1 min-w-0">
      <label className="block text-xs text-muted-foreground">
        Priorität
        <select
          className="w-full min-h-11"
          aria-label="Priorität"
          value={taskPriority(body)}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (value !== "high" && value !== "normal" && value !== "low") return;
            setStatus(
              onSave(taskPriorityFingerprint(body), value)
                ? "Priorität gespeichert."
                : "Nicht gespeichert. Aufgabe geändert oder Konto gewechselt.",
            );
          }}
        >
          {taskPriority(body) === "unknown" && (
            <option value="unknown" disabled>
              Unbekannt
            </option>
          )}
          <option value="high">Hoch</option>
          <option value="normal">Normal</option>
          <option value="low">Niedrig</option>
        </select>
      </label>
      {status && (
        <p role="status" className="text-xs">
          {status}
        </p>
      )}
    </div>
  );
}
