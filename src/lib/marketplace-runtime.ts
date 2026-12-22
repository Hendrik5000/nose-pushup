import {
  MARKETPLACE_MAX_ENTRY_LOG_ENTRIES,
  MARKETPLACE_MAX_ENTRY_LOG_FIELDS,
  MARKETPLACE_MAX_LOCAL_STATE_BYTES,
  validateMarketplaceAuthoredManifest,
  type MarketplaceEntryLogField,
  type MarketplacePublishedInstallState,
  type MarketplacePublishedVersion,
} from "./marketplace-authoring";
import {
  getMarketplaceAuthorAction,
  isMarketplaceAdminAccessGranted,
  type MarketplaceHostAction,
} from "./marketplace";

export type MarketplaceActionRequest = Readonly<{
  appId: string;
  version: number;
  actionId: string;
}>;
export type MarketplaceActionDependencies = {
  isCurrent: () => boolean;
  checkAdmin: () => Promise<unknown>;
  loadInstalls: () => MarketplacePublishedInstallState;
  getVersion: () => Promise<Pick<MarketplacePublishedVersion, "appId" | "version" | "manifest">>;
  execute: (action: MarketplaceHostAction) => void | Promise<void>;
};

/** Every asynchronous boundary is bound to the same account, app, version and open viewer. */
export async function executeMarketplaceAppAction(
  request: MarketplaceActionRequest,
  dependencies: MarketplaceActionDependencies,
): Promise<void> {
  const assertCurrent = () => {
    if (!dependencies.isCurrent())
      throw new Error("Konto oder App geändert. Bitte die App erneut öffnen.");
  };
  assertCurrent();
  const access = await dependencies.checkAdmin();
  assertCurrent();
  if (!isMarketplaceAdminAccessGranted(access)) {
    throw new Error("Admin-Zugriff ist nicht mehr bestätigt. Die Aktion wurde blockiert.");
  }
  const findGrantedInstall = () =>
    dependencies
      .loadInstalls()
      .installs.find(
        (entry) =>
          entry.appId === request.appId &&
          entry.version === request.version &&
          entry.enabled &&
          entry.permissionsReviewVersion === request.version &&
          entry.grantedActionIds?.includes(request.actionId),
      );
  if (!findGrantedInstall())
    throw new Error("Diese Aktion ist lokal nicht freigegeben. Prüfe die App-Berechtigungen.");
  const checked = await dependencies.getVersion();
  assertCurrent();
  // A permission can be revoked or an install disabled while the server check is pending.
  if (!findGrantedInstall())
    throw new Error("Die lokale Freigabe hat sich geändert. Prüfe die App-Berechtigungen.");
  if (checked.appId !== request.appId || checked.version !== request.version) {
    throw new Error("Diese App-Version ist nicht mehr verfügbar.");
  }
  const manifest = validateMarketplaceAuthoredManifest(checked.manifest);
  const declared = manifest.blocks.some(
    (block) => block.type === "action" && block.actionId === request.actionId,
  );
  const registered = getMarketplaceAuthorAction(request.actionId);
  if (!declared || !registered) throw new Error("Die Aktion ist nicht im Alo-Host registriert.");
  assertCurrent();
  await dependencies.execute(registered.action);
}

/** Await route acceptance; an async router failure must not look like a successful launch. */
export async function dispatchMarketplaceHostAction(
  action: MarketplaceHostAction,
  host: {
    navigate: (to: string, gameId?: string) => void | Promise<void>;
    openTool: (toolId: string) => void;
    close: () => void;
  },
): Promise<void> {
  if (action.type === "navigate") {
    await host.navigate(action.to);
    host.close();
  } else if (action.type === "open-game") {
    await host.navigate("/games", action.gameId);
    host.close();
  } else {
    host.close();
    host.openTool(action.toolId);
  }
}

