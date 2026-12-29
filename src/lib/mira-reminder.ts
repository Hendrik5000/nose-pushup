import { getAloOwner, getAloOwnerEpoch, listAlo, putAlo, type AloRecord } from "./alo-store";
import { calendarDate, validateCalendarDraft } from "./alo-calendar";
import { parseLocalReminder, patchTaskReminder, reminderFingerprint } from "./alo-task-reminder";
export type MiraReminderDraft = {
  mode: "create" | "change";
  title: string;
  date: string;
  time: string;
};
const COMMAND =
  /^(?:bitte\s+)?(?:(erinnerung\s+ändern|ändere\s+(?:die\s+)?erinnerung(?:\s+für)?|change reminder)|(erinnerung|erinnere\s+mich(?:\s+daran)?|remind me))(?:[:,]\s*|\s+|$)/i;
export function isMiraReminderCommand(text: string) {
  return COMMAND.test(text.trim()) || /^(?:erinnerung|erinnerung ändern):$/i.test(text.trim());
}
export function validateMiraReminder(value: unknown): MiraReminderDraft | null {
  if (!value || typeof value !== "object") return null;
  const draft = value as Partial<MiraReminderDraft>;
  if (draft.mode !== "create" && draft.mode !== "change") return null;
  const checked = validateCalendarDraft(draft);
  if (
    !checked ||
    checked.title.length > 80 ||
    /(?:https?:\/\/|www\.)/i.test(checked.title) ||
    !parseLocalReminder(checked.date + "T" + checked.time)
  )
    return null;
  return { mode: draft.mode, title: checked.title, date: checked.date, time: checked.time };
}
export function parseMiraReminderCommand(
  input: string,
  now = new Date(),
): MiraReminderDraft | null {
  const clean = input.trim().replace(/\.$/, "");
  const prefix = clean.match(COMMAND);
  if (!prefix) return null;
  const rest = clean.slice(prefix[0].length);
  const match = rest.match(
    /^(.+?)\s+(?:am\s+)?(\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4}|heute|morgen)\s+(?:um\s+)?(\d{1,2})(?::(\d{2}))?(?:\s*Uhr)?$/i,
  );
  if (!match || (!match[4] && !/Uhr$/i.test(rest))) return null;
  let date = match[2].toLowerCase();
  if (date === "heute" || date === "morgen") {
    const next = new Date(now);
    if (date === "morgen") next.setDate(next.getDate() + 1);
    date = calendarDate(next);
  } else if (date.includes(".")) {
    const [day, month, year] = date.split(".");
    date = year + "-" + month.padStart(2, "0") + "-" + day.padStart(2, "0");
  }
  return validateMiraReminder({
    mode: prefix[1] ? "change" : "create",
    title: match[1].trim().replace(/,$/, ""),
    date,
    time: match[3].padStart(2, "0") + ":" + (match[4] ?? "00"),
  });
}
function assertOwner(userId: string, epoch: number) {
  if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt.");
}
export function findReminderTasks(userId: string, epoch: number, title: string): AloRecord[] {
  assertOwner(userId, epoch);
  const normalized = title.trim().toLocaleLowerCase("de");
  return listAlo("task", userId).filter(
    (row) =>
      !row.body.done &&
      !row.conflict &&
      typeof row.body.title === "string" &&
      row.body.title.trim().toLocaleLowerCase("de") === normalized,
  );
}
export function saveMiraReminder(
  userId: string,
  epoch: number,
  draft: MiraReminderDraft,
  now = Date.now(),
  expected?: { id: string; fingerprint: string },
) {
  assertOwner(userId, epoch);
  const valid = validateMiraReminder(draft);
  const at = valid ? parseLocalReminder(valid.date + "T" + valid.time) : null;
  if (!valid || !at || !Number.isFinite(now) || Date.parse(at) <= now)
    throw Error("Bitte einen zukünftigen gültigen Zeitpunkt wählen.");
  if (valid.mode === "create") {
    const rows = findReminderTasks(userId, epoch, valid.title);
    const duplicate = rows.find((row) => row.body.notificationReminder === at);
    if (duplicate) return duplicate;
    return putAlo(
      "task",
      {
        title: valid.title,
        text: valid.title,
        done: false,
        source: "Mira",
        due: valid.date,
        notificationReminder: at,
      },
      undefined,
      userId,
    );
  }
  if (!expected) throw Error("Bitte zuerst eine Aufgabe auswählen.");
  const current = findReminderTasks(userId, epoch, valid.title).find(
    (row) => row.id === expected.id,
  );
  if (!current) throw Error("Aufgabe nicht mehr verfügbar.");
  const body = patchTaskReminder(current.body, expected.fingerprint, at, now);
  if (!body) throw Error("Aufgabe wurde geändert. Bitte erneut prüfen.");
  return putAlo("task", body, current.id, userId);
}
export const miraReminderFingerprint = reminderFingerprint;
