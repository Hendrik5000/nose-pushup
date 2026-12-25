import { listAlo, putAlo, removeAlo } from "@/lib/alo-store";
import {
  validateMarketplaceAuthoredManifest,
  type MarketplaceAuthoredManifest,
} from "@/lib/marketplace-authoring";
import type { MarketplaceIconId } from "@/lib/marketplace";

export type MiraMarketplaceDraftSummary = Readonly<{
  draftId: string;
  sessionId: string;
  name: string;
  icon: MarketplaceIconId;
  updatedAt: string;
  providerLabel: string;
}>;

export const MIRA_DRAFT_VERSION_LIMIT = 3;
const MIRA_DRAFT_HISTORY_BYTES = 24_000;

export type MiraDraftVersion = Readonly<{
  id: string;
  savedAt: string;
  manifest: MarketplaceAuthoredManifest;
}>;

export type MiraMarketplaceDraftRecord = Readonly<{
  draftId: string;
  sessionId: string;
  manifest: MarketplaceAuthoredManifest;
  targetApp: unknown;
  versions: readonly MiraDraftVersion[];
  providerLabel: string;
  updatedAt: string;
}>;

export function miraMarketplaceDraftRecordId(draftId: string): string {
  return `mira-marketplace-draft:${draftId}`;
}

function getDraftId(body: Record<string, unknown>, sessionId: string): string {
  const draftId = body.draftId;
  return typeof draftId === "string" && draftId.trim() ? draftId : sessionId;
}

