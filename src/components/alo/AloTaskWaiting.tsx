import { useState } from "react";
import type { AloBody } from "@/lib/alo-store";
import { isTaskWaiting, taskWait, type TaskWait } from "@/lib/alo-task-wait";

export function AloTaskWaiting({
  body,
  today,
  onSave,
}: {
  body: AloBody;
  today: string;
  onSave: (expected: TaskWait, next: TaskWait) => boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [expected, setExpected] = useState<TaskWait>(null);
  const [mode, setMode] = useState("manual");
  const [date, setDate] = useState("");
  const [status, setStatus] = useState("");
  const waiting = isTaskWaiting(body, today);
  const saved = taskWait(body);
  const next = mode === "active" ? null : mode === "manual" ? "manual" : date;
  const valid = mode !== "date" || (taskWait({ waitUntil: date }) === date && date > today);
  if (body.done) return null;
  return (
    <div className="space-y-2 min-w-0">
      {!editing ? (
        <button
          type="button"
          className="alo-text-action min-h-11"
          onClick={() => {
            setExpected(saved);
            setMode(waiting && saved !== "manual" ? "date" : "manual");
            setDate(waiting && saved !== "manual" ? (saved ?? "") : "");
            setStatus("");
            setEditing(true);
          }}
        >
          {waiting
            ? saved === "manual"
              ? "Wartet auf Rückmeldung · Ändern"
              : `Wartet bis ${saved?.split("-").reverse().join(".")} · Ändern`
            : "Aufgabe zurückstellen"}
        </button>
      ) : (
        <>
          <label className="block text-xs text-muted-foreground">
            Aufgabenstatus
            <select
              className="w-full min-h-11"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option value="manual">Auf Rückmeldung warten</option>
              <option value="date">Bis zu einem Tag warten</option>
              <option value="active">Jetzt aktiv</option>
            </select>
          </label>
          {mode === "date" && (
            <label className="block text-xs text-muted-foreground">
              Wieder aktiv am
              <input
                className="w-full"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          )}
          <p className="text-xs text-muted-foreground">
            Fälligkeit und vorhandene Erinnerungen bleiben unverändert. Ein gewählter Tag bezieht
            sich auf die Kalenderzeit dieses Geräts.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="alo-btn-primary min-h-11"
              disabled={!valid}
              onClick={() => {
                if (!valid) return;
                if (!onSave(expected, next)) {
                  setStatus("Nicht gespeichert. Aufgabe geändert oder Konto gewechselt.");
                  return;
                }
                setEditing(false);
                setStatus("");
              }}
            >
              Status speichern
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
          {!valid && (
            <p role="status" className="text-xs">
              Wähle einen zukünftigen Kalendertag.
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
