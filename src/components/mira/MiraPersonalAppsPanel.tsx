import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { MarketplaceIcon } from "@/components/marketplace/MarketplaceIcon";
import { MarketplaceManifestView } from "@/components/marketplace/MarketplaceManifestView";
import {
  clearMarketplaceEntryLogRecords,
  describeMarketplaceFunctionality,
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

/** Personal installs of the user's own Mira drafts; publication and workspace sync are separate. */
export function MiraPersonalAppsPanel({
  userId,
  initialOpenSessionId = null,
}: {
  userId: string;
  initialOpenSessionId?: string | null;
}) {
  const navigate = useNavigate();
  const [appsState, setAppsState] = useState<{ userId: string; items: MiraPersonalAppSummary[] }>({
    userId,
    items: [],
  });
  const apps = appsState.userId === userId ? appsState.items : [];
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [removalError, setRemovalError] = useState("");

  const requestedAppRef = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    const nextApps = listMiraPersonalApps(userId);
    setAppsState({ userId, items: nextApps });
    setOpenSessionId(
      initialOpenSessionId && nextApps.some((app) => app.sessionId === initialOpenSessionId)
        ? initialOpenSessionId
        : null,
    );
    setPendingActionId(null);
    setActionError("");
    setConfirmingId(null);
    setRemovalError("");
  }, [userId, initialOpenSessionId]);

  useEffect(
    () =>
      subscribeToMiraPersonalAppChanges(userId, () => {
        const nextApps = listMiraPersonalApps(userId);
        setAppsState({ userId, items: nextApps });
        setOpenSessionId((current) =>
          current && nextApps.some((app) => app.sessionId === current) ? current : null,
        );
      }),
    [userId],
  );

  useEffect(() => {
    if (!initialOpenSessionId || openSessionId !== initialOpenSessionId) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";
    requestedAppRef.current?.scrollIntoView({ behavior, block: "center" });
  }, [initialOpenSessionId, openSessionId]);

  const openApp = openSessionId === null ? null : getMiraPersonalApp(userId, openSessionId);

  const closeApp = () => {
    setOpenSessionId(null);
    setActionError("");
  };

  const runAction = async (sessionId: string, actionId: string) => {
    if (pendingActionId) return;
    setPendingActionId(actionId);
    setActionError("");
    try {
      const registered = runMiraPersonalAppAction(userId, sessionId, actionId);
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

  const remove = (sessionId: string) => {
    try {
      clearMarketplaceEntryLogRecords(window.localStorage, `mira-personal:${userId}:${sessionId}`);
    } catch {
      setRemovalError(
        "Die App bleibt installiert, weil Alo die lokalen Eingabeprotokolle auf diesem Gerät nicht sicher löschen konnte.",
      );
      return;
    }
    removeMiraPersonalApp(userId, sessionId);
    setAppsState((current) =>
      current.userId === userId
        ? { ...current, items: current.items.filter((entry) => entry.sessionId !== sessionId) }
        : current,
    );
    if (openSessionId === sessionId) setOpenSessionId(null);
    setConfirmingId(null);
    setRemovalError("");
  };

  return (
    <>
      <section
        className="mt-6 rounded-[1.75rem] border border-primary/15 bg-gradient-to-br from-card/90 via-card/75 to-primary/5 p-4 shadow-lg shadow-primary/5 backdrop-blur-xl sm:p-6"
        aria-label="Meine Mira-Apps"
      >
        <header className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-sm">
            <Sparkles aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold">Meine Mira-Apps</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Deine persönlichen Apps werden unter deinem Alo-Konto gespeichert. Ist Workspace-Sync
              aktiviert, können sie auf deine anderen eigenen Geräte übertragen werden. Hier wird
              nichts im öffentlichen Marketplace veröffentlicht.
            </p>
          </div>
        </header>
        {apps.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-border/70 bg-background/40 px-4 py-5 text-sm leading-relaxed text-muted-foreground">
            Noch keine installierten Apps. Sag Mira im normalen Chat, was sie bauen soll, prüfe die
            Vorschau und wähle „Persönlich installieren“.
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {apps.map((app) => (
              <li
                key={app.sessionId}
                ref={app.sessionId === initialOpenSessionId ? requestedAppRef : undefined}
                className="group rounded-2xl border border-border/60 bg-background/45 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-background/70 hover:shadow-md hover:shadow-primary/5 sm:p-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/15 to-primary/5 text-primary ring-1 ring-primary/10">
                    <MarketplaceIcon icon={app.icon} className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{app.name}</span>
                    <span className="mt-1 block text-[11px] text-muted-foreground">
                      Installiert am{" "}
                      {new Date(app.installedAt).toLocaleString("de-DE", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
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
                      setOpenSessionId(app.sessionId);
                    }}
                    aria-label={`${app.name} öffnen`}
                    className="min-h-11 flex-1 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    Öffnen
                  </button>
                  {confirmingId === app.sessionId ? (
                    <span className="flex w-full flex-wrap gap-2 rounded-xl border border-destructive/20 bg-destructive/5 p-3">
                      <span className="basis-full text-xs leading-relaxed text-muted-foreground">
                        Die App und ihre lokalen Eingabeprotokolle werden auf diesem Gerät gelöscht.
                        Bei aktiviertem Workspace-Sync kann die App-Entfernung auch auf deine
                        anderen eigenen Geräte übertragen werden. Deren lokal gespeicherte
                        Eingabeprotokolle werden dadurch nicht gelöscht.
                      </span>
                      {removalError && confirmingId === app.sessionId && (
                        <span role="alert" className="basis-full text-xs text-destructive">
                          {removalError}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => remove(app.sessionId)}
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
                      onClick={() => setConfirmingId(app.sessionId)}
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
      </section>

      <Dialog
        open={openSessionId !== null}
        onOpenChange={(open) => {
          if (!open) closeApp();
        }}
      >
        <DialogContent className="!fixed !inset-0 !z-[70] !m-0 !flex !h-[100dvh] !w-screen !max-w-none !translate-x-0 !translate-y-0 !flex-col !gap-0 !overflow-y-auto !rounded-none !border-0 !p-0 !shadow-none">
          <div className="min-h-[100dvh] bg-gradient-to-b from-background via-background to-primary/5">
            <main className="mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-8 sm:pt-8">
              <button
                type="button"
                onClick={closeApp}
                className="mb-8 inline-flex min-h-11 self-start items-center gap-2 rounded-xl border border-border/70 bg-card/70 px-3 text-sm font-semibold shadow-sm backdrop-blur transition hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                Meine Apps
              </button>
              {openApp ? (
                <>
                  <header className="flex items-start gap-4 pr-12 lg:pr-0">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 text-primary shadow-sm ring-1 ring-primary/15 sm:h-16 sm:w-16">
                      <MarketplaceIcon
                        icon={openApp.manifest.icon}
                        className="h-7 w-7 sm:h-8 sm:w-8"
                      />
                    </span>
                    <div className="min-w-0 flex-1 pt-1">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                        Deine persönliche Alo-App
                      </p>
                      <DialogTitle className="mt-2 text-2xl font-bold leading-tight sm:text-3xl">
                        {openApp.manifest.name}
                      </DialogTitle>
                    </div>
                  </header>
                  <DialogDescription className="mt-5 text-base leading-relaxed text-foreground">
                    {openApp.manifest.description}
                  </DialogDescription>
                  <aside className="mt-5 rounded-2xl border border-primary/15 bg-card/65 p-4 shadow-sm backdrop-blur-xl sm:p-5">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                      Funktionsumfang
                    </p>
                    <h2 className="mt-1 text-sm font-semibold">
                      {describeMarketplaceFunctionality(openApp.manifest).label}
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {describeMarketplaceFunctionality(openApp.manifest).detail}
                    </p>
                  </aside>
                  <MarketplaceManifestView
                    manifest={openApp.manifest}
                    canRunActions
                    allowedActionIds={openApp.grantedActionIds}
                    pendingActionId={pendingActionId}
                    onAction={(actionId) => void runAction(openApp.sessionId, actionId)}
                    localStorageScope={`mira-personal:${userId}:${openApp.sessionId}`}
                  />
                  {actionError && (
                    <p
                      role="alert"
                      className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm"
                    >
                      {actionError}
                    </p>
                  )}
                </>
              ) : (
                <section
                  role="status"
                  className="rounded-2xl border border-border/70 bg-card/70 p-4"
                >
                  <DialogTitle className="text-lg font-semibold">App nicht verfügbar</DialogTitle>
                  <DialogDescription className="mt-2 leading-relaxed">
                    Diese App ist nicht mehr verfügbar. Kehre zu „Meine Apps“ zurück und öffne eine
                    installierte App.
                  </DialogDescription>
                </section>
              )}
            </main>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
