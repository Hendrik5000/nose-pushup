/** Lokales Aktivitaetsprotokoll: was Mira auf diesem Gerät gemacht hat. Kein Cloud-Sync. */

import { getAloOwner } from "./alo-store";
import { isMiraStep, undoMiraSteps, type MiraStep } from "./mira-doing";

export type MiraActivityKind = "chat" | "entry" | "browser" | "pointer" | "tour" | "error";

export type MiraActivityEntry = {
  kind: MiraActivityKind;
  label: string;
  at: string;
  /** What this entry wrote. Without it, or once `undone`, there is nothing to take back. */
  steps?: MiraStep[];
  undone?: true;
  /** The card in the chat it belongs to, so that it is not confirmed twice. */
  card?: string;
};

export const MIRA_ACTIVITY_EVENT = "alo-mira-activity-changed";
const ACTIVITY_KEY = "alo-mira-activity-v1";
const ACTIVITY_MAX_ENTRIES = 200;
const ACTIVITY_MAX_AGE_DAYS = 7;
const KINDS = new Set<MiraActivityKind>(["chat", "entry", "browser", "pointer", "tour", "error"]);

export const MIRA_ACTIVITY_KIND_LABELS: Record<MiraActivityKind, string> = {
  chat: "Anfrage",
  entry: "Gespeichert",
  browser: "Browser",
  pointer: "Bedienung",
  tour: "Tour",
  error: "Fehler",
};

function activityKey(userId?: string | null): string {
  const owner = userId ?? getAloOwner();
  return owner ? ACTIVITY_KEY + ":" + owner : ACTIVITY_KEY;
}

/** The parts beside the visible line, each only when it is complete. */
function extras(
  row: Pick<Partial<MiraActivityEntry>, "steps" | "undone" | "card">,
): Partial<MiraActivityEntry> {
  const steps =
    Array.isArray(row.steps) && row.steps.length > 0 && row.steps.every(isMiraStep)
      ? row.steps
      : undefined;
  return {
    ...(steps ? { steps } : {}),
    ...(row.undone === true ? { undone: true as const } : {}),
    ...(typeof row.card === "string" && row.card.length <= 200 ? { card: row.card } : {}),
  };
}

function sanitizeLabel(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.trim();
  if (text.length < 1 || text.length > 120 || /[<>]/.test(text)) return "";
  return text;
}

/** Zeichnet genau eine Mira-Aktivität auf. Blockierte Speicher werden still ignoriert. */
export function recordMiraActivity(input: {
  userId?: string | null;
  kind: MiraActivityKind;
  label: unknown;
  at?: string;
  steps?: MiraStep[];
  card?: string;
}): void {
  if (typeof window === "undefined") return;
  if (!KINDS.has(input.kind)) return;
  const label = privacyLabel(input.kind, sanitizeLabel(input.label));
  if (!label) return;
  const at =
    typeof input.at === "string" && !Number.isNaN(new Date(input.at).getTime())
      ? input.at
      : new Date().toISOString();
  let entries: MiraActivityEntry[];
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(activityKey(input.userId)) ?? "[]",
    );
    entries = Array.isArray(parsed) ? (parsed as MiraActivityEntry[]) : [];
    if (!Array.isArray(entries) || !entries.every((row) => row && typeof row === "object"))
      entries = [];
  } catch {
    entries = [];
  }
  const now = new Date(at).getTime();
  const kept = (Array.isArray(entries) ? entries : [])
    .filter(
      (row) =>
        row && KINDS.has(row.kind) && typeof row.label === "string" && typeof row.at === "string",
    )
    .filter((row) => {
      const age = now - new Date(row.at).getTime();
      return Number.isFinite(age) && age >= 0 && age < ACTIVITY_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
    });
  const next = [
    ...kept
      .map((row) => ({
        kind: row.kind,
        label: privacyLabel(row.kind, sanitizeLabel(row.label)),
        at: row.at,
        ...extras(row),
      }))
      .filter((row) => row.label),
    { kind: input.kind, label, at, ...extras(input) },
  ]
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(-ACTIVITY_MAX_ENTRIES);
  try {
    window.localStorage.setItem(activityKey(input.userId), JSON.stringify(next));
    window.dispatchEvent(new Event(MIRA_ACTIVITY_EVENT));
  } catch {
    /* Protokoll ist optional und bricht nie die eigentliche Aktion. */
  }
}

