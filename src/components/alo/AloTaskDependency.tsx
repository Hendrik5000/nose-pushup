import { useState } from "react";
import type { AloRecord } from "@/lib/alo-store";
import {
  dependencyOptions,
  resolveTaskDependency,
  taskDependency,
} from "@/lib/alo-task-dependency";

export function AloTaskDependency({
  task,
  rows,
  onSave,
  onOpen,
}: {
  task: AloRecord;
  rows: readonly AloRecord[];
  onSave: (expected: string | null, next: string | null) => boolean;
  onOpen: (id: string) => boolean;
}) {
  const saved = taskDependency(task.body);
  const target = saved && saved !== task.id ? resolveTaskDependency(rows, saved) : null;
  const [editing, setEditing] = useState(false);
  const [expected, setExpected] = useState<string | null>(null);
  const [selection, setSelection] = useState("");
  const [status, setStatus] = useState("");
  const options = editing ? dependencyOptions(rows, task.id) : [];
  const valid = !selection || options.some(({ id }) => id === selection);
  const title =
    target && typeof target.body.title === "string" && target.body.title.trim()
      ? target.body.title
      : "Unbenannte Aufgabe";
  return (
    <div className="space-y-2 min-w-0">
      {saved && <p className="text-xs text-muted-foreground">Verknüpfte Voraussetzung</p>}
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        {saved &&
          (target ? (
            <button
              type="button"
              className="alo-text-action min-h-11 min-w-0 max-w-full break-words text-left"
              onClick={() => {
                if (!onOpen(target.id)) setStatus("Aufgabe nicht verfügbar.");
              }}
            >
              {title} · {target.body.done ? "erledigt" : "offen"} →
            </button>
          ) : (
            <p className="text-xs min-w-0">
              Aufgabe nicht verfügbar. Referenz ersetzen oder entfernen.
            </p>
          ))}
        {!editing && (
          <button
            type="button"
            className="alo-text-action min-h-11"
            aria-label={saved ? "Verknüpfung bearbeiten" : undefined}
            onClick={() => {
              setExpected(saved);
              setSelection(saved ?? "");
              setStatus("");
              setEditing(true);
            }}
          >
            {saved ? "Ändern" : "Voraussetzung hinzufügen"}
          </button>
        )}
      </div>
      {editing && (
        <>
          <label className="block text-xs text-muted-foreground">
            Andere Aufgabe als Voraussetzung
            <select
              className="w-full min-h-11 min-w-0 max-w-full"
              value={selection}
              onChange={(e) => setSelection(e.target.value)}
            >
              <option value="">Keine Verknüpfung</option>
              {selection && !valid && (
                <option value={selection} disabled>
                  Nicht verfügbar oder unzulässig
                </option>
              )}
              {options.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-muted-foreground">
            Eine Verknüpfung zur Orientierung. Termine, Erinnerungen und Aufgabenstatus ändern sich
            nicht automatisch.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="alo-btn-primary min-h-11"
              disabled={!valid}
              onClick={() => {
                if (!valid) return;
                if (!onSave(expected, selection || null)) {
                  setStatus("Nicht gespeichert. Aufgabe geändert oder Konto gewechselt.");
                  return;
                }
                setEditing(false);
                setStatus("");
              }}
            >
              Verknüpfung speichern
            </button>
            <button
              type="button"
              className="alo-text-action min-h-11"
              onClick={() => {
                setEditing(false);
                setStatus("");
              }}
            >
              Abbrechen
            </button>
          </div>
        </>
      )}
      {status && (
        <p role="status" className="text-xs">
          {status}
        </p>
      )}
    </div>
  );
}