export function listMiraMarketplaceDrafts(userId: string): MiraMarketplaceDraftSummary[] {
  if (!userId) return [];
  return listAlo("draft", userId)
    .filter(
      (row) =>
        !row.deleted &&
        row.body.target === "mira-marketplace" &&
        typeof row.body.sessionId === "string" &&
        Boolean(row.body.sessionId.trim()),
    )
    .map((row) => {
      try {
        const sessionId = String(row.body.sessionId);
        const manifest = validateMarketplaceAuthoredManifest(row.body.manifest);
        return {
          draftId: getDraftId(row.body, sessionId),
          sessionId,
          name: manifest.name,
          icon: manifest.icon,
          updatedAt: row.updatedAt,
          providerLabel: typeof row.body.providerLabel === "string" ? row.body.providerLabel : "",
        } satisfies MiraMarketplaceDraftSummary;
      } catch {
        return null;
      }
    })
    .filter((entry): entry is MiraMarketplaceDraftSummary => entry !== null)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function resolveMiraMarketplaceDraftSelection(
  drafts: readonly MiraMarketplaceDraftSummary[],
  selectedDraftId: string | null,
): MiraMarketplaceDraftSummary | null {
  if (selectedDraftId !== null) {
    return drafts.find((draft) => draft.draftId === selectedDraftId) ?? null;
  }
  return drafts[0] ?? null;
}

export function getMiraMarketplaceDraft(
  userId: string,
  draftId: string,
): MiraMarketplaceDraftRecord | null {
  if (!userId || !draftId.trim()) return null;
  const row = listAlo("draft", userId).find(
    (entry) => entry.id === miraMarketplaceDraftRecordId(draftId) && !entry.deleted,
  );
  if (!row || row.body.target !== "mira-marketplace" || typeof row.body.sessionId !== "string") {
    return null;
  }
  try {
    const sessionId = String(row.body.sessionId);
    const resolvedDraftId = getDraftId(row.body, sessionId);
    if (resolvedDraftId !== draftId) return null;
    return {
      draftId: resolvedDraftId,
      sessionId,
      manifest: validateMarketplaceAuthoredManifest(row.body.manifest),
      targetApp: row.body.targetApp ?? null,
      versions: validateMiraDraftHistory(row.body.versions),
      providerLabel: typeof row.body.providerLabel === "string" ? row.body.providerLabel : "",
      updatedAt: row.updatedAt,
    };
  } catch {
    return null;
  }
}

export function getMiraMarketplaceDraftManifest(
  userId: string,
  draftId: string,
): MarketplaceAuthoredManifest | null {
  return getMiraMarketplaceDraft(userId, draftId)?.manifest ?? null;
}

export function removeMiraMarketplaceDraft(userId: string, draftId: string): void {
  if (!userId || !draftId.trim()) return;
  removeAlo(miraMarketplaceDraftRecordId(draftId), userId);
}

/** Import a validated blueprint as a new private draft, never as an installation. */
export function createImportedMiraMarketplaceDraft(
  userId: string,
  input: unknown,
): MiraMarketplaceDraftRecord {
  if (!userId) throw new Error("Bitte zuerst anmelden.");
  const manifest = validateMarketplaceAuthoredManifest(input);
  const existing = listAlo("draft", userId);
  if (existing.filter((row) => row.body.target === "mira-marketplace").length >= 100) {
    throw new Error("Zu viele App-Entwürfe. Entferne zuerst einen eigenen Entwurf.");
  }
  const draftId = crypto.randomUUID();
  const sessionId = crypto.randomUUID();
  const recordId = miraMarketplaceDraftRecordId(draftId);
  if (existing.some((row) => row.id === recordId)) {
    throw new Error(
      "Dieser Entwurf konnte nicht eindeutig gespeichert werden. Versuche es erneut.",
    );
  }
  const row = putAlo(
    "draft",
    {
      target: "mira-marketplace",
      draftId,
      sessionId,
      targetApp: null,
      manifest,
      providerLabel: "App-Datei",
      versions: [],
    },
    recordId,
    userId,
  );
  return {
    draftId,
    sessionId,
    manifest,
    targetApp: null,
    versions: [],
    providerLabel: "App-Datei",
    updatedAt: row.updatedAt,
  };
}

/** Validate restored data just like new app manifests, and bound total account-storage usage. */
export function validateMiraDraftHistory(raw: unknown): readonly MiraDraftVersion[] {
  if (!Array.isArray(raw)) return [];
  const result: MiraDraftVersion[] = [];
  let bytes = 0;
  for (const candidate of raw.slice(0, MIRA_DRAFT_VERSION_LIMIT)) {
    if (
      !candidate ||
      typeof candidate !== "object" ||
      typeof candidate.id !== "string" ||
      candidate.id.length > 80 ||
      !candidate.id ||
      typeof candidate.savedAt !== "string" ||
      !Number.isFinite(Date.parse(candidate.savedAt)) ||
      result.some((version) => version.id === candidate.id)
    )
      continue;
    try {
      const version = {
        id: candidate.id,
        savedAt: candidate.savedAt,
        manifest: validateMarketplaceAuthoredManifest(candidate.manifest),
      };
      const size = new TextEncoder().encode(JSON.stringify(version)).byteLength;
      if (bytes + size <= MIRA_DRAFT_HISTORY_BYTES) {
        result.push(Object.freeze(version));
        bytes += size;
      }
    } catch {
      // Invalid historical data must never be executable or restored.
    }
  }
  return Object.freeze(result);
}

export function buildMiraDraftRevisionHistory(
  userId: string,
  draftId: string,
  nextManifest: MarketplaceAuthoredManifest,
  expectedPrevious?: MarketplaceAuthoredManifest,
): readonly MiraDraftVersion[] {
  if (!userId) throw new Error("Bitte zuerst anmelden.");
  const current = getMiraMarketplaceDraft(userId, draftId);
  if (
    expectedPrevious &&
    (!current || JSON.stringify(current.manifest) !== JSON.stringify(expectedPrevious))
  ) {
    throw new Error("Der App-Entwurf wurde geändert. Bitte öffne ihn erneut.");
  }
  if (!current) return [];
  if (JSON.stringify(current.manifest) === JSON.stringify(nextManifest)) return current.versions;
  return validateMiraDraftHistory([
    { id: crypto.randomUUID(), savedAt: current.updatedAt, manifest: current.manifest },
    ...current.versions,
  ]);
}

/** Only restore the selected private draft, never install or publish it. */
export function restoreMiraMarketplaceDraftVersion(
  userId: string,
  draftId: string,
  versionId: string,
  expectedPrevious: MarketplaceAuthoredManifest,
): MiraMarketplaceDraftRecord {
  const draft = getMiraMarketplaceDraft(userId, draftId);
  const version = draft?.versions.find((entry) => entry.id === versionId);
  if (!draft || !version) throw new Error("Die Version ist nicht mehr verfügbar.");
  const manifest = validateMarketplaceAuthoredManifest(version.manifest);
  const versions = buildMiraDraftRevisionHistory(userId, draftId, manifest, expectedPrevious);
  const row = putAlo(
    "draft",
    {
      target: "mira-marketplace",
      draftId: draft.draftId,
      sessionId: draft.sessionId,
      targetApp: draft.targetApp,
      manifest,
      providerLabel: draft.providerLabel,
      versions: versions.filter((entry) => entry.id !== versionId),
    },
    miraMarketplaceDraftRecordId(draftId),
    userId,
  );
  return {
    ...draft,
    manifest,
    versions: validateMiraDraftHistory(row.body.versions),
    updatedAt: row.updatedAt,
  };
}
