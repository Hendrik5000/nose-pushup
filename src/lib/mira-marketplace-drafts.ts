import { listAlo, removeAlo } from "@/lib/alo-store";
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

export type MiraMarketplaceDraftRecord = Readonly<{
  draftId: string;
  sessionId: string;
  manifest: MarketplaceAuthoredManifest;
  targetApp: unknown;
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
