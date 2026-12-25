import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { MarketplaceIcon } from "@/components/marketplace/MarketplaceIcon";
import { ALO_EVENT, ALO_REMOTE_EVENT } from "@/lib/alo-store";
import {
  downloadMiraAppFile,
  MIRA_APP_FILE_MAX_BYTES,
  parseMiraAppFile,
} from "@/lib/mira-app-file";
import {
  describeMarketplaceAuthoredPermissions,
  type MarketplaceAuthoredManifest,
} from "@/lib/marketplace-authoring";
import { friendAppSharesClient } from "@/lib/friend-app-shares.supabase";
import {
  createImportedMiraMarketplaceDraft,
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
  const [filePreview, setFilePreview] = useState<{
    owner: string;
    manifest: MarketplaceAuthoredManifest;
  } | null>(null);
  const [fileError, setFileError] = useState("");
  const fileEpoch = useRef(0);
  const importing = useRef(false);
  const activeOwner = useRef(userId);
  activeOwner.current = userId;
  const preview = filePreview?.owner === userId ? filePreview.manifest : null;

  useEffect(() => {
    const refreshDrafts = () => setDrafts(listMiraMarketplaceDrafts(userId));
    refreshDrafts();
    setConfirmingId(null);
    setPendingShareId(null);
    setSharedDraftIds([]);
    importing.current = false;
    setFilePreview(null);
    setFileError("");
    fileEpoch.current += 1;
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
      fileEpoch.current += 1;
      window.removeEventListener(ALO_EVENT, refreshDrafts);
      window.removeEventListener(ALO_REMOTE_EVENT, refreshDrafts);
      window.removeEventListener("storage", refreshDrafts);
    };
  }, [userId]);

  const readAppFile = async (file: File | undefined) => {
    const epoch = ++fileEpoch.current;
    importing.current = false;
    setFilePreview(null);
    setFileError("");
    if (!file) return;
    const stillCurrent = () => fileEpoch.current === epoch && activeOwner.current === userId;
    try {
      if (file.size > MIRA_APP_FILE_MAX_BYTES) throw new Error("Die App-Datei ist zu groß.");
      const manifest = parseMiraAppFile(await file.text());
      if (!stillCurrent()) return;
      setFilePreview({ owner: userId, manifest });
    } catch (error) {
      if (stillCurrent()) {
        setFileError(error instanceof Error ? error.message : "Datei konnte nicht gelesen werden.");
      }
    }
  };

  const importDraft = () => {
    if (!preview || activeOwner.current !== userId || importing.current) return;
    importing.current = true;
    try {
      const draft = createImportedMiraMarketplaceDraft(userId, preview);
      setFilePreview(null);
      setFileError("");
      onOpenDraft(draft.draftId, draft.sessionId);
    } catch (error) {
      importing.current = false;
      setFileError(error instanceof Error ? error.message : "Import fehlgeschlagen.");
    }
  };

  const exportDraft = (draftId: string) => {
    if (activeOwner.current !== userId) return;
    try {
      const manifest = getMiraMarketplaceDraftManifest(userId, draftId);
      if (!manifest) throw new Error("Entwurf konnte nicht geladen werden.");
      downloadMiraAppFile(manifest);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Download fehlgeschlagen.");
    }
  };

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
      <details className="mb-3 rounded-xl bg-background/60 p-2 text-xs">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
          App-Datei importieren
        </summary>
        <p className="mb-2 text-muted-foreground">
          Lade einen Alo-App-Bauplan als JSON. Du kannst ihn vor dem Speichern prüfen. Keine
          automatische Installation oder Veröffentlichung.
        </p>
        <label className="block">
          <span className="sr-only">Alo-App-Datei auswählen</span>
          <input
            type="file"
            accept=".json,application/json"
            className="block w-full min-w-0 text-xs file:mr-2 file:min-h-11 file:rounded-lg file:border-0 file:bg-secondary file:px-2 file:text-foreground"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void readAppFile(file);
            }}
          />
        </label>
        {fileError && (
          <p role="alert" className="mt-2 break-words text-destructive">
            {fileError}
          </p>
        )}
        {preview && (
          <div className="mt-3 space-y-2 rounded-xl bg-secondary/60 p-3">
            <div className="flex items-center gap-2">
              <MarketplaceIcon icon={preview.icon} className="size-6 shrink-0" />
              <strong className="min-w-0 break-words [overflow-wrap:anywhere]">
                {preview.name}
              </strong>
            </div>
            <p className="break-words [overflow-wrap:anywhere]">{preview.description}</p>
            <p className="text-muted-foreground">
              {preview.blocks.length} Inhaltsblöcke · Formatversion {preview.schemaVersion}
            </p>
            {describeMarketplaceAuthoredPermissions(preview).map((permission, index) => (
              <p key={index} className="break-words text-muted-foreground">
                {permission}
              </p>
            ))}
            <p className="text-muted-foreground">
              Nur als neuer persönlicher Entwurf speichern. Bei aktivierter Synchronisierung kann er
              auf deine eigenen Geräte übertragen werden. Bestehende Berechtigungen werden nicht
              übernommen.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={importDraft}
                className="min-h-11 rounded-xl bg-foreground px-3 font-semibold text-background"
              >
                Als Entwurf speichern
              </button>
              <button
                type="button"
                onClick={() => {
                  fileEpoch.current += 1;
                  setFilePreview(null);
                  setFileError("");
                }}
                className="min-h-11 rounded-xl border border-border px-3"
              >
                Abbrechen
              </button>
            </div>
          </div>
        )}
      </details>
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
              <button
                type="button"
                onClick={() => exportDraft(draft.draftId)}
                aria-label={`${draft.name} als App-Datei herunterladen`}
                className="min-h-11 min-w-11 shrink-0 rounded-lg border border-border px-2 py-1 text-[10px] font-semibold text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Datei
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
        Entwürfe sind privat, bis du sie mit deinen Freunden teilst. Eine App-Datei enthält nur den
        Bauplan inklusive seiner Texte, keine Kontodaten, Freigaben oder gespeicherten Eingaben.
        Veröffentlichen im Marketplace bleibt admin-geprüft.
      </p>
    </section>
  );
}
