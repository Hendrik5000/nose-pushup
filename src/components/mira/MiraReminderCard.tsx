import { useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner, type AloRecord } from "@/lib/alo-store";
import { findReminderTasks, saveMiraReminder, miraReminderFingerprint } from "@/lib/mira-reminder";
import {
  readTaskReminder,
  reminderDeviceMessage,
  type DeviceReminderState,
} from "@/lib/alo-task-reminder";
import { taskNotificationsEnabled } from "@/lib/task-notifications";
import type { MiraReminderActionCard } from "@/lib/mira-action-cards";

function deviceState(userId: string): DeviceReminderState {
  try {
    if (typeof Notification === "undefined") return "unsupported";
    if (!taskNotificationsEnabled(window.localStorage, userId)) return "disabled";
    if (Notification.permission === "granted") return "enabled";
    return Notification.permission === "denied" ? "denied" : "default";
  } catch {
    return "unavailable";
  }
}
export function MiraReminderCard({
  action,
  userId,
}: {
  action: MiraReminderActionCard;
  userId: string;
}) {
  const currentEpoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [epoch] = useState(getAloOwnerEpoch);
  const [matches, setMatches] = useState<AloRecord[] | null>(null);
  const [selected, setSelected] = useState("");
  const [status, setStatus] = useState("");
  const [saved, setSaved] = useState(false);
  if (getAloOwner() !== userId || currentEpoch !== epoch) return null;
  const selectedTask = matches?.find((row) => row.id === selected);
  const load = () => {
    try {
      setMatches(findReminderTasks(userId, epoch, action.title));
      setSelected("");
      setStatus("");
    } catch {
      setMatches(null);
      setStatus("Aufgaben nicht verfügbar.");
    }
  };
  const confirm = () => {
    try {
      saveMiraReminder(
        userId,
        epoch,
        action,
        Date.now(),
        selectedTask
          ? { id: selectedTask.id, fingerprint: miraReminderFingerprint(selectedTask.body) }
          : undefined,
      );
      setSaved(true);
      setStatus("Erinnerung gespeichert.");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Nicht gespeichert.");
    }
  };
  return (
    <section
      className="mt-3 space-y-3 rounded-2xl border border-border bg-card/80 p-3"
      aria-label="Erinnerungsvorschlag"
    >
      <h3 className="break-words text-sm font-semibold">
        {action.mode === "create" ? "Neue Erinnerung" : "Erinnerung ändern"} · {action.title}
      </h3>
      <p className="text-sm">
        {new Date(action.date + "T12:00:00").toLocaleDateString("de-DE")} · {action.time} Uhr
        (Gerätezeit)
      </p>
      <p className="text-xs text-muted-foreground">
        {reminderDeviceMessage(deviceState(userId))} Keine garantierte Hintergrundzustellung.
      </p>
      {action.mode === "change" && !saved && (
        <>
          <button
            type="button"
            className="min-h-11 rounded-xl border border-border px-3 text-xs"
            onClick={load}
          >
            {matches ? "Aufgaben erneut prüfen" : "Passende offene Aufgaben anzeigen"}
          </button>
          {matches &&
            (!matches.length ? (
              <p className="text-xs">Keine passende offene Aufgabe gefunden.</p>
            ) : (
              <label className="block text-xs">
                Aufgabe auswählen
                <select
                  className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-2 text-sm"
                  value={selected}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  <option value="">Auswählen</option>
                  {matches.map((row) => {
                    const alarm = readTaskReminder(row.body);
                    return (
                      <option value={row.id} key={row.id}>
                        {String(row.body.title)} · {String(row.body.due ?? "ohne Frist")} ·{" "}
                        {alarm.mode === "custom"
                          ? new Date(alarm.at).toLocaleString("de-DE")
                          : alarm.mode === "off"
                            ? "aus"
                            : "Standard"}
                      </option>
                    );
                  })}
                </select>
              </label>
            ))}
          <p className="text-xs text-muted-foreground">
            Der Aufgabentermin bleibt unverändert. Nur der Gerätehinweis wird geändert.
          </p>
        </>
      )}
      {!saved && (
        <button
          type="button"
          className="min-h-11 rounded-xl bg-primary px-4 text-sm text-primary-foreground disabled:opacity-50"
          disabled={action.mode === "change" && !selectedTask}
          onClick={confirm}
        >
          Erinnerung speichern
        </button>
      )}
      {status && (
        <p role="status" className="text-xs">
          {status}
        </p>
      )}
    </section>
  );
}
