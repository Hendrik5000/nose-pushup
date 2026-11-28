import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { MarketplaceIcon } from "@/components/marketplace/MarketplaceIcon";
import { MarketplaceManifestView } from "@/components/marketplace/MarketplaceManifestView";
import { dispatchMarketplaceHostAction } from "@/lib/marketplace-runtime";
import {
  type MarketplaceGameTarget,
  type MarketplaceRouteTarget,
} from "@/lib/marketplace";
import {
  getMiraPersonalApp,
  listMiraPersonalApps,
  removeMiraPersonalApp,
  runMiraPersonalAppAction,
  type MiraPersonalAppSummary,
} from "@/lib/mira-personal-apps";

/** Personal, local-only installs of the user's own Mira drafts. Nothing is published here. */
export function MiraPersonalAppsPanel({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const [apps, setApps] = useState<MiraPersonalAppSummary[]>([]);
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  useEffect(() => {
    setApps(listMiraPersonalApps(userId));
    setOpenSessionId(null);
    setPendingActionId(null);
    setActionError("");
    setConfirmingId(null);
  }, [userId]);

  const openApp =
    openSessionId === null ? null : getMiraPersonalApp(userId, openSessionId);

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
        openTool: (toolId) =>
          window.dispatchEvent(new CustomEvent("alo-open", { detail: toolId })),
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
    removeMiraPersonalApp(userId, sessionId);
    setApps((items) => items.filter((entry) => entry.sessionId !== sessionId));
    if (openSessionId === sessionId) setOpenSessionId(null);
    setConfirmingId(null);
  };

  return (
    <section
      className="mt-6 rounded-2xl border border-border bg-card/80 p-4"
      aria-label="Meine Mira-App-Entwürfe"
    >
      <h2 className="text-sm font-semibold">Meine Mira-App-Entwürfe</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        Persönliche Installationen deiner eigenen Mira-Entwürfe: nur für dich, nur auf diesem
        Gerät. Veröffentlicht ist hier nichts.
      </p>
      {apps.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Noch keine installierten Entwürfe. Erstelle in Mira einen App-Entwurf und wähle „Erst nur
          für mich installieren“.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {apps.map((app) => (
            <li key={app.sessionId} className="rounded-xl border border-border/60 p-3">
              <div className="flex items-center gap-3">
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
                    {app.actionCount > 0
                      ? ` · ${app.actionCount} Alo-Ziele`
                      : " · ohne Alo-Ziele"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setOpenSessionId(openSessionId === app.sessionId ? null : app.sessionId)
                  }
                  className="shrink-0 rounded-lg border border-border px-2 py-1 text-[10px] font-semibold text-primary"
                >
                  {openSessionId === app.sessionId ? "Schließen" : "Öffnen"}
                </button>
                {confirmingId === app.sessionId ? (
                  <span className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => remove(app.sessionId)}
                      className="rounded-lg border border-destructive/40 px-2 py-1 text-[10px] font-semibold text-destructive"
                    >
                      Endgültig löschen
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingId(null)}
                      className="rounded-lg border border-border px-2 py-1 text-[10px] font-semibold"
                    >
                      Behalten
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingId(app.sessionId)}
                    aria-label={`${app.name} von diesem Gerät entfernen`}
                    className="shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold text-muted-foreground underline underline-offset-4"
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
                    checklistStorageScope={`mira-personal:${userId}:${openApp.sessionId}`}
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
