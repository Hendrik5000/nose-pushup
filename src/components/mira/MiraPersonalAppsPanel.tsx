import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronDown, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { downloadMiraAppFile } from "@/lib/mira-app-file";
import { saveJsonFile } from "@/lib/save-json-file";
import {
  personalAppInstalledDate,
  personalAppView,
  type PersonalAppSort,
} from "@/lib/mira-personal-app-view";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { MarketplaceIcon } from "@/components/marketplace/MarketplaceIcon";
import { MarketplaceAppSurface } from "@/components/marketplace/MarketplaceAppSurface";
import { MarketplaceManifestView } from "@/components/marketplace/MarketplaceManifestView";
import {
  clearMarketplaceEntryLogRecords,
  exportMarketplaceEntryLogs,
  dispatchMarketplaceHostAction,
} from "@/lib/marketplace-runtime";
import { type MarketplaceGameTarget, type MarketplaceRouteTarget } from "@/lib/marketplace";
import {
  getMiraPersonalApp,
  listMiraPersonalApps,
  removeMiraPersonalApp,
  runMiraPersonalAppAction,
  subscribeToMiraPersonalAppChanges,
  type MiraPersonalAppSummary,
} from "@/lib/mira-personal-apps";
import { scrollMotion } from "@/lib/alo-motion";

