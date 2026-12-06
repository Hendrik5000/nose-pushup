import { ALO_EVENT, ALO_REMOTE_EVENT, aloKey, listAlo, putAlo, removeAlo } from "@/lib/alo-store";
import {
  MARKETPLACE_MAX_LOCAL_INSTALLS,
  getMarketplaceAuthoredActions,
  validateMarketplaceAuthoredManifest,
  type MarketplaceAuthoredManifest,
} from "@/lib/marketplace-authoring";
import { getMarketplaceAuthorAction, type MarketplaceAuthorAction } from "@/lib/marketplace";
import { getMiraMarketplaceDraft } from "@/lib/mira-marketplace-drafts";
import type { MarketplaceIconId } from "@/lib/marketplace";

export type MiraPersonalAppSummary = Readonly<{
  appId: string;
  sessionId: string;
  name: string;
  icon: MarketplaceIconId;
  installedAt: string;
  providerLabel: string;
  actionCount: number;
}>;

export type MiraPersonalApp = Readonly<{
  appId: string;
  sessionId: string;
  manifest: MarketplaceAuthoredManifest;
  grantedActionIds: readonly string[];
  installedAt: string;
  providerLabel: string;
}>;

export function miraPersonalAppRecordId(appId: string): string {
  return `mira-personal-app:${appId}`;
}

/** Grants exactly the declared, host-registered actions of this manifest; nothing else. */
export function computePersonalActionGrants(manifestInput: unknown): readonly string[] {
  const manifest = validateMarketplaceAuthoredManifest(manifestInput);
  return Object.freeze(getMarketplaceAuthoredActions(manifest).map((entry) => entry.id));
}

/** Reads only the requested app ID from a URL fragment, which is not sent to the hosting server. */
export function getMiraPersonalAppIdFromHash(hash: string): string | null {
  const fragment = hash.startsWith("#") ? hash.slice(1) : hash;
  const appId = new URLSearchParams(fragment).get("openMiraApp");
  return appId && appId.trim() && appId.length <= 160 ? appId : null;
}

/** @deprecated Use getMiraPersonalAppIdFromHash; kept for existing local integrations. */
export const getMiraPersonalAppSessionIdFromHash = getMiraPersonalAppIdFromHash;

function storedAppId(body: Record<string, unknown>, sessionId: string): string {
  const appId = body.appId ?? body.draftId;
  return typeof appId === "string" && appId.trim() ? appId : sessionId;
}

function readPersonalAppRecord(userId: string, appId: string) {
  if (!userId || !appId.trim()) return null;
  const recordId = miraPersonalAppRecordId(appId);
  const row = listAlo("draft", userId).find((entry) => entry.id === recordId);
  if (!row || row.body.target !== "mira-personal-app" || typeof row.body.sessionId !== "string") {
    return null;
  }
  if (storedAppId(row.body, String(row.body.sessionId)) !== appId) return null;
  return row;
}

function grantedIdsFrom(body: Record<string, unknown>): readonly string[] {
  const granted = Array.isArray(body.grantedActionIds)
    ? body.grantedActionIds.filter((id): id is string => typeof id === "string")
    : [];
  return Object.freeze(granted);
}

export function listMiraPersonalApps(userId: string): MiraPersonalAppSummary[] {
  if (!userId) return [];
  return listAlo("draft", userId)
    .filter(
      (row) =>
        !row.deleted &&
        row.body.target === "mira-personal-app" &&
        typeof row.body.sessionId === "string" &&
        Boolean(row.body.sessionId.trim()),
    )
    .map((row) => {
      try {
        const sessionId = String(row.body.sessionId);
        const appId = storedAppId(row.body, sessionId);
        const manifest = validateMarketplaceAuthoredManifest(row.body.manifest);
        const granted = grantedIdsFrom(row.body);
        return {
          appId,
          sessionId,
          name: manifest.name,
          icon: manifest.icon,
          installedAt:
            typeof row.body.installedAt === "string" ? row.body.installedAt : row.updatedAt,
          providerLabel: typeof row.body.providerLabel === "string" ? row.body.providerLabel : "",
          actionCount: granted.length,
        } satisfies MiraPersonalAppSummary;
      } catch {
        return null;
      }
    })
    .filter((entry): entry is MiraPersonalAppSummary => entry !== null)
    .sort((a, b) => b.installedAt.localeCompare(a.installedAt));
}

