import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { MarketplaceIcon } from "@/components/marketplace/MarketplaceIcon";
import { MarketplaceManifestView } from "@/components/marketplace/MarketplaceManifestView";
import { describeMarketplaceFunctionality } from "@/lib/marketplace-runtime";
import {
  MARKETPLACE_MANIFEST_SCHEMA_VERSION,
  describeMarketplaceAuthoredPermissions,
  type MarketplaceAuthoredManifest,
} from "@/lib/marketplace-authoring";
import { useEffect, useState } from "react";
import type { MiraDraftVersion } from "@/lib/mira-marketplace-drafts";

export type MarketplaceMiraDraftTarget = Readonly<{
  appId: string;
  expectedVersion: number;
  appName: string;
}>;

export type MarketplaceMiraDraft = Readonly<{
  manifest: MarketplaceAuthoredManifest;
  target: MarketplaceMiraDraftTarget | null;
  providerLabel: string;
  versions?: readonly MiraDraftVersion[];
}>;

type MiraMarketplaceDraftPreviewProps = {
  draft: MarketplaceMiraDraft;
  confirming: boolean;
  publishing: boolean;
  onAskPublish: () => void;
  onConfirmPublish: () => void;
  onCancelPublish: () => void;
  onDiscard: () => void;
  onRename: (name: string) => void;
  onRestoreVersion?: (versionId: string) => void;
  editing?: boolean;
  installConfirming?: boolean;
  installing?: boolean;
  onAskInstall?: () => void;
  onConfirmInstall?: () => void;
  onCancelInstall?: () => void;
};

