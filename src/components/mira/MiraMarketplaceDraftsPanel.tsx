import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MarketplaceIcon } from "@/components/marketplace/MarketplaceIcon";
import { ALO_EVENT, ALO_REMOTE_EVENT } from "@/lib/alo-store";
import { friendAppSharesClient } from "@/lib/friend-app-shares.supabase";
import {
  getMiraMarketplaceDraftManifest,
  listMiraMarketplaceDrafts,
  removeMiraMarketplaceDraft,
  type MiraMarketplaceDraftSummary,
} from "@/lib/mira-marketplace-drafts";

type Props = Readonly<{
  userId: string;
  onOpenDraft: (draftId: string, sessionId: string) => void;
}>;

export function MiraMarketplaceDraftsPanel({ userId, onOpenDraft }: Props) {
  const [drafts, setDrafts] = useState<MiraMarketplaceDraftSummary[]>([]);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [sharedDraftIds, setSharedDraftIds] = useState<string[]>([]);
  const [pendingShareId, setPendingShareId] = useState<string | null>(null);

  useEffect(() => {
    const refreshDrafts = () => setDrafts(listMiraMarketplaceDrafts(userId));
    refreshDrafts();
    setConfirmingId(null);
    setPendingShareId(null);
    setSharedDraftIds([]);
    let active = true;
    window.addEventListener(ALO_EVENT, refreshDrafts);
    window.addEventListener(ALO_REMOTE_EVENT, refreshDrafts);
    window.addEventListener("storage", refreshDrafts);
    friendAppSharesClient
      .listShares()
      .then((shares) => {
        if (!active) return;
        setSharedDraftIds(
          shares.filter((share) => share.sharerId === userId).map((share) => share.sessionId),
        );
      })
      .catch(() => {
        if (active) setSharedDraftIds([]);
      });
    return () => {
      active = false;
      window.removeEventListener(ALO_EVENT, refreshDrafts);
      window.removeEventListener(ALO_REMOTE_EVENT, refreshDrafts);
      window.removeEventListener("storage", refreshDrafts);
    };
  }, [userId]);

  const remove = (draftId: string) => {
    removeMiraMarketplaceDraft(userId, draftId);
    setDrafts((items) => items.filter((entry) => entry.draftId !== draftId));
    setConfirmingId(null);
  };

  const share = async (draftId: string) => {
    setPendingShareId(draftId);
    try {
      const manifest = getMiraMarketplaceDraftManifest(userId, draftId);
      if (!manifest) {
        toast.error("Entwurf konnte nicht geladen werden.");
        return;
      }
      // The existing share record's session_id is an opaque unique share key; draft IDs
      // let two apps from the same Mira chat be shared independently without a schema change.
      await friendAppSharesClient.shareDraft({
        sessionId: draftId,
        appName: manifest.name,
        manifest,
      });
      setSharedDraftIds((ids) => (ids.includes(draftId) ? ids : [...ids, draftId]));
      toast.success("App mit deinen Freunden geteilt.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Teilen fehlgeschlagen.");
    } finally {
      setPendingShareId(null);
    }
  };

  const unshare = async (draftId: string) => {
    setPendingShareId(draftId);
    try {
      const shares = await friendAppSharesClient.listShares();
      const share = shares.find(
        (entry) => entry.sharerId === userId && entry.sessionId === draftId,
      );
      if (!share) {
        setSharedDraftIds((ids) => ids.filter((id) => id !== draftId));
        return;
      }
      await friendAppSharesClient.unshare(share.id);
      setSharedDraftIds((ids) => ids.filter((id) => id !== draftId));
      toast.success("Freigabe beendet.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Freigabe konnte nicht beendet werden.");
    } finally {
      setPendingShareId(null);
    }
  };

  return (
    <section
      className="mt-3 rounded-2xl border border-border bg-card/80 p-3"
      aria-label="Meine App-Entwürfe"
    >
      <div className="mb-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
        Meine App-Entwürfe
      </div>
      {drafts.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Noch keine App-Entwürfe. Frage Mira nach einer eigenen Alo-App — dein Entwurf bleibt
          dauerhaft gespeichert und nur für dich sichtbar.
        </p>
      ) : (
        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {drafts.map((draft) => (
            <li
              key={draft.draftId}
              className="flex flex-wrap items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-secondary/50"
            >
              <MarketplaceIcon icon={draft.icon} className="h-6 w-6 shrink-0" />
              <span className="min-w-0 flex-1 basis-full sm:basis-0">
                <span className="block truncate text-xs font-semibold">{draft.name}</span>
                <span className="block text-[10px] text-muted-foreground">
                  {new Date(draft.updatedAt).toLocaleString("de-DE", {
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {draft.providerLabel ? ` · ${draft.providerLabel}` : ""}
                </span>
              </span>
              <button
                type="button"
                onClick={() => onOpenDraft(draft.draftId, draft.sessionId)}
                className="min-h-11 min-w-11 shrink-0 rounded-lg border border-border px-2 py-1 text-[10px] font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                Öffnen
              </button>
              {sharedDraftIds.includes(draft.draftId) ? (
                <button
                  type="button"
                  disabled={pendingShareId === draft.draftId}
                  onClick={() => void unshare(draft.draftId)}
                  aria-label={`${draft.name} nicht mehr teilen`}
                  className="min-h-11 min-w-11 shrink-0 rounded-lg border border-border px-2 py-1 text-[10px] font-semibold text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50"
                >
                  Teilen beenden
                </button>
              ) : (
                <button
                  type="button"
                  disabled={pendingShareId === draft.draftId}
                  onClick={() => void share(draft.draftId)}
                  aria-label={`${draft.name} mit Freunden teilen`}
                  className="min-h-11 min-w-11 shrink-0 rounded-lg border border-border px-2 py-1 text-[10px] font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50"
                >
                  Teilen
                </button>
              )}
              {confirmingId === draft.draftId ? (
                <span className="flex shrink-0 flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => remove(draft.draftId)}
                    aria-label={`${draft.name} endgültig löschen`}
                    className="min-h-11 min-w-11 rounded-lg bg-destructive px-2 py-1 text-[10px] font-semibold text-destructive-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    Löschen
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingId(null)}
                    className="min-h-11 min-w-11 rounded-lg border border-border px-2 py-1 text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    Abbrechen
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingId(draft.draftId)}
                  aria-label={`${draft.name} löschen`}
                  className="min-h-11 min-w-11 shrink-0 rounded-lg border border-border px-2 py-1 text-[10px] text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  Löschen
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[10px] text-muted-foreground">
        Entwürfe sind privat, bis du sie mit deinen Freunden teilst. Veröffentlichen im Marketplace
        bleibt admin-geprüft.
      </p>
    </section>
  );
}
