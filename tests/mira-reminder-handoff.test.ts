import assert from "node:assert/strict";
import test from "node:test";
import {
  parseMiraReminderCommand,
  saveMiraReminder,
  findReminderTasks,
  miraReminderFingerprint,
} from "../src/lib/mira-reminder.ts";
import { parseLocalMiraEntry, validateMiraActionCard } from "../src/lib/mira-action-cards.ts";
import {
  getAloOwner,
  setAloOwner,
  getAloOwnerEpoch,
  listAlo,
  putAlo,
} from "../src/lib/alo-store.ts";
import { handoffMiraTextToNexus } from "../src/lib/mira-nexus-draft.ts";
import { getDraft } from "../src/lib/chat-extras.ts";
test("voice-friendly explicit dates, no invented time; actual schema and draft only", () => {
  const now = new Date(2026, 11, 28, 12);
  assert.deepEqual(parseMiraReminderCommand("Erinnere mich daran Training morgen um 18 Uhr", now), {
    mode: "create",
    title: "Training",
    date: "2026-12-29",
    time: "18:00",
  });
  assert.deepEqual(
    parseMiraReminderCommand("Erinnerung ändern: Training am 03.01.2027 um 9:30", now),
    { mode: "change", title: "Training", date: "2027-01-03", time: "09:30" },
  );
  assert.equal(parseMiraReminderCommand("Erinnere mich daran Training 2027-02-30 18:30"), null);
  assert.equal(parseMiraReminderCommand("Erinnere mich daran Training morgen um 8"), null);
  const card = parseLocalMiraEntry("Erinnerung: Training 2027-01-03 18:30");
  assert.equal(card?.type, "saveReminder");
  assert.deepEqual(validateMiraActionCard(card), card);
});
test("reminders create or modify real task data only on confirm and preserve due date; edited Nexus draft, no messages, stale owner", () => {
  const old = globalThis.window,
    owner = getAloOwner();
  const local = new Map<string, string>(),
    session = new Map<string, string>();
  const mock = (m: Map<string, string>) => ({
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => m.set(k, v),
    removeItem: (k: string) => m.delete(k),
  });
  Object.defineProperty(globalThis, "window", {
    value: { localStorage: mock(local), sessionStorage: mock(session), dispatchEvent: () => true },
    configurable: true,
    writable: true,
  });
  try {
    setAloOwner("one");
    const epoch = getAloOwnerEpoch();
    const now = new Date(2026, 11, 28, 12).getTime();
    const draft = parseMiraReminderCommand("Erinnerung: Training 2027-01-03 18:30")!;
    assert.equal(listAlo("task").length, 0);
    const created = saveMiraReminder("one", epoch, draft, now);
    assert.equal(created.body.due, "2027-01-03");
    assert.equal(typeof created.body.notificationReminder, "string");
    assert.equal(saveMiraReminder("one", epoch, draft, now).id, created.id);
    const change = parseMiraReminderCommand("Erinnerung ändern: Training 2027-01-04 18:30")!;
    const match = findReminderTasks("one", epoch, "Training")[0];
    const fingerprint = miraReminderFingerprint(match.body);
    assert.throws(() => saveMiraReminder("one", epoch, change, now));
    const updated = saveMiraReminder("one", epoch, change, now, { id: match.id, fingerprint });
    assert.equal(updated.body.due, "2027-01-03");
    assert.throws(() => saveMiraReminder("one", epoch, change, now, { id: match.id, fingerprint }));
    handoffMiraTextToNexus({
      userId: "one",
      roomId: "a",
      availableRoomIds: ["a"],
      text: "Bearbeiteter Text",
      expectedDraft: "",
      choice: null,
      expectedOwnerEpoch: epoch,
    });
    assert.equal(getDraft("one", "room", "a"), "Bearbeiteter Text");
    setAloOwner("two");
    setAloOwner("one");
    assert.throws(() =>
      handoffMiraTextToNexus({
        userId: "one",
        roomId: "a",
        availableRoomIds: ["a"],
        text: "alt",
        expectedDraft: "Bearbeiteter Text",
        choice: "replace",
        expectedOwnerEpoch: epoch,
      }),
    );
    assert.throws(() => saveMiraReminder("one", epoch, draft, now));
    assert.equal(getDraft("one", "room", "a"), "Bearbeiteter Text");
  } finally {
    setAloOwner(owner);
    Object.defineProperty(globalThis, "window", { value: old, configurable: true, writable: true });
  }
});