export function MiraMarketplaceDraftPreview({
  draft,
  confirming,
  publishing,
  onAskPublish,
  onConfirmPublish,
  onCancelPublish,
  onDiscard,
  onRename,
  onRestoreVersion,
  editing = false,
  installConfirming = false,
  installing = false,
  onAskInstall,
  onConfirmInstall,
  onCancelInstall,
}: MiraMarketplaceDraftPreviewProps) {
  const { manifest, target } = draft;
  const [name, setName] = useState(manifest.name);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [restoreId, setRestoreId] = useState<string | null>(null);
  const restoreBusy = editing || publishing || installing || confirming || installConfirming;
  const versions = draft.versions ?? [];
  const nextVersion = target ? target.expectedVersion + 1 : 1;
  const permissions = describeMarketplaceAuthoredPermissions(manifest);

  useEffect(() => setName(manifest.name), [manifest.name]);
  useEffect(() => setRestoreId(null), [manifest]);

  return (
    <section
      aria-label={`Persönlicher App-Entwurf: ${manifest.name}`}
      className="w-full min-w-0 max-w-xl rounded-3xl bg-card p-4 sm:p-6"
    >
      <header className="flex items-start gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-secondary text-foreground">
          <MarketplaceIcon icon={manifest.icon} className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
            Persönliche Vorschau · nicht im Marketplace veröffentlicht
          </p>
          <label className="mt-2 block text-xs font-semibold" htmlFor="mira-draft-name">
            App-Name
          </label>
          <div className="mt-1 flex flex-wrap gap-2">
            <input
              id="mira-draft-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={publishing || editing}
              maxLength={48}
              className="min-h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm"
            />
            <button
              type="button"
              onClick={() => onRename(name)}
              disabled={publishing || editing || name.trim() === manifest.name}
              className="min-h-10 rounded-lg border border-border px-3 text-xs font-semibold disabled:opacity-50"
            >
              Umbenennen
            </button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Entwurf mit {draft.providerLabel}</p>
        </div>
        <button
          type="button"
          onClick={onDiscard}
          disabled={publishing || editing}
          className="min-h-10 rounded-lg px-2 text-xs font-semibold underline underline-offset-4 disabled:opacity-50"
        >
          Verwerfen
        </button>
      </header>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{manifest.description}</p>
      {onRestoreVersion && (
        <details className="mt-4 rounded-2xl bg-background/70 px-3 py-2">
          <summary className="cursor-pointer py-2 text-sm font-medium">
            Frühere Entwürfe · {versions.length}
          </summary>
          <p className="pb-2 text-xs text-muted-foreground">
            Bis zu drei frühere Versionen, abhängig von der Größe. Wiederherstellen ändert nur
            diesen Entwurf, nicht die installierte oder veröffentlichte App.
          </p>
          {!versions.length && (
            <p className="py-2 text-sm text-muted-foreground">
              Noch keine frühere Version gespeichert.
            </p>
          )}
          {versions.map((version) => (
            <div
              key={version.id}
              className="flex flex-col gap-2 rounded-xl py-2 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-medium">{version.manifest.name}</p>
                <time dateTime={version.savedAt} className="text-xs text-muted-foreground">
                  {new Date(version.savedAt).toLocaleString("de-DE")}
                </time>
              </div>
              {restoreId === version.id ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="min-h-11 rounded-xl bg-foreground px-3 text-xs font-medium text-background"
                    disabled={restoreBusy}
                    onClick={() => {
                      onRestoreVersion(version.id);
                      setRestoreId(null);
                    }}
                  >
                    Ja, wiederherstellen
                  </button>
                  <button
                    type="button"
                    className="min-h-11 px-2 text-xs"
                    onClick={() => setRestoreId(null)}
                  >
                    Abbrechen
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={restoreBusy}
                  className="min-h-11 rounded-xl bg-secondary px-3 text-xs font-medium disabled:opacity-50"
                  onClick={() => setRestoreId(version.id)}
                >
                  Wiederherstellen
                </button>
              )}
            </div>
          ))}
        </details>
      )}

      <section className="mt-4 min-w-0" aria-label="Interaktive Vorschau im Chat">
        <h4 className="text-sm font-semibold">Interaktive Vorschau</h4>
        <p className="mt-1 text-xs text-muted-foreground">
          Direkt hier ausprobieren. Eingaben aus der Vorschau werden nicht in die installierte App
          übernommen.
        </p>
        <MarketplaceManifestView key={JSON.stringify(manifest)} manifest={manifest} preview />
      </section>
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogTrigger asChild>
          <button
            type="button"
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl border border-primary/20 bg-primary/5 px-4 text-sm font-semibold text-primary transition hover:border-primary/40 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Vollbild-Vorschau öffnen
          </button>
        </DialogTrigger>
        <DialogContent className="!fixed !inset-0 !z-[70] !m-0 !flex !h-[100dvh] !w-screen !max-w-none !translate-x-0 !translate-y-0 !flex-col !gap-0 !overflow-y-auto !rounded-none !border-0 !p-0 !shadow-none [&>button]:!right-[calc(env(safe-area-inset-right)+1rem)] [&>button]:!top-[calc(env(safe-area-inset-top)+1rem)] [&>button]:!flex [&>button]:!min-h-11 [&>button]:!min-w-11 [&>button]:!items-center [&>button]:!justify-center">
          <div className="min-h-[100dvh] bg-background">
            <main className="mx-auto min-h-[100dvh] w-full max-w-3xl px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-[max(4.5rem,env(safe-area-inset-top))] sm:px-8 sm:pt-8">
              <DialogHeader className="pr-14 text-left">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-secondary text-foreground">
                    <MarketplaceIcon icon={manifest.icon} className="h-6 w-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                      Persönliche App-Vorschau
                    </p>
                    <DialogTitle className="mt-1 break-words text-xl font-bold">
                      {manifest.name}
                    </DialogTitle>
                  </div>
                </div>
                <DialogDescription className="mt-3 leading-relaxed">
                  Noch nicht installiert oder veröffentlicht. Alo-Aktionen sind deaktiviert;
                  Eingaben in der Vorschau werden nicht dauerhaft gespeichert.
                </DialogDescription>
              </DialogHeader>
              <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
                {manifest.description}
              </p>
              <aside className="mt-4 rounded-2xl border border-border/60 bg-card/55 p-4 shadow-sm backdrop-blur-xl">
                <h2 className="text-sm font-semibold">
                  {describeMarketplaceFunctionality(manifest).label}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {describeMarketplaceFunctionality(manifest).detail}
                </p>
              </aside>
              <MarketplaceManifestView manifest={manifest} preview />
              <section
                className="mt-4 rounded-2xl border border-border/60 bg-card/55 p-4 shadow-sm backdrop-blur-xl"
                aria-label={`Berechtigungen für ${manifest.name}`}
              >
                <h2 className="text-xs font-bold uppercase tracking-wide">Feste Aktionen</h2>
                {permissions.length > 0 ? (
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-relaxed text-muted-foreground">
                    {permissions.map((permission, index) => (
                      <li key={`${index}-${permission}`}>{permission}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Diese persönliche App benötigt keine zusätzlichen Alo-Berechtigungen.
                  </p>
                )}
              </section>
            </main>
          </div>
        </DialogContent>
      </Dialog>
      <details className="mt-3 rounded-2xl bg-background px-3 py-2">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">
          Funktionsumfang und Berechtigungen
        </summary>
        <div className="space-y-3 pb-2 text-sm">
          <div>
            <h4 className="font-semibold">{describeMarketplaceFunctionality(manifest).label}</h4>
            <p className="mt-1 text-xs text-muted-foreground">
              {describeMarketplaceFunctionality(manifest).detail}
            </p>
          </div>
          <div aria-label={`Berechtigungen für ${manifest.name}`}>
            <h4 className="text-xs font-semibold">Feste Aktionen</h4>
            {permissions.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
                {permissions.map((permission, index) => (
                  <li key={`${index}-${permission}`}>{permission}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">
                Diese persönliche App benötigt keine zusätzlichen Alo-Berechtigungen.
              </p>
            )}
          </div>
        </div>
      </details>
      {!installConfirming ? (
        <button
          type="button"
          onClick={onAskInstall}
          disabled={publishing || installing}
          className="mt-3 min-h-11 rounded-xl border border-border px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
        >
          Persönlich installieren …
        </button>
      ) : (
        <section
          role="group"
          aria-label="Persönliche Installation ausdrücklich bestätigen"
          className="mt-3 rounded-xl border border-border bg-muted/20 p-3"
        >
          <p className="text-sm leading-relaxed">
            „{manifest.name}“ wird unter deinem Alo-Konto gespeichert, aber nicht im Marketplace
            veröffentlicht. Wenn Workspace-Sync aktiv ist, kann der Entwurf samt Installation auf
            deine anderen eigenen Geräte übertragen werden. Die oben aufgeführten, fest
            registrierten Alo-Aktionen sind nach der Installation in dieser App freigegeben.
          </p>
          {permissions.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
              {permissions.map((permission, index) => (
                <li key={`install-${index}-${permission}`}>{permission}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              Keine zusätzlichen Alo-Berechtigungen.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onConfirmInstall}
              disabled={installing}
              className="min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {installing ? "Installiere …" : "Ja, persönlich installieren"}
            </button>
            <button
              type="button"
              onClick={onCancelInstall}
              disabled={installing}
              className="min-h-11 rounded-xl border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              Abbrechen
            </button>
          </div>
        </section>
      )}
      {manifest.schemaVersion <= MARKETPLACE_MANIFEST_SCHEMA_VERSION ? (
        <>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Du kannst Mira im Chat einfach sagen, was sie an diesem Entwurf ändern soll. Eine
            gemeinsame Veröffentlichung ist nur mit bestätigtem Admin-Zugriff möglich.
          </p>
          {!confirming ? (
            <button
              type="button"
              onClick={onAskPublish}
              disabled={publishing || editing}
              className="mt-4 min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              {target
                ? `Version ${nextVersion} veröffentlichen …`
                : "Für Alo-Admins veröffentlichen …"}
            </button>
          ) : (
            <section
              role="group"
              aria-label="Veröffentlichung ausdrücklich bestätigen"
              className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-3"
            >
              <p className="text-sm leading-relaxed">
                {target
                  ? `„${manifest.name}“ wird als neue Version ${nextVersion} im gemeinsamen Admin-Marketplace gespeichert.`
                  : `„${manifest.name}“ wird als Version 1 im gemeinsamen Admin-Marketplace gespeichert.`}{" "}
                Alle Alo-Admins können die deklarative App sehen. Veröffentlicht wird nur dieses
                geprüfte Manifest – keine Chatverläufe, Anhänge oder Gesundheits-/Trainingsdaten.
                Veröffentlichte Versionen sind unveränderlich.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onConfirmPublish}
                  disabled={publishing || editing}
                  className="min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  {publishing ? "Veröffentliche …" : "Ja, veröffentlichen"}
                </button>
                <button
                  type="button"
                  onClick={onCancelPublish}
                  disabled={publishing || editing}
                  className="min-h-11 rounded-xl border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50"
                >
                  Abbrechen
                </button>
              </div>
            </section>
          )}
        </>
      ) : (
        <aside className="mt-4 rounded-xl border border-border/60 bg-muted/20 p-3">
          <p className="text-sm font-semibold">Nur persönliche Installation</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Diese Manifestversion wird derzeit nur von deinen persönlichen Apps unterstützt. Die
            gemeinsame Veröffentlichung bleibt ausgeblendet, damit keine nicht unterstützte
            Marketplace-Veröffentlichung versucht wird.
          </p>
        </aside>
      )}
    </section>
  );
}
