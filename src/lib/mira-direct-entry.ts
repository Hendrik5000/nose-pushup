import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import {
  parseLocalMiraEntry,
  type MiraActionCard,
  type MiraSavableCard,
} from "./mira-action-cards";
import { recordMiraActivity, readMiraActivity } from "./mira-activity-log";
import { viewMiraAction } from "./mira-action-view";
import { doMiraAction } from "./mira-doing";
import { validateMiraVisualAnswer, type MiraVisualAnswer } from "./mira-visual-answer";

type DirectEntry = Exclude<
  MiraSavableCard,
  { type: "saveDocument" | "setAlarm" | "createRoutine" }
>;

/** Only direct personal entries; no app opening, invitations, changes to reminders or recurring actions. */
function isDirectPart(card: MiraActionCard): card is DirectEntry {
  return (
    card.type === "createAloEntry" ||
    card.type === "createCalendarEntry" ||
    (card.type === "saveReminder" && card.mode === "create") ||
    card.type === "logHealth" ||
    card.type === "addShopping" ||
    card.type === "addCountdown" ||
    card.type === "addGrade" ||
    card.type === "createCards"
  );
}

export function canDirectMiraEntry(card: MiraActionCard): boolean {
  return card.type === "bundle" ? card.actions.every(isDirectPart) : isDirectPart(card);
}

export type DirectMiraReceipt = {
  status: "saved" | "already-present" | "error";
  reply: string;
  visual?: MiraVisualAnswer;
};

/**
 * The fresh, literal user submission is the only authority for an automatic write.
 * Never call with model output, restored chat content, a suggested follow-up or an attachment.
 * Re-parse here; the existing validation, account/epoch check and rollback also run at the writer.
 */
export function saveDirectMiraEntry(
  input: string,
  userId: string,
  expectedEpoch: number,
): DirectMiraReceipt | null {
  const card = parseLocalMiraEntry(input);
  if (!card || !canDirectMiraEntry(card)) return null;
  if (!userId || userId !== getAloOwner() || expectedEpoch !== getAloOwnerEpoch())
    return { status: "error", reply: "Nicht gespeichert: Das Konto wurde gewechselt." };

  const parts = (card.type === "bundle" ? card.actions : [card]).filter(isDirectPart);
  const views = parts.map(viewMiraAction);
  const lines = views.map((view) => {
    const values = view.values.map(({ value, label }) => `${value} ${label}`).join(", ");
    const content =
      view.kind === "Werte" ? values : [view.title, values].filter(Boolean).join(" · ");
    return {
      label: view.kind,
      detail: [content, ...view.details].filter(Boolean).join(" · "),
    };
  });

  // Prevent a history reload or a card render from causing a second write: the result
  // is a read-only receipt, not a savable action card.
  try {
    const steps = doMiraAction(card, userId, expectedEpoch);
    const status = steps.length ? "saved" : "already-present";
    const title = status === "saved" ? "Einträge erledigt" : "Bereits vorhanden";
    const summary = lines.map(({ label, detail }) => `${label}: ${detail}`).join("; ");
    let undo = false;
    if (steps.length) {
      const at = new Date().toISOString();
      const label = (views.length === 1 ? views[0].kind : `${views.length} Einträge`) + " · Mira";
      recordMiraActivity({ userId, kind: "entry", label, at, steps });
      undo = readMiraActivity(userId).some((entry) => entry.at === at && entry.label === label);
    }
    const visual = validateMiraVisualAnswer({
      type: "list",
      schemaVersion: 1,
      title,
      items: [
        ...lines.map(({ label, detail }) => ({
          label,
          detail: detail.length > 120 ? detail.slice(0, 119) + "…" : detail,
        })),
        ...(lines.length === 1 ? [{ label: "Bereich", detail: views[0].place.label }] : []),
      ],
    });
    const suffix = undo ? " Rückgängig im Mira-Aktivitätsverlauf." : "";
    const prefix =
      status === "already-present"
        ? "Bereits vorhanden"
        : parts.some((one) => one.type === "addShopping")
          ? "Erledigt (vorhandene Listeneinträge bleiben unverändert)"
          : "Gespeichert";
    return {
      status,
      reply: `${prefix}: ${summary}.${suffix}`,
      ...(visual ? { visual } : {}),
    };
  } catch (error) {
    return {
      status: "error",
      reply:
        "Der Eintrag konnte nicht abgeschlossen werden. " +
        (error instanceof Error ? error.message : "Bitte prüfe deine Eingabe."),
    };
  }
}