/** Subscribe to this account's local, remote-sync and cross-tab personal-app changes. */
export function subscribeToMiraPersonalAppChanges(
  userId: string,
  onChange: () => void,
  target?: EventTarget,
): () => void {
  const eventTarget = target ?? (typeof window !== "undefined" ? window : null);
  if (!userId || !eventTarget) return () => {};

  const storageKey = aloKey(userId);
  const onStorage = (event: Event) => {
    const key = (event as Event & { key?: string | null }).key;
    if (key === null || key === storageKey) onChange();
  };

  eventTarget.addEventListener(ALO_EVENT, onChange);
  eventTarget.addEventListener(ALO_REMOTE_EVENT, onChange);
  eventTarget.addEventListener("storage", onStorage);
  return () => {
    eventTarget.removeEventListener(ALO_EVENT, onChange);
    eventTarget.removeEventListener(ALO_REMOTE_EVENT, onChange);
    eventTarget.removeEventListener("storage", onStorage);
  };
}

export function getMiraPersonalApp(userId: string, appId: string): MiraPersonalApp | null {
  const row = readPersonalAppRecord(userId, appId);
  if (!row) return null;
  try {
    const manifest = validateMarketplaceAuthoredManifest(row.body.manifest);
    return {
      appId,
      sessionId: String(row.body.sessionId),
      manifest,
      grantedActionIds: grantedIdsFrom(row.body),
      installedAt: typeof row.body.installedAt === "string" ? row.body.installedAt : row.updatedAt,
      providerLabel: typeof row.body.providerLabel === "string" ? row.body.providerLabel : "",
    };
  } catch {
    return null;
  }
}

/** Installs the user's own Mira draft for personal use; nothing is published or shared. */
export function installMiraPersonalApp(
  userId: string,
  draftId: string,
  providerLabel = "",
): MiraPersonalAppSummary {
  if (!userId || !draftId.trim()) throw new Error("Bitte zuerst anmelden.");
  const draft = getMiraMarketplaceDraft(userId, draftId);
  if (!draft) {
    throw new Error("Entwurf wurde nicht gefunden oder ist ungültig. Es wurde nichts installiert.");
  }
  const manifest = draft.manifest;
  const appId = draft.draftId;
  const existing = listMiraPersonalApps(userId);
  if (
    !existing.some((entry) => entry.appId === appId) &&
    existing.length >= MARKETPLACE_MAX_LOCAL_INSTALLS
  ) {
    throw new Error("Limit für persönliche App-Installationen erreicht. Entferne zuerst eine App.");
  }
  const grantedActionIds = computePersonalActionGrants(manifest);
  const installedAt = new Date().toISOString();
  putAlo(
    "draft",
    {
      target: "mira-personal-app",
      appId,
      draftId,
      sessionId: draft.sessionId,
      manifest,
      grantedActionIds,
      installedAt,
      providerLabel,
    },
    miraPersonalAppRecordId(appId),
    userId,
  );
  return {
    appId,
    sessionId: draft.sessionId,
    name: manifest.name,
    icon: manifest.icon,
    installedAt,
    providerLabel,
    actionCount: grantedActionIds.length,
  };
}

export function removeMiraPersonalApp(userId: string, appId: string): void {
  if (!userId || !appId.trim()) return;
  removeAlo(miraPersonalAppRecordId(appId), userId);
}

/** Permission check: declared in this manifest, granted locally, registered in the host. */
export function assertPersonalActionAllowed(
  app: Pick<MiraPersonalApp, "manifest" | "grantedActionIds">,
  actionId: unknown,
): MarketplaceAuthorAction {
  if (typeof actionId !== "string" || !actionId.trim()) throw new Error("Ungültige Aktion.");
  const declared = app.manifest.blocks.some(
    (block) => block.type === "action" && block.actionId === actionId,
  );
  if (!declared) throw new Error("Diese Aktion gehört nicht zu dieser App.");
  if (!app.grantedActionIds.includes(actionId)) {
    throw new Error(
      "Diese Aktion ist für diese App nicht freigegeben. Prüfe die App-Berechtigungen.",
    );
  }
  const registered = getMarketplaceAuthorAction(actionId);
  if (!registered) throw new Error("Die Aktion ist nicht im Alo-Host registriert.");
  return registered;
}

/** Resolves a personal app action; the caller executes and dispatches it in the UI. */
export function runMiraPersonalAppAction(
  userId: string,
  appId: string,
  actionId: unknown,
): MarketplaceAuthorAction {
  const app = getMiraPersonalApp(userId, appId);
  if (!app) throw new Error("App wurde nicht gefunden oder wurde entfernt.");
  return assertPersonalActionAllowed(app, actionId);
}
