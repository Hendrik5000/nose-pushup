import { useState } from "react";
import type { AloBody } from "@/lib/alo-store";
import {
  MAX_TASK_ESTIMATE_MINUTES,
  parseTaskEstimate,
  taskEstimateMinutes,
} from "@/lib/alo-task-estimate";

export function AloTaskEstimate({
  body,
  onSave,
}: {
  body: AloBody;
  onSave: (expected: number | null, estimate: number | null) => boolean;
}) {
  const saved = taskEstimateMinutes(body);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [expected, setExpected] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const parsed = parseTaskEstimate(text);
  return (
    <div className="space-y-2 min-w-0">
      {!editing ? (
        <button
          type="button"
          className="alo-text-action min-h-11"
          onClick={() => {
            setExpected(saved);
            setText(saved === null ? "" : String(saved));
            setStatus("");
            setEditing(true);
          }}
        >
          {saved === null ? "Aufwand hinzufügen" : `Aufwand: ${saved} Min. · Ändern`}
        </button>
      ) : (
        <>
          <label className="block text-xs text-muted-foreground">
            Geschätzter Aufwand (Minuten)
            <input
              type="text"
              inputMode="numeric"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setStatus("");
              }}
              placeholder="Optional"
              className="w-full"
            />
          </label>
          <p className="text-xs text-muted-foreground">
            1–{MAX_TASK_ESTIMATE_MINUTES} Minuten; leer lassen, um die Schätzung zu entfernen.
            Fälligkeit und Erinnerung bleiben gleich.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="alo-btn-primary min-h-11"
              disabled={parsed === undefined}
              onClick={() => {
                if (parsed === undefined) return;
                if (!onSave(expected, parsed)) {
                  setStatus("Nicht gespeichert. Aufgabe geändert oder Konto gewechselt.");
                  return;
                }
                setEditing(false);
                setStatus("Aufwand gespeichert.");
              }}
            >
              Speichern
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
          {parsed === undefined && (
            <p role="status" className="text-xs">
              Bitte ganze Minuten im gültigen Bereich eingeben.
            </p>
          )}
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

export function AloTaskTimeFilter({
  budget,
  count,
  onChange,
}: {
  budget: number | null;
  count: number;
  onChange: (budget: number | null) => void;
}) {
  return (
    <div className="space-y-1">
      <label className="block text-sm">
        Verfügbare Zeit
        <select
          className="w-full min-h-11"
          value={budget ?? ""}
          onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)}
        >
          <option value="">Alle Aufgaben</option>
          {[5, 10, 15, 20, 30, 45, 60, 90, 120].map((minutes) => (
            <option key={minutes} value={minutes}>
              Bis {minutes} Minuten
            </option>
          ))}
        </select>
      </label>
      {budget !== null && (
        <p role="status" className="text-xs text-muted-foreground">
          {count} passende offene {count === 1 ? "Aufgabe" : "Aufgaben"}. Aufgaben ohne
          Zeitschätzung sind nicht enthalten.
        </p>
      )}
    </div>
  );
}
