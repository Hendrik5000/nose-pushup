/** Lokale, ehrliche Anfragen-Zaehlung pro Mira-Anbieter/Modell. Keine Token- oder Kostenzahlen. */

import { getAloOwner, localDay } from "./alo-store";
import { recordMiraActivity } from "./mira-activity-log";

export type MiraUsageEntry = {
  kind?: "text";
  provider: string;
  model: string;
  count: number;
  errors: number;
  lastUsed: string;
};

export const MIRA_USAGE_EVENT = "alo-mira-usage-changed";
const USAGE_KEY = "alo-mira-usage-v1";
const USAGE_MAX_ENTRIES = 40;
const USAGE_MAX_AGE_DAYS = 30;

function usageKey(userId?: string | null): string {
  const owner = userId ?? getAloOwner();
  return owner ? USAGE_KEY + ":" + owner : USAGE_KEY;
}

function sanitizeName(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  const text = value.trim();
  if (text.length < 1 || text.length > maxLength || /[<>]/.test(text)) return "";
  return text;
}

function parseUsageRows(value: unknown, now: number): MiraUsageEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row: unknown) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Partial<MiraUsageEntry>;
    const provider = sanitizeName(item.provider, 60);
    const model = sanitizeName(item.model, 80);
    if (
      !provider ||
      !model ||
      typeof item.count !== "number" ||
      !Number.isSafeInteger(item.count) ||
      item.count < 1 ||
      typeof item.errors !== "number" ||
      !Number.isSafeInteger(item.errors) ||
      item.errors < 0 ||
      item.errors > item.count ||
      typeof item.lastUsed !== "string"
    )
      return [];
    const age = now - new Date(item.lastUsed).getTime();
    if (!Number.isFinite(age) || age < 0 || age >= USAGE_MAX_AGE_DAYS * 24 * 60 * 60 * 1000)
      return [];
    return [
      {
        ...(item.kind === "text" ? { kind: "text" as const } : {}),
        provider,
        model,
        count: item.count,
        errors: item.errors,
        lastUsed: item.lastUsed,
      },
    ];
  });
}

/** Existing call sites record completed text-chat requests (including text answers to images).
 * Legacy rows have no kind and must not be retroactively classified.
 * Media generators do not call this recorder; no image generation count is inferred.
 */
export function recordMiraUsage(input: {
  userId?: string | null;
  provider?: unknown;
  model?: unknown;
  ok: boolean;
}): void {
  if (typeof window === "undefined") return;
  const provider = sanitizeName(input.provider, 60);
  if (!provider) return;
  const model = sanitizeName(input.model, 80) || "unbekannt";
  recordMiraActivity({ userId: input.userId, kind: "chat", label: provider + " · " + model });
  const now = new Date();
  let entries: MiraUsageEntry[];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(usageKey(input.userId)) ?? "[]");
    entries = parseUsageRows(parsed, now.getTime());
  } catch {
    entries = [];
  }
  const existing = entries.find(
    (row) => row && row.provider === provider && row.model === model && row.kind === "text",
  );
  const next: MiraUsageEntry = existing
    ? {
        ...existing,
        count: Math.min(Number.MAX_SAFE_INTEGER, existing.count + 1),
        errors: Math.min(Number.MAX_SAFE_INTEGER, existing.errors + (input.ok ? 0 : 1)),
        lastUsed: now.toISOString(),
      }
    : {
        kind: "text",
        provider,
        model,
        count: 1,
        errors: input.ok ? 0 : 1,
        lastUsed: now.toISOString(),
      };
  const kept = entries
    .filter((row) => row && row !== existing && row.provider && row.model)
    .filter((row) => {
      const age = now.getTime() - new Date(row.lastUsed).getTime();
      return Number.isFinite(age) && age < USAGE_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
    })
    .filter(
      (row) => row.provider !== next.provider || row.model !== next.model || row.kind !== next.kind,
    );
  const pruned = [next, ...kept]
    .sort((a, b) => b.lastUsed.localeCompare(a.lastUsed))
    .slice(0, USAGE_MAX_ENTRIES);
  try {
    window.localStorage.setItem(usageKey(input.userId), JSON.stringify(pruned));
    window.dispatchEvent(new Event(MIRA_USAGE_EVENT));
  } catch {
    /* Volles oder blockiertes Gerät: Zaehlung ist optional, nie ein Fehler. */
  }
}

export function readMiraUsage(userId?: string | null): MiraUsageEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(usageKey(userId)) ?? "[]");
    return parseUsageRows(parsed, Date.now())
      .sort((a, b) => b.count - a.count)
      .slice(0, USAGE_MAX_ENTRIES);
  } catch {
    return [];
  }
}

/** Deutsch formulierte Zusammenfassung fuer die Einstellungs-Karte. */
export function formatMiraUsageLine(entry: MiraUsageEntry): string {
  const day = localDay(new Date(entry.lastUsed));
  return (
    entry.provider +
    " · " +
    entry.model +
    ": " +
    entry.count.toLocaleString("de-DE") +
    " Anfragen" +
    (entry.errors ? ", " + entry.errors.toLocaleString("de-DE") + " Fehler" : "") +
    ", zuletzt " +
    day
  );
}