export function readMiraActivity(userId?: string | null): MiraActivityEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(activityKey(userId)) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return (parsed as MiraActivityEntry[])
      .filter(
        (row) =>
          row &&
          KINDS.has(row.kind) &&
          typeof row.label === "string" &&
          typeof row.at === "string" &&
          now - new Date(row.at).getTime() >= 0 &&
          now - new Date(row.at).getTime() < ACTIVITY_MAX_AGE_DAYS * 24 * 60 * 60 * 1000,
      )
      .map((row) => ({
        kind: row.kind,
        label: privacyLabel(row.kind, sanitizeLabel(row.label)),
        at: row.at,
        ...extras(row),
      }))
      .filter((row) => row.label)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 100);
  } catch {
    return [];
  }
}

const sameEntry = (a: MiraActivityEntry, b: MiraActivityEntry) =>
  a.at === b.at && a.kind === b.kind && a.label === b.label && a.card === b.card;

/** The last time this card was confirmed, unless that was taken back. */
export function confirmedMiraCard(userId: string, card: string): MiraActivityEntry | null {
  const entry = readMiraActivity(userId).find((one) => one.card === card);
  return entry && !entry.undone ? entry : null;
}

/** Takes back one entry. Returns how many of its parts were changed since then and stay. */
export function undoMiraActivity(userId: string, entry: MiraActivityEntry): number {
  const saved = readMiraActivity(userId).find((one) => sameEntry(one, entry));
  if (!saved?.steps || saved.undone) throw new Error("Das wurde bereits zurückgenommen.");
  const kept = undoMiraSteps(saved.steps, userId);
  const rows = JSON.parse(window.localStorage.getItem(activityKey(userId)) ?? "[]") as unknown[];
  window.localStorage.setItem(
    activityKey(userId),
    JSON.stringify(
      rows.map((row) =>
        row && typeof row === "object" && sameEntry(row as MiraActivityEntry, saved)
          ? { ...row, undone: true }
          : row,
      ),
    ),
  );
  window.dispatchEvent(new Event(MIRA_ACTIVITY_EVENT));
  return kept;
}

/** Browser- und Bedienungsprotokolle enthalten nur Ereignistyp und Schrittzahl. */
function privacyLabel(kind: MiraActivityKind, label: string): string {
  if (!label) return "";
  if (kind !== "browser" && kind !== "pointer") return label;
  const prefix = kind === "browser" ? "Web-Abfrage" : "Bedienung";
  const match = /^(Web-Abfrage|Bedienung): (\d{1,15}) (Schritt|Schritte)$/.exec(label);
  if (!match || match[1] !== prefix) return prefix;
  const count = Number(match[2]);
  return prefix + ": " + count + (count === 1 ? " Schritt" : " Schritte");
}

/** Kein Ziel, keine URL, kein Suchtext im persistenten Aktivitätsprotokoll. */
export function formatMiraWebActivityLabel(stepCount: unknown, _targetUrl: unknown): string {
  if (
    typeof stepCount !== "number" ||
    !Number.isSafeInteger(stepCount) ||
    stepCount < 0 ||
    stepCount > 999999999999999
  ) {
    return "Web-Abfrage";
  }
  return "Web-Abfrage: " + stepCount + (stepCount === 1 ? " Schritt" : " Schritte");
}

/** Nur Anzahl der beschriebenen Schritte, nie den Inhalt aufzeichnen. */
export function formatMiraPointerActivityLabel(transcript: readonly unknown[]): string {
  const count = transcript.filter((item) => typeof item === "string" && item.trim()).length;
  return "Bedienung: " + count + (count === 1 ? " Schritt" : " Schritte");
}

/** Einheitlicher Titel ohne doppelte Kategorie oder private Browserdetails. */
export function formatMiraActivityTitle(entry: MiraActivityEntry): string {
  const label = privacyLabel(entry.kind, sanitizeLabel(entry.label));
  if (entry.kind === "browser" || entry.kind === "pointer") {
    return label || MIRA_ACTIVITY_KIND_LABELS[entry.kind];
  }
  return (MIRA_ACTIVITY_KIND_LABELS[entry.kind] ?? entry.kind) + ": " + label;
}

/** Deutsch formulierte Protokollzeile fuer die feste Karte. */
export function formatMiraActivityLine(entry: MiraActivityEntry): string {
  return formatMiraActivityTitle(entry) + " · " + new Date(entry.at).toLocaleString("de-DE");
}