export function describeMarketplaceFunctionality(manifest: {
  game?: unknown;
  blocks: readonly { type: string }[];
}) {
  const actions = manifest.blocks.filter((block) => block.type === "action").length;
  const entryLogs = manifest.blocks.filter((block) => block.type === "entry-log").length;
  const hasLocalInteractiveBlocks = manifest.blocks.some(
    (block) => block.type === "stats" || block.type === "checklist",
  );
  const timers = manifest.blocks.filter((block) => block.type === "timer").length;
  const games = manifest.blocks.filter(
    (block) =>
      block.type === "memory-game" ||
      block.type === "reflex-game" ||
      block.type === "maze-game" ||
      block.type === "connect-game",
  );
  if (games.length > 0)
    return {
      label: "Individuelles Mini-Spiel",
      detail:
        "Spielrunde, Punkte, Fortschritt und Neustart funktionieren lokal. Keine Netzwerk- oder Hintergrundaktionen.",
    };
  if (manifest.blocks.some((block) => block.type === "calculator"))
    return {
      label: "Interaktiver Rechner",
      detail:
        "Eingaben und Ergebnisse werden direkt lokal berechnet. Keine Speicherung, Netzwerk- oder Hintergrundaktionen.",
    };
  if (timers > 0 && entryLogs === 0 && !manifest.game) {
    return {
      label: "Persönlicher Timer",
      detail: `${timers} Countdown-Anzeige(n) mit Start, Pause und Zurücksetzen. Läuft nur in der geöffneten Ansicht, ohne Benachrichtigung oder Hintergrundaktion. ${actions} verknüpfte Alo-Ziele.`,
    };
  }
  if (entryLogs > 0) {
    return {
      label: "Persönliches Eingabeprotokoll",
      detail: `${actions} verknüpfte Alo-Ziele. Bis zu 30 feste Einträge werden nur auf diesem Gerät gespeichert und können einzeln gelöscht werden; keine Konto-Synchronisierung, Live-Daten oder Hintergrundübertragung.${manifest.game ? " Das Quiz läuft ebenfalls lokal." : ""}`,
    };
  }
  if (manifest.game) {
    return {
      label: "Spielbares Quiz",
      detail:
        "Antworten, Auswertung und Ergebnis laufen direkt in dieser App. Zusätzliche Alo-Ziele öffnen sich nur nach deinem Tippen.",
    };
  }
  if (hasLocalInteractiveBlocks) {
    return {
      label: "Deklarative Alo-App",
      detail: `${actions} verknüpfte Alo-Ziele. Statistiken zeigen nur feste Werte und Checklisten bleiben lokal auf diesem Gerät; eigene Formulare, Datenspeicher oder Live-Daten sind nicht enthalten.`,
    };
  }
  return {
    label: "Alo-Schnellzugriff",
    detail: `${actions} verknüpfte Alo-Ziele. Die Aktionen öffnen vorhandene Funktionen; dieser App-Typ enthält keine eigenen Formulare, Datenspeicher oder Live-Daten.`,
  };
}

export type MarketplaceChecklistStorage = Pick<Storage, "getItem" | "setItem">;

/** Stable, non-security fingerprint used only to keep progress with the exact checklist content. */
export function marketplaceChecklistContentSignature(title: string, items: readonly string[]) {
  const serialized = JSON.stringify([title, items]);
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < serialized.length; index += 1) {
    const code = serialized.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second ^ (code + index), 0x85ebca6b);
  }
  return `${(first >>> 0).toString(16).padStart(8, "0")}${(second >>> 0)
    .toString(16)
    .padStart(8, "0")}`;
}

function marketplaceChecklistStorageKey(
  scope: string,
  blockIndex: number,
  contentSignature?: string,
) {
  if (!scope.trim() || scope.length > 512) throw new Error("Ungültiger App-Speicherbereich.");
  if (!Number.isInteger(blockIndex) || blockIndex < 0 || blockIndex >= 12) {
    throw new Error("Ungültiger Checklisten-Block.");
  }
  if (contentSignature !== undefined && !/^[a-f0-9]{16}$/.test(contentSignature)) {
    throw new Error("Ungültige Checklisten-Inhaltskennung.");
  }
  return `alo-marketplace-checklist-v1:${encodeURIComponent(scope)}:${blockIndex}${contentSignature ? `:${contentSignature}` : ""}`;
}

