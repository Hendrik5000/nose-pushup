import type { AloBody, AloRecord } from "./alo-store";
import { readTaskChecklist } from "./alo-task-checklist";
import { resolveTaskDependency, taskDependency } from "./alo-task-dependency";
import { taskEstimateMinutes } from "./alo-task-estimate";
import { readTaskReminder, taskReminderTime, type DeviceReminderState } from "./alo-task-reminder";
import { isTaskWaiting, taskWait } from "./alo-task-wait";

export function taskCardSummary({
  body,
  rows,
  today,
  deviceState,
}: {
  body: AloBody;
  rows: readonly AloRecord[];
  today: string;
  deviceState: DeviceReminderState;
}) {
  const values: string[] = [];
  if (isTaskWaiting(body, today)) {
    const wait = taskWait(body);
    values.push(
      wait === "manual"
        ? "Wartet auf Rückmeldung"
        : `Wartet bis ${wait?.split("-").reverse().join(".")}`,
    );
  }
  const estimate = taskEstimateMinutes(body);
  if (estimate !== null) values.push(`${estimate} Min.`);
  const linked = taskDependency(body);
  if (linked) {
    const target = resolveTaskDependency(rows, linked);
    values.push(
      target
        ? target.body.done
          ? "Voraussetzung erledigt"
          : "Voraussetzung offen"
        : "Voraussetzung fehlt",
    );
  }
  if (!body.done) {
    const reminder = readTaskReminder(body);
    if (reminder.mode === "off") values.push("Erinnerung aus");
    else if (reminder.mode === "invalid") values.push("Erinnerung ungültig");
    else if (reminder.mode === "custom")
      values.push(
        `Erinnerung: ${new Date(reminder.at).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}`,
      );
    if (taskReminderTime(body) !== null && deviceState !== "enabled")
      values.push("Gerätehinweis nicht verfügbar");
  }
  const checklist = readTaskChecklist(body);
  const next = checklist?.steps.find((step) => step.id === checklist.nextId);
  return {
    text: values.join(" · "),
    next: next?.title ?? null,
    invalidChecklist: checklist === null,
  };
}