/** Personal installs of the user's own Mira drafts; publication and workspace sync are separate. */
export function MiraPersonalAppsPanel({
  userId,
  initialOpenAppId = null,
}: {
  userId: string;
  initialOpenAppId?: string | null;
}) {
  const navigate = useNavigate();
  const [appsState, setAppsState] = useState<{ userId: string; items: MiraPersonalAppSummary[] }>({
    userId,
    items: [],
  });
  const apps = appsState.userId === userId ? appsState.items : [];
  const [view, setView] = useState<{ userId: string; query: string; sort: PersonalAppSort }>({
    userId,
    query: "",
    sort: "recent",
  });
  const query = view.userId === userId ? view.query : "";
  const sort = view.userId === userId ? view.sort : "recent";
  const displayedApps = personalAppView(apps, query, sort);
  const [openAppId, setOpenAppId] = useState<string | null>(null);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [removalError, setRemovalError] = useState("");

  const requestedAppRef = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    const nextApps = listMiraPersonalApps(userId);
    setAppsState({ userId, items: nextApps });
    setView({ userId, query: "", sort: "recent" });
    setOpenAppId(
      initialOpenAppId && nextApps.some((app) => app.appId === initialOpenAppId)
        ? initialOpenAppId
        : null,
    );
    setPendingActionId(null);
    setActionError("");
    setConfirmingId(null);
    setRemovalError("");
  }, [userId, initialOpenAppId]);

  useEffect(
    () =>
      subscribeToMiraPersonalAppChanges(userId, () => {
        const nextApps = listMiraPersonalApps(userId);
        setAppsState({ userId, items: nextApps });
        setOpenAppId((current) =>
          current && nextApps.some((app) => app.appId === current) ? current : null,
        );
      }),
    [userId],
  );

  useEffect(() => {
    if (!initialOpenAppId || openAppId !== initialOpenAppId) return;
    requestedAppRef.current?.scrollIntoView({ behavior: scrollMotion(), block: "center" });
  }, [initialOpenAppId, openAppId]);

  const openApp = openAppId === null ? null : getMiraPersonalApp(userId, openAppId);

  const closeApp = () => {
    setOpenAppId(null);
    setActionError("");
  };

  const runAction = async (appId: string, actionId: string) => {
    if (pendingActionId) return;
    setPendingActionId(actionId);
    setActionError("");
    try {
      const registered = runMiraPersonalAppAction(userId, appId, actionId);
      await dispatchMarketplaceHostAction(registered.action, {
        navigate: (to, gameId) =>
          gameId
            ? navigate({ to: "/games", search: { game: gameId as MarketplaceGameTarget } })
            : navigate({ to: to as MarketplaceRouteTarget as never }),
        openTool: (toolId) => window.dispatchEvent(new CustomEvent("alo-open", { detail: toolId })),
        close: closeApp,
      });
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Die Aktion wurde aus Sicherheitsgründen blockiert.",
      );
    } finally {
      setPendingActionId(null);
    }
  };

  const exportApp = (appId: string) => {
    try {
      const app = getMiraPersonalApp(userId, appId);
      if (!app) throw new Error("App wurde nicht gefunden oder entfernt.");
      downloadMiraAppFile(app.manifest);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Download fehlgeschlagen.");
    }
  };

  const exportEntries = (appId: string) => {
    try {
      const app = getMiraPersonalApp(userId, appId);
      if (!app) throw new Error("App wurde nicht gefunden oder entfernt.");
      const logs = exportMarketplaceEntryLogs(
        window.localStorage,
        `mira-personal:${userId}:${appId}`,
        app.manifest,
      );
      if (!logs.length) {
        toast.message("Diese App hat auf diesem Gerät keine Eingaben gespeichert.");
        return;
      }
      saveJsonFile("alo-app-eingaben.json", {
        app: app.manifest.name,
        exportedAt: new Date().toISOString(),
        logs,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Download fehlgeschlagen.");
    }
  };

  const remove = (appId: string) => {
    try {
      clearMarketplaceEntryLogRecords(window.localStorage, `mira-personal:${userId}:${appId}`);
    } catch {
      setRemovalError(
        "Die App bleibt installiert, weil Alo die lokalen Eingabeprotokolle auf diesem Gerät nicht sicher löschen konnte.",
      );
      return;
    }
    removeMiraPersonalApp(userId, appId);
    setAppsState((current) =>
      current.userId === userId
        ? { ...current, items: current.items.filter((entry) => entry.appId !== appId) }
        : current,
    );
    if (openAppId === appId) setOpenAppId(null);
    setConfirmingId(null);
    setRemovalError("");
  };

  return (
    <>
      <section
        className="mt-6 rounded-3xl border border-border bg-background p-4 sm:p-6"
        aria-label="Meine Mira-Apps"
      >
        <header className="flex flex-wrap items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground">
            <Sparkles aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="min-w-36 flex-1">
            <h2 className="text-base font-semibold">Meine Mira-Apps</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {apps.length === 1 ? "1 persönliche App" : `${apps.length} persönliche Apps`}
            </p>
          </div>
          <Link
            to="/ai"
            hash="playground"
            className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            App bauen
          </Link>
        </header>
        {(apps.length > 3 || query || sort !== "recent") && (
          <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <label>
              <span className="sr-only">Meine Apps durchsuchen</span>
              <input
                type="search"
                value={query}
                maxLength={120}
                onChange={(event) => {
                  setConfirmingId(null);
                  setRemovalError("");
                  setView({ userId, query: event.target.value, sort });
                }}
                placeholder="App-Namen suchen"
                className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
              />
            </label>
            <label>
              <span className="sr-only">Apps sortieren</span>
              <select
                value={sort}
                onChange={(event) =>
                  setView({
                    userId,
                    query,
                    sort: event.target.value === "name" ? "name" : "recent",
                  })
                }
                className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm sm:w-auto"
              >
                <option value="recent">Neueste zuerst</option>
                <option value="name">Name A–Z</option>
              </select>
            </label>
            <p role="status" className="text-xs text-muted-foreground">
              {displayedApps.length} von {apps.length} Apps
            </p>
            {(query || sort !== "recent") && (
              <button
                type="button"
                onClick={() => setView({ userId, query: "", sort: "recent" })}
                className="min-h-11 justify-self-start rounded-full border border-border px-3 text-xs"
              >
                Zurücksetzen
              </button>
            )}
          </div>
        )}
        {apps.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-border/70 bg-background/40 px-4 py-5 text-sm leading-relaxed text-muted-foreground">
            Noch keine installierten Apps. Sag Mira im Playground, was sie bauen soll, prüfe die
            Vorschau und wähle „Persönlich installieren“.
          </p>
        ) : displayedApps.length === 0 ? (
          <p role="status" className="mt-4 text-sm text-muted-foreground">
            Keine persönlichen Apps passen zur Suche.
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {displayedApps.map((app) => (
              <li
                key={app.appId}
                ref={app.appId === initialOpenAppId ? requestedAppRef : undefined}
                className="group min-w-0 rounded-2xl border border-border bg-card p-3 sm:p-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground">
                    <MarketplaceIcon icon={app.icon} className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{app.name}</span>
                    <span className="mt-1 block text-[11px] text-muted-foreground">
                      Installiert · {personalAppInstalledDate(app.installedAt)}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">
                      {app.actionCount > 0 ? `${app.actionCount} Alo-Ziele` : "Ohne Alo-Ziele"}
                    </span>
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActionError("");
                      setOpenAppId(app.appId);
                    }}
                    aria-label={`${app.name} öffnen`}
                    className="min-h-11 flex-1 rounded-xl bg-foreground px-4 text-sm font-semibold text-background transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    Öffnen
                  </button>
                  <button
                    type="button"
                    onClick={() => exportApp(app.appId)}
                    aria-label={`${app.name} als App-Datei herunterladen`}
                    className="min-h-11 rounded-xl border border-border px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Datei
                  </button>
                  {confirmingId === app.appId ? (
                    <span className="flex w-full flex-wrap gap-2 rounded-xl border border-destructive/20 bg-destructive/5 p-3">
                      <span className="basis-full text-xs leading-relaxed text-muted-foreground">
                        Die App und ihre lokalen Eingabeprotokolle werden auf diesem Gerät gelöscht.
                        Bei aktiviertem Workspace-Sync kann die App-Entfernung auch auf deine
                        anderen eigenen Geräte übertragen werden. Deren lokal gespeicherte
                        Eingabeprotokolle werden dadurch nicht gelöscht.
                      </span>
                      {removalError && confirmingId === app.appId && (
                        <span role="alert" className="basis-full text-xs text-destructive">
                          {removalError}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => exportEntries(app.appId)}
                        className="min-h-11 rounded-lg border border-border px-3 text-xs font-semibold transition-colors hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        Eingaben herunterladen
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(app.appId)}
                        className="min-h-10 rounded-lg border border-destructive/40 px-3 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destructive"
                      >
                        Endgültig löschen
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmingId(null);
                          setRemovalError("");
                        }}
                        className="min-h-10 rounded-lg border border-border px-3 text-xs font-semibold transition-colors hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        Behalten
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingId(app.appId)}
                      aria-label={`${app.name} von deinem Alo-Konto entfernen`}
                      className="min-h-11 rounded-xl px-3 text-xs font-semibold text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      Entfernen
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <details className="group/storage mt-3 text-xs text-muted-foreground">
          <summary className="flex min-h-11 cursor-pointer items-center gap-1">
            Speicherung & App-Dateien
            <ChevronDown aria-hidden="true" size={14} className="group-open/storage:rotate-180" />
          </summary>
          <p className="max-w-2xl leading-relaxed">
            Deine persönlichen Apps werden unter deinem Alo-Konto gespeichert. Ist Workspace-Sync
            aktiviert, können sie auf deine anderen eigenen Geräte übertragen werden. Hier wird
            nichts im öffentlichen Marketplace veröffentlicht. Eine App-Datei enthält nur den
            Bauplan mit seinen Texten, keine Kontodaten, Freigaben oder gespeicherten Eingaben.
          </p>
        </details>
      </section>

      <Dialog
        open={openAppId !== null}
        onOpenChange={(open) => {
          if (!open) closeApp();
        }}
      >
        <DialogContent className="!fixed !inset-0 !z-[95] !m-0 !flex !h-[100dvh] !w-screen !max-w-none !translate-x-0 !translate-y-0 !flex-col !gap-0 !overflow-y-auto !rounded-none !border-0 !p-0 !shadow-none !bg-background [&>button]:!right-[calc(env(safe-area-inset-right)+1rem)] [&>button]:!top-[calc(env(safe-area-inset-top)+1rem)] [&>button]:!flex [&>button]:!min-h-11 [&>button]:!min-w-11 [&>button]:!items-center [&>button]:!justify-center">
          {openApp ? (
            <>
              <DialogDescription className="sr-only">
                {openApp.manifest.description}
              </DialogDescription>
              <MarketplaceAppSurface
                manifest={openApp.manifest}
                title={
                  <DialogTitle className="break-words text-xl font-bold">
                    {openApp.manifest.name}
                  </DialogTitle>
                }
              >
                <MarketplaceManifestView
                  manifest={openApp.manifest}
                  immersive
                  canRunActions
                  allowedActionIds={openApp.grantedActionIds}
                  pendingActionId={pendingActionId}
                  onAction={(actionId) => void runAction(openApp.appId, actionId)}
                  localStorageScope={`mira-personal:${userId}:${openApp.appId}`}
                />
                {actionError && (
                  <p
                    role="alert"
                    className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm"
                  >
                    {actionError}
                  </p>
                )}
              </MarketplaceAppSurface>
            </>
          ) : (
            <section role="status" className="p-6 pr-16">
              <DialogTitle className="text-lg font-semibold">App nicht verfügbar</DialogTitle>
              <DialogDescription className="mt-2 leading-relaxed">
                Diese App ist nicht mehr verfügbar. Schließe das Fenster und öffne eine installierte
                App.
              </DialogDescription>
            </section>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