/** Loads a bounded checklist snapshot scoped to one account, app version and block. */
export function loadMarketplaceChecklistProgress(
  storage: Pick<MarketplaceChecklistStorage, "getItem">,
  scope: string,
  blockIndex: number,
  itemCount: number,
  contentSignature?: string,
): readonly boolean[] {
  if (!Number.isInteger(itemCount) || itemCount < 1 || itemCount > 8) {
    throw new Error("Ungültige Checklisten-Größe.");
  }
  const raw = storage.getItem(marketplaceChecklistStorageKey(scope, blockIndex, contentSignature));
  if (!raw || raw.length > 256) {
    return Object.freeze(Array.from({ length: itemCount }, () => false));
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      !Array.isArray(parsed) ||
      parsed.length > 8 ||
      parsed.some((value) => typeof value !== "boolean")
    ) {
      return Object.freeze(Array.from({ length: itemCount }, () => false));
    }
    return Object.freeze(Array.from({ length: itemCount }, (_, index) => parsed[index] === true));
  } catch {
    return Object.freeze(Array.from({ length: itemCount }, () => false));
  }
}

/** Saves only boolean completion flags; checklist text and other app data are never stored. */
export function saveMarketplaceChecklistProgress(
  storage: Pick<MarketplaceChecklistStorage, "setItem">,
  scope: string,
  blockIndex: number,
  progress: readonly boolean[],
  contentSignature?: string,
): void {
  if (
    progress.length < 1 ||
    progress.length > 8 ||
    progress.some((value) => typeof value !== "boolean")
  ) {
    throw new Error("Ungültiger Checklisten-Fortschritt.");
  }
  storage.setItem(
    marketplaceChecklistStorageKey(scope, blockIndex, contentSignature),
    JSON.stringify(progress),
  );
}

export type MarketplaceEntryLogRecord = Readonly<{
  createdAt: string;
  values: readonly string[];
}>;

export type MarketplaceEntryLogStorage = Pick<Storage, "getItem" | "setItem">;

function assertMarketplaceEntryLogFields(fields: readonly MarketplaceEntryLogField[]) {
  if (
    !Array.isArray(fields) ||
    fields.length < 1 ||
    fields.length > MARKETPLACE_MAX_ENTRY_LOG_FIELDS ||
    fields.some(
      (field) =>
        !field ||
        (field.type !== "text" && field.type !== "number" && field.type !== "date") ||
        typeof field.label !== "string",
    )
  ) {
    throw new Error("Ungültige Felder im persönlichen Eingabeprotokoll.");
  }
}

function marketplaceEntryLogStorageKey(
  scope: string,
  blockIndex: number,
  fields: readonly MarketplaceEntryLogField[],
) {
  if (!scope.trim() || scope.length > 512) throw new Error("Ungültiger App-Speicherbereich.");
  if (!Number.isInteger(blockIndex) || blockIndex < 0 || blockIndex >= 12) {
    throw new Error("Ungültiger Eingabeprotokoll-Block.");
  }
  assertMarketplaceEntryLogFields(fields);
  const signature = marketplaceChecklistContentSignature(JSON.stringify(fields), []);
  return `alo-mira-personal-entry-log-v1:${encodeURIComponent(scope)}:${blockIndex}:${signature}`;
}

function normalizeMarketplaceEntryLogValue(
  value: unknown,
  field: MarketplaceEntryLogField,
): string {
  if (typeof value !== "string")
    throw new Error("Ein persönlicher Eintrag enthält ungültige Werte.");
  const normalized = value.normalize("NFC").trim();
  if (!normalized || Array.from(normalized).length > 160) {
    throw new Error("Bitte fülle alle Felder aus; Text darf höchstens 160 Zeichen haben.");
  }
  if (field.type === "number" && !Number.isFinite(Number(normalized))) {
    throw new Error(`„${field.label}“ muss eine gültige Zahl sein.`);
  }
  if (field.type === "date") {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
    if (!match) throw new Error(`„${field.label}“ muss ein gültiges Datum sein.`);
    const [, year, month, day] = match;
    const check = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (
      check.getUTCFullYear() !== Number(year) ||
      check.getUTCMonth() !== Number(month) - 1 ||
      check.getUTCDate() !== Number(day)
    ) {
      throw new Error(`„${field.label}“ muss ein gültiges Datum sein.`);
    }
  }
  return normalized;
}

