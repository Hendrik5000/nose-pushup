import { canConfirmBattleInvite } from "@/lib/battle-invite-preview";
import { PrivateFriendGroups } from "@/components/friends/PrivateFriendGroups";
import { filterConfirmedFriends, type FriendGroupFilter } from "@/lib/private-friend-groups";
import { PrivateTournamentPanel } from "./PrivateTournamentPanel";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  useCallback,
  useEffect,
  useState,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { PersonAvatar } from "@/components/compete/PersonAvatar";
import { RefreshCw } from "lucide-react";
import type { BattleMode } from "@/lib/battle.functions";
import { modeDefaults } from "@/lib/battle.functions";
import {
  type BattleInvitationDashboard,
  type IncomingBattleInvitation,
  type SentBattleInvitation,
} from "@/lib/battle-invitation-client";
import { battleInvitationClient } from "@/lib/battle-invitations-runtime";
import { BackendNotReadyError } from "@/lib/friends/rpc";
import { Link } from "@tanstack/react-router";

export type BattleFriendInvitationPanelProps = {
  mode: BattleMode;
  durationS: number;
  targetReps: number;
  onOpenBattle: (battleId: string) => void;
  /** The start of a battle, shown between an open invitation and the friends. */
  children?: ReactNode;
};

const MODE_LABELS: Record<BattleMode, string> = {
  timed: "Zeitduell",
  first_to: "Erster auf Ziel",
  sprint: "Sprint",
  endurance: "Ausdauer",
};

function statusLabel(status: SentBattleInvitation["status"]) {
  switch (status) {
    case "pending":
      return "Ausstehend";
    case "accepted":
      return "Angenommen";
    case "declined":
      return "Abgelehnt";
    case "cancelled":
      return "Zurückgezogen / beendet";
    case "expired":
      return "Abgelaufen";
  }
}

/** An invitation somebody still has to act on keeps the list open. */
const isOpen = ({ status, battleId }: SentBattleInvitation) =>
  status === "pending" || (status === "accepted" && !!battleId);

