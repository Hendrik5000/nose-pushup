import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { MarketplaceIcon } from "@/components/marketplace/MarketplaceIcon";
import { MarketplaceManifestView } from "@/components/marketplace/MarketplaceManifestView";
import {
  clearMarketplaceEntryLogRecords,
  dispatchMarketplaceHostAction,
} from "@/lib/marketplace-runtime";
import { type MarketplaceGameTarget, type MarketplaceRouteTarget } from "@/lib/marketplace";
import {
  getMiraPersonalApp,
  listMiraPersonalApps,
  removeMiraPersonalApp,
  runMiraPersonalAppAction,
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
  const [apps, setApps] = useState<MiraPersonalAppSummary[]>([]);
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [removalError, setRemovalError] = useState("");

  const requestedAppRef = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    const nextApps = listMiraPersonalApps(userId);
    setApps(nextApps);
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

  useEffect(() => {
    if (!initialOpenSessionId || openSessionId !== initialOpenSessionId) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";
    requestedAppRef.current?.scrollIntoView({ behavior, block: "center" });
  }, [initialOpenSessionId, openSessionId]);

  const openApp = openSessionId === null ? null : getMiraPersonalApp(userId, openSessionId);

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
        close: () => {},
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
    setApps((items) => items.filter((entry) => entry.sessionId !== sessionId));
    if (openSessionId === sessionId) setOpenSessionId(null);
    setConfirmingId(null);
    setRemovalError("");
  };

  return (
    <section
      className="mt-6 rounded-2xl border border-primary/15 bg-card/80 p-4 shadow-sm backdrop-blur-sm sm:p-5"
      aria-label="Meine Mira-Apps"
    >
      <h2 className="text-base font-semibold">Meine Mira-Apps</h2>
      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Deine persönlichen Apps werden unter deinem Alo-Konto gespeichert. Ist Workspace-Sync
        aktiviert, können sie auf deine anderen eigenen Geräte übertragen werden. Hier wird nichts
        im öffentlichen Marketplace veröffentlicht.
      </p>
      {apps.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Noch keine installierten Apps. Sag Mira im normalen Chat, was sie bauen soll, prüfe die
          Vorschau und wähle „Persönlich installieren“.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {apps.map((app) => (
            <li
              key={app.sessionId}
              ref={app.sessionId === initialOpenSessionId ? requestedAppRef : undefined}
              className="rounded-xl border border-border/60 bg-background/40 p-3 transition-colors hover:border-primary/25 sm:p-4"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <MarketplaceIcon icon={app.icon} className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{app.name}</span>
                  <span className="block text-[10px] text-muted-foreground">
                    Installiert am{" "}
                    {new Date(app.installedAt).toLocaleString("de-DE", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {app.actionCount > 0 ? ` · ${app.actionCount} Alo-Ziele` : " · ohne Alo-Ziele"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setOpenSessionId(openSessionId === app.sessionId ? null : app.sessionId)
                  }
                  className="min-h-11 min-w-20 shrink-0 rounded-xl border border-primary/25 bg-primary/5 px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {openSessionId === app.sessionId ? "Schließen" : "Öffnen"}
                </button>
                {confirmingId === app.sessionId ? (
                  <span className="flex shrink-0 flex-wrap gap-1">
                    <span className="basis-full max-w-72 py-1 text-[10px] leading-relaxed text-muted-foreground">
                      Die App und ihre lokalen Eingabeprotokolle auf diesem Gerät werden gelöscht.
                      Andere Geräte werden nicht verändert.
                    </span>
                    {removalError && confirmingId === app.sessionId && (
                      <span role="alert" className="basis-full text-xs text-destructive">
                        {removalError}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => remove(app.sessionId)}
                      className="min-h-11 rounded-xl border border-destructive/40 px-3 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destructive"
                    >
                      Endgültig löschen
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmingId(null);
                        setRemovalError("");
                      }}
                      className="min-h-11 rounded-xl border border-border px-3 text-xs font-semibold transition-colors hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      Behalten
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingId(app.sessionId)}
                    aria-label={`${app.name} von deinem Alo-Konto entfernen`}
                    className="min-h-11 shrink-0 rounded-xl px-3 text-xs font-semibold text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    Entfernen
                  </button>
                )}
              </div>
              {openSessionId === app.sessionId && openApp !== null && (
                <div className="mt-3 border-t border-border/60 pt-3">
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
                      className="mt-2 rounded-xl border border-destructive/30 bg-destructive/5 p-2 text-xs"
                    >
                      {actionError}
                    </p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
