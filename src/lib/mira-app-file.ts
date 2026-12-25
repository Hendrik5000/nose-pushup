import {
  MARKETPLACE_MAX_MANIFEST_BYTES,
  validateMarketplaceAuthoredManifest,
  type MarketplaceAuthoredManifest,
} from "@/lib/marketplace-authoring";

export const MIRA_APP_FILE_TYPE = "alo-mira-app" as const;
export const MIRA_APP_FILE_VERSION = 1 as const;
export const MIRA_APP_FILE_MAX_BYTES = MARKETPLACE_MAX_MANIFEST_BYTES + 1024;

/** The file is a blueprint only: no account identifiers, grants, or saved app entries. */
export function serializeMiraAppFile(input: unknown): string {
  const manifest = validateMarketplaceAuthoredManifest(input);
  const text = JSON.stringify({
    type: MIRA_APP_FILE_TYPE,
    version: MIRA_APP_FILE_VERSION,
    manifest,
  });
  if (new TextEncoder().encode(text).byteLength > MIRA_APP_FILE_MAX_BYTES) {
    throw new Error("Die App-Datei ist zu groß.");
  }
  return text;
}

/** Never execute, install, or publish imported content. Return a validated blueprint only. */
export function parseMiraAppFile(text: string): MarketplaceAuthoredManifest {
  if (new TextEncoder().encode(text).byteLength > MIRA_APP_FILE_MAX_BYTES) {
    throw new Error("Die App-Datei ist zu groß.");
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("Die App-Datei ist kein gültiges JSON.");
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error("Keine unterstützte Alo-App-Datei.");
  }
  const value = raw as Record<string, unknown>;
  if (
    Object.keys(value).length !== 3 ||
    value.type !== MIRA_APP_FILE_TYPE ||
    value.version !== MIRA_APP_FILE_VERSION ||
    !Object.hasOwn(value, "manifest")
  ) {
    throw new Error("Keine unterstützte Alo-App-Datei oder zusätzliche unbekannte Daten.");
  }
  return validateMarketplaceAuthoredManifest(value.manifest);
}

export function downloadMiraAppFile(input: unknown): void {
  const text = serializeMiraAppFile(input);
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  try {
    link.href = url;
    link.download = "alo-mira-app.json";
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
