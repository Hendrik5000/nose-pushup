import { useState } from "react";
import type { AloBody } from "@/lib/alo-store";
import {
  localReminderInput,
  parseLocalReminder,
  readTaskReminder,
  reminderDeviceMessage,
  reminderFingerprint,
  taskReminderTime,
  type DeviceReminderState,
} from "@/lib/alo-task-reminder";

export function AloTaskReminder({
  body,
  now,
  deviceState,
  onSave,
}: {
  body: AloBody;
  now: number;
  deviceState: DeviceReminderState;
  onSave: (expected: string, next: string | null) => boolean;
}) {
  const saved = readTaskReminder(body);
  const at = taskReminderTime(body);
  const [editing, setEditing] = useState(false);
  const [mode, setMode] = useState("due");
  const [date, setDate] = useState("");
  const [expected, setExpected] = useState("");
  const [status, setStatus] = useState("");
  if (body.done) return null;
  const parsed = parseLocalReminder(date);
  const valid = mode !== "custom" || (parsed !== null && Date.parse(parsed) > now);
  const label =
    saved.mode === "invalid"
      ? "Ungültige Erinnerung"
      : saved.mode === "off"
        ? "Erinnerung aus"
        : saved.mode === "due"
          ? "Erinnerung bei Fälligkeit"
          : `Erinnerung: ${new Date(saved.at).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}`;
  return (
    <div className="space-y-1 min-w-0">
      {!editing ? (
        <button
          type="button"
          className="alo-text-action min-h-11 max-w-full"
          onClick={() => {
            setExpected(reminderFingerprint(body));
            setMode(saved.mode === "invalid" ? "off" : saved.mode);
            setDate(saved.mode === "custom" ? localReminderInput(saved.at) : "");
            setStatus("");
            setEditing(true);
          }}
        >
          {label} · Ändern
        </button>
      ) : (
        <>
          <label className="block text-xs text-muted-foreground">
            Geräteerinnerung
            <select
              className="w-full min-h-11"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option value="due">Bei Fälligkeit (Standard)</option>
              <option value="custom">Eigener Zeitpunkt</option>
              <option value="off">Keine Geräteerinnerung</option>
            </select>
          </label>
          {mode === "custom" && (
            <label className="block text-xs text-muted-foreground">
              Erinnern am
              <input
                type="datetime-local"
                className="w-full min-w-0"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          )}
          <p className="text-xs text-muted-foreground">
            Ein eigener Zeitpunkt ersetzt nur die Geräteerinnerung bei Fälligkeit. Der
            Aufgabentermin bleibt gleich. Eingabe in deiner Gerätezeitzone.
          </p>
          {!valid && (
            <p role="status" className="text-xs">
              Bitte einen gültigen zukünftigen Zeitpunkt wählen.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="alo-btn-primary min-h-11"
              disabled={!valid}
              onClick={() => {
                const next = mode === "due" ? null : mode === "off" ? "off" : parsed;
                if (!valid || !onSave(expected, next)) {
                  setStatus("Nicht gespeichert. Aufgabe geändert oder Konto gewechselt.");
                  return;
                }
                setEditing(false);
                setStatus("");
              }}
            >
              Erinnerung speichern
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
      {at !== null && (
        <p className="text-xs text-muted-foreground">{reminderDeviceMessage(deviceState)}</p>
      )}
      {saved.mode === "due" && at === null && (
        <p className="text-xs text-muted-foreground">Ohne Fälligkeit kein Standardhinweis.</p>
      )}
      {status && (
        <p role="status" className="text-xs">
          {status}
        </p>
      )}
    </div>
  );
}