const shortTime = (value: string) =>
  new Date(value).toLocaleString("de-DE", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export function BattleFriendInvitationPanel(props: BattleFriendInvitationPanelProps) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const owner = getAloOwner();
  if (!owner) return <>{props.children}</>;
  return (
    <AccountBattleFriendInvitationPanel
      key={owner + ":" + epoch}
      {...props}
      owner={owner}
      epoch={epoch}
    />
  );
}
function AccountBattleFriendInvitationPanel({
  mode,
  durationS,
  targetReps,
  onOpenBattle,
  children,
  owner,
  epoch,
}: BattleFriendInvitationPanelProps & { owner: string; epoch: number }) {
  const [dashboard, setDashboard] = useState<BattleInvitationDashboard | null>(null);
  const [friendGroupFilter, setFriendGroupFilter] = useState<FriendGroupFilter>(null);
  const [notReady, setNotReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const mutationLock = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [invitePreview, setInvitePreview] = useState<{
    id: string;
    name: string;
    mode: BattleMode;
    durationS: number;
    targetReps: number;
  } | null>(null);
  const isCurrentOwner = () => getAloOwner() === owner && getAloOwnerEpoch() === epoch;
  const pendingFor = (id: string) =>
    dashboard?.sent.some((item) => item.recipientId === id && item.status === "pending") ?? false;

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const next = await battleInvitationClient.loadDashboard();
      setDashboard(next);
      setNotReady(false);
      setError(null);
      return next;
    } catch (caught) {
      if (caught instanceof BackendNotReadyError) setNotReady(true);
      else
        setError(
          "Freunde oder Battle-Einladungen konnten nicht geladen werden. Prüfe die Verbindung und versuche es erneut.",
        );
      return null;
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    const update = async (silent = false) => {
      if (!active || inFlight) return;
      inFlight = true;
      try {
        const next = await battleInvitationClient.loadDashboard();
        if (!active) return;
        setDashboard(next);
        setNotReady(false);
        setError(null);
      } catch (caught) {
        if (active) {
          if (caught instanceof BackendNotReadyError) setNotReady(true);
          else
            setError(
              "Freunde oder Battle-Einladungen konnten nicht geladen werden. Prüfe die Verbindung und versuche es erneut.",
            );
        }
      } finally {
        inFlight = false;
        if (active && !silent) setLoading(false);
      }
    };
    void update();
    const interval = window.setInterval(() => void update(true), 30_000);
    const retryWhenAvailable = () => void update(true);
    window.addEventListener("focus", retryWhenAvailable);
    window.addEventListener("online", retryWhenAvailable);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", retryWhenAvailable);
      window.removeEventListener("online", retryWhenAvailable);
    };
  }, []);

  const sendInvitation = async (friend: { id: string; displayName: string | null }) => {
    if (busy || mutationLock.current || !isCurrentOwner()) return;
    if (
      !dashboard ||
      !canConfirmBattleInvite(
        invitePreview,
        { id: friend.id, mode, durationS, targetReps },
        dashboard.friends,
        dashboard.sent,
      )
    ) {
      setInvitePreview(null);
      setError("Battle-Einstellungen wurden geändert. Bitte Einladung erneut prüfen.");
      return;
    }
    setInvitePreview(null);
    mutationLock.current = true;
    setBusy(`send-${friend.id}`);
    setError(null);
    setNotice(null);
    try {
      await battleInvitationClient.sendInvitation({
        recipientId: friend.id,
        mode,
        durationS: mode === "timed" ? durationS : modeDefaults(mode).duration_s,
        targetReps: mode === "first_to" ? targetReps : modeDefaults(mode).target_reps,
      });
      if (!isCurrentOwner()) return;
      setNotice(
        `Die Einladung wurde an ${friend.displayName?.trim() || "deinen Freund"} gesendet. Bei deinem Freund erscheint sofort ein Pop-up, und sie läuft nach 24 Stunden ab.`,
      );
      await refresh(true);
    } catch (caught) {
      if (caught instanceof BackendNotReadyError) setNotReady(true);
      else
        setError(
          "Die Einladung konnte nicht gesendet werden. Prüfe, ob die Freundschaft noch bestätigt ist, und versuche es erneut.",
        );
    } finally {
      mutationLock.current = false;
      setBusy(null);
    }
  };

  const answerInvitation = async (invitation: IncomingBattleInvitation, accept: boolean) => {
    if (busy || mutationLock.current || !isCurrentOwner()) return;
    mutationLock.current = true;
    setBusy(invitation.id);
    setError(null);
    setNotice(null);
    try {
      const response = await battleInvitationClient.respondToInvitation(
        invitation.id,
        invitation.senderId,
        accept,
      );
      if (!isCurrentOwner()) return;
      if (response.result === "accepted" && response.battleId) {
        const waitingBattle = await battleInvitationClient.lookupWaitingBattle(
          response.battleId,
          invitation.senderId,
        );
        if (!isCurrentOwner()) return;
        if (waitingBattle) {
          onOpenBattle(waitingBattle.id);
          return;
        }
        setNotice(
          "Die Einladung wurde angenommen, aber der private Warteraum ist nicht mehr verfügbar.",
        );
      } else if (response.result === "declined") {
        setNotice("Die Battle-Einladung wurde abgelehnt.");
      } else {
        setNotice(
          "Diese Einladung ist nicht mehr offen, abgelaufen oder die Freundschaft wurde beendet.",
        );
      }
      await refresh(true);
    } catch {
      setError(
        "Die Einladung wurde nicht verarbeitet. Aktualisiere das Postfach und prüfe den aktuellen Status.",
      );
      await refresh(true);
    } finally {
      mutationLock.current = false;
      setBusy(null);
    }
  };

  const cancelInvitation = async (invitation: SentBattleInvitation) => {
    if (busy || mutationLock.current || !isCurrentOwner()) return;
    mutationLock.current = true;
    setBusy(invitation.id);
    setError(null);
    setNotice(null);
    try {
      const cancelled = await battleInvitationClient.cancelInvitation(invitation.id);
      setNotice(
        cancelled
          ? "Die ausstehende Einladung wurde zurückgezogen."
          : "Diese Einladung ist nicht mehr offen.",
      );
      await refresh(true);
    } catch {
      setError(
        "Die Einladung konnte nicht zurückgezogen werden. Aktualisiere den Status und versuche es erneut.",
      );
    } finally {
      mutationLock.current = false;
      setBusy(null);
    }
  };

  const openWaitingBattle = async (invitation: SentBattleInvitation) => {
    if (busy || mutationLock.current || !invitation.battleId || !isCurrentOwner()) return;
    mutationLock.current = true;
    setBusy(invitation.id);
    setError(null);
    try {
      const battle = await battleInvitationClient.lookupWaitingBattle(
        invitation.battleId,
        invitation.recipientId,
      );
      if (!isCurrentOwner()) return;
      if (battle) onOpenBattle(battle.id);
      else
        setNotice(
          "Der Warteraum ist nicht mehr verfügbar oder die Freundschaft besteht nicht mehr.",
        );
    } catch {
      setError("Der private Battle-Warteraum konnte nicht geprüft werden.");
    } finally {
      mutationLock.current = false;
      setBusy(null);
    }
  };

  return (
    <>
      {!!dashboard?.incoming.length && (
        <section
          aria-labelledby="battle-invitation-inbox-title"
          className="battle-incoming mt-6 rounded-3xl border border-border bg-card/60 p-5"
        >
          <h2 id="battle-invitation-inbox-title" className="text-base font-semibold">
            {dashboard.incoming.length === 1
              ? "Du wurdest herausgefordert"
              : `${dashboard.incoming.length} offene Einladungen`}
          </h2>
          <ul className="divide-y divide-border">
            {dashboard.incoming.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center gap-3 py-3">
                <PersonAvatar id={invitation.senderId} name={invitation.senderDisplayName ?? ""} />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-sm font-medium">
                    {invitation.senderDisplayName?.trim() || "Freund"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {MODE_LABELS[invitation.mode]} · {invitation.durationS}s · bis{" "}
                    {shortTime(invitation.expiresAt)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void answerInvitation(invitation, false)}
                    className="min-h-11 rounded-xl border border-border px-3 text-xs font-semibold disabled:opacity-50"
                  >
                    Ablehnen
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void answerInvitation(invitation, true)}
                    className="min-h-11 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    Annehmen
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {children}
      <section
        aria-labelledby="battle-friend-invitations-title"
        className="social-invites relative mt-6 rounded-3xl border border-border bg-card/60 p-5"
        data-feature-status="enabled"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 wrap-anywhere">
            <h2 id="battle-friend-invitations-title" className="text-base font-semibold">
              Mit Freunden kämpfen
            </h2>
            <p className="text-xs text-muted-foreground">
              Antippen und einladen: {MODE_LABELS[mode]} ·{" "}
              {mode === "first_to" ? `Ziel ${targetReps} Wdh.` : `${durationS}s`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading || busy !== null}
            aria-label={loading ? "Freunde und Einladungen werden geladen" : "Aktualisieren"}
            className="grid size-11 shrink-0 place-items-center rounded-full border border-border disabled:opacity-50"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            aria-live="polite"
            className="mt-3 rounded-xl border border-border bg-background/60 p-3 text-xs text-muted-foreground"
          >
            {notice}
          </p>
        )}

        {notReady && (
          <p
            role="status"
            className="mt-3 rounded-xl border border-border bg-background/60 p-3 text-xs text-muted-foreground"
          >
            Battle-Einladungen sind auf dem Server noch nicht eingerichtet. Battle-Codes
            funktionieren weiterhin.
          </p>
        )}

        <div className="mt-4">
          {dashboard && !loading && (
            <PrivateFriendGroups
              userId={owner}
              friends={dashboard.friends}
              onFilter={setFriendGroupFilter}
            />
          )}
          {dashboard &&
            dashboard.friends.length > 0 &&
            filterConfirmedFriends(dashboard.friends, owner, friendGroupFilter).length === 0 && (
              <p className="text-xs text-muted-foreground">
                Keine bestätigten Freunde in dieser Gruppe.
              </p>
            )}
          {dashboard && dashboard.friends.length > 0 ? (
            <ul aria-label="Freund einladen" className="battle-friends mt-2 divide-y divide-border">
              {filterConfirmedFriends(dashboard.friends, owner, friendGroupFilter).map((friend) => (
                <li key={friend.id}>
                  <button
                    type="button"
                    onClick={() =>
                      setInvitePreview({
                        id: friend.id,
                        name: friend.displayName?.trim() || "Freund",
                        mode,
                        durationS,
                        targetReps,
                      })
                    }
                    disabled={busy !== null || loading || pendingFor(friend.id)}
                    aria-label={`${friend.displayName?.trim() || "Freund"} zum Battle einladen`}
                    className="flex min-h-13 w-full items-center gap-2 text-left text-sm font-medium disabled:opacity-50"
                  >
                    <PersonAvatar id={friend.id} name={friend.displayName ?? ""} />{" "}
                    <span className="min-w-0 break-words">
                      {friend.displayName?.trim() || "Freund"}
                    </span>
                    <span className="ms-auto shrink-0 text-xs font-semibold text-[var(--accent-text)]">
                      {busy === `send-${friend.id}`
                        ? "Sende…"
                        : pendingFor(friend.id)
                          ? "Ausstehend"
                          : "Einladen"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : !dashboard ? (
            // Without an answer nobody knows whether there are friends; the notice above says why.
            loading && (
              <p className="mt-2 text-xs text-muted-foreground">Freunde werden geladen …</p>
            )
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              Noch keine bestätigten Freunde.{" "}
              <Link to="/profile" className="underline underline-offset-2">
                Freunde hinzufügen
              </Link>
            </p>
          )}
        </div>
        {invitePreview && (
          <section
            role="group"
            aria-label="Battle-Einladung bestätigen"
            className="mt-3 space-y-2 rounded-xl border border-border p-3"
          >
            <p className="text-sm font-medium">
              {invitePreview.name} zum {MODE_LABELS[invitePreview.mode]} einladen?
            </p>
            <p className="text-xs text-muted-foreground">
              {invitePreview.mode === "timed"
                ? `${invitePreview.durationS} Sekunden`
                : invitePreview.mode === "first_to"
                  ? `Ziel ${invitePreview.targetReps} Wiederholungen`
                  : "Modus-Standardwerte"}
              . Der Warteraum startet nicht automatisch.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="min-h-11 rounded-xl bg-primary px-3 text-xs text-primary-foreground"
                disabled={busy !== null || loading || pendingFor(invitePreview.id)}
                onClick={() =>
                  void sendInvitation({ id: invitePreview.id, displayName: invitePreview.name })
                }
              >
                Einladung senden
              </button>
              <button
                type="button"
                className="min-h-11 rounded-xl border px-3 text-xs"
                onClick={() => setInvitePreview(null)}
              >
                Abbrechen
              </button>
            </div>
          </section>
        )}
        {!!dashboard?.sent.length && (
          <details className="alo-fold mt-4" open={dashboard.sent.some(isOpen)}>
            <summary>
              <span className="min-w-0">Gesendete Einladungen · {dashboard.sent.length}</span>
            </summary>
            <ul className="divide-y divide-border">
              {dashboard.sent.map((invitation) => {
                const friend = dashboard.friends.find((item) => item.id === invitation.recipientId);
                return (
                  <li key={invitation.id} className="flex flex-wrap items-center gap-2 py-2">
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate text-sm font-medium">
                        {friend?.displayName?.trim() || "Freund"} · {MODE_LABELS[invitation.mode]}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {statusLabel(invitation.status)} · {shortTime(invitation.createdAt)}
                      </p>
                    </div>
                    {invitation.status === "pending" && (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void cancelInvitation(invitation)}
                        className="min-h-11 rounded-xl border border-border px-3 text-xs font-semibold disabled:opacity-50"
                      >
                        Zurückziehen
                      </button>
                    )}
                    {invitation.status === "accepted" && invitation.battleId && (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void openWaitingBattle(invitation)}
                        className="min-h-11 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                      >
                        {busy === invitation.id ? "Prüfe…" : "Warteraum öffnen"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </details>
        )}
        <PrivateTournamentPanel />
        <p className="mt-3 text-xs text-muted-foreground">
          Dein Freund sieht die Einladung im Postfach und bei geöffneter App als Pop-up. Bei
          geschlossener App kommt keine Mitteilung.
        </p>
      </section>
    </>
  );
}