function normalizeMarketplaceEntryLogRecords(
  input: unknown,
  fields: readonly MarketplaceEntryLogField[],
): readonly MarketplaceEntryLogRecord[] {
  assertMarketplaceEntryLogFields(fields);
  if (!Array.isArray(input) || input.length > MARKETPLACE_MAX_ENTRY_LOG_ENTRIES) {
    throw new Error(
      `Ein Eingabeprotokoll darf höchstens ${MARKETPLACE_MAX_ENTRY_LOG_ENTRIES} Einträge enthalten.`,
    );
  }
  const records = input.map((candidate) => {
    if (
      typeof candidate !== "object" ||
      candidate === null ||
      Array.isArray(candidate) ||
      Object.keys(candidate).length !== 2 ||
      !Object.prototype.hasOwnProperty.call(candidate, "createdAt") ||
      !Object.prototype.hasOwnProperty.call(candidate, "values")
    ) {
      throw new Error("Ungültiger gespeicherter Eintrag.");
    }
    const record = candidate as { createdAt?: unknown; values?: unknown };
    if (
      typeof record.createdAt !== "string" ||
      Number.isNaN(Date.parse(record.createdAt)) ||
      new Date(record.createdAt).toISOString() !== record.createdAt ||
      !Array.isArray(record.values) ||
      record.values.length !== fields.length
    ) {
      throw new Error("Ungültiger gespeicherter Eintrag.");
    }
    const values = record.values.map((value, index) =>
      normalizeMarketplaceEntryLogValue(value, fields[index]),
    );
    return Object.freeze({
      createdAt: record.createdAt,
      values: Object.freeze(values),
    });
  });
  return Object.freeze(records);
}

/** Loads only bounded personal entries for the current user's local app scope. */
export function loadMarketplaceEntryLogRecords(
  storage: Pick<MarketplaceEntryLogStorage, "getItem">,
  scope: string,
  blockIndex: number,
  fields: readonly MarketplaceEntryLogField[],
): readonly MarketplaceEntryLogRecord[] {
  const key = marketplaceEntryLogStorageKey(scope, blockIndex, fields);
  const raw = storage.getItem(key);
  if (raw === null) return Object.freeze([]);
  if (new TextEncoder().encode(raw).byteLength > MARKETPLACE_MAX_LOCAL_STATE_BYTES) {
    throw new Error("Gespeicherte Einträge konnten nicht sicher geladen werden.");
  }
  try {
    return normalizeMarketplaceEntryLogRecords(JSON.parse(raw) as unknown, fields);
  } catch {
    throw new Error("Gespeicherte Einträge konnten nicht sicher geladen werden.");
  }
}

/** Persists entries only in the supplied browser storage; no network or account sync is used. */
export function saveMarketplaceEntryLogRecords(
  storage: Pick<MarketplaceEntryLogStorage, "setItem">,
  scope: string,
  blockIndex: number,
  fields: readonly MarketplaceEntryLogField[],
  input: unknown,
): void {
  const records = normalizeMarketplaceEntryLogRecords(input, fields);
  const serialized = JSON.stringify(records);
  if (new TextEncoder().encode(serialized).byteLength > MARKETPLACE_MAX_LOCAL_STATE_BYTES) {
    throw new Error(
      "Der lokale Speicher dieses Eingabeprotokolls ist voll. Lösche ältere Einträge.",
    );
  }
  storage.setItem(marketplaceEntryLogStorageKey(scope, blockIndex, fields), serialized);
}

/** Removes only local personal-entry keys for one explicitly removed app on this device. */
export function clearMarketplaceEntryLogRecords(
  storage: Pick<Storage, "length" | "key" | "removeItem">,
  scope: string,
): void {
  if (!scope.trim() || scope.length > 512) throw new Error("Ungültiger App-Speicherbereich.");
  const prefix = `alo-mira-personal-entry-log-v1:${encodeURIComponent(scope)}:`;
  for (let index = storage.length - 1; index >= 0; index -= 1) {
    const key = storage.key(index);
    if (key?.startsWith(prefix)) storage.removeItem(key);
  }
}
