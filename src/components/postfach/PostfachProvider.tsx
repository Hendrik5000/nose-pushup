import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { showNotification } from "@/lib/notifications";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { detectChatMode } from "@/lib/chat-backend";
import { loadChatPrefs } from "@/lib/chat-extras";
import {
  createNexusNotificationPayload,
  shouldAnnounceNexusMessage,
  type NexusNotificationMessage,
} from "@/lib/nexus-notifications";
import { battleInvitationClient } from "@/lib/battle-invitations-runtime";
import { friendsClient, postfachClient } from "@/lib/friends/supabase-friends";
import {
  countActionable,
  countUnread,
  describePostfachItem,
  holdsPopupsBack,
  isActionable,
  shouldAnnouncePostfachItem,
  type PostfachItem,
} from "@/lib/friends/postfach";
import { BackendNotReadyError } from "@/lib/friends/rpc";
import { BattleInvitationPopup } from "./BattleInvitationPopup";

type PostfachSyncStatus = {
  lastConfirmed: string | null;
  checking: boolean;
  failed: boolean;
};

const INITIAL_SYNC_STATUS: PostfachSyncStatus = {
  lastConfirmed: null,
  checking: false,
  failed: false,
};

type PostfachContextValue = {
  userId: string | null;
  isGuest: boolean;
  items: PostfachItem[];
  unreadCount: number;
  actionableCount: number;
  loading: boolean;
  syncStatus: PostfachSyncStatus;
  mutationPending: boolean;
  /** False when the server migrations for the Postfach are not applied (or for guests). */
  available: boolean;
  refresh: () => Promise<void>;
  markRead: (ids: string[]) => Promise<void>;
  respondFriend: (item: PostfachItem, accept: boolean) => Promise<string>;
  respondBattle: (item: PostfachItem, accept: boolean) => Promise<string>;
  openBattle: (item: PostfachItem) => Promise<string>;
  remove: (ids: string[]) => Promise<void>;
};

const PostfachContext = createContext<PostfachContextValue | null>(null);

const EMPTY: PostfachContextValue = {
  userId: null,
  isGuest: false,
  items: [],
  unreadCount: 0,
  actionableCount: 0,
  loading: false,
  syncStatus: INITIAL_SYNC_STATUS,
  mutationPending: false,
  available: false,
  refresh: async () => undefined,
  markRead: async () => undefined,
  respondFriend: async () => "Nicht verfügbar.",
  respondBattle: async () => "Nicht verfügbar.",
  openBattle: async () => "Nicht verfügbar.",
  remove: async () => undefined,
};

export function usePostfach(): PostfachContextValue {
  return useContext(PostfachContext) ?? EMPTY;
}

const POLL_MS = 30_000;

export function PostfachProvider({
  userId,
  isGuest,
  children,
}: {
  userId: string;
  isGuest: boolean;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const [items, setItems] = useState<PostfachItem[]>([]);
  const [loading, setLoading] = useState(!isGuest);
  const [available, setAvailable] = useState(!isGuest);
  const [syncStatus, setSyncStatus] = useState(INITIAL_SYNC_STATUS);
  const [mutationPending, setMutationPending] = useState(false);
  const writeLock = useRef<object | null>(null);
  const [popup, setPopup] = useState<PostfachItem | null>(null);
  const heldBack = useRouterState({ select: ({ location }) => holdsPopupsBack(location.href) });
  const known = useRef<Set<string> | null>(null);
  const popupSeen = useRef<Set<string>>(new Set());
  const itemsRef = useRef<PostfachItem[]>([]);
  const inFlight = useRef<object | null>(null);
  const mounted = useRef(false);
  const epoch = useRef(0);
  const currentAccount = useCallback(() => mounted.current && getAloOwner() === userId, [userId]);
  useEffect(() => {
    mounted.current = true;
    epoch.current++;
    return () => {
      mounted.current = false;
      epoch.current++;
      inFlight.current = null;
      writeLock.current = null;
    };
  }, [userId]);

  // Capture the account at the start of an action, including A → B → A switches.
  const navigationScope = useCallback(() => {
    const mountedEpoch = epoch.current;
    const ownerEpoch = getAloOwnerEpoch();
    return () =>
      currentAccount() && epoch.current === mountedEpoch && getAloOwnerEpoch() === ownerEpoch;
  }, [currentAccount]);

  const openBattleById = useCallback(
    async (battleId: string, otherUserId: string): Promise<string> => {
      const valid = navigationScope();
      if (!valid()) return "";
      try {
        const battle = await battleInvitationClient.lookupWaitingBattle(battleId, otherUserId);
        if (!valid()) return "";
        if (!battle) return "Der Warteraum ist nicht mehr verfügbar.";
        await navigate({ to: "/battle/$id", params: { id: battle.id } });
        return "";
      } catch {
        return valid() ? "Der Warteraum konnte nicht geöffnet werden." : "";
      }
    },
    [navigate, navigationScope],
  );

  const announce = useCallback(
    (item: PostfachItem, first: boolean) => {
      if (!currentAccount() || !shouldAnnouncePostfachItem(item)) return;
      const { title, body } = describePostfachItem(item);
      if (item.kind === "battle_invitation") {
        if (!popupSeen.current.has(item.id) && isActionable(item) && !item.readAt) {
          popupSeen.current.add(item.id);
          setPopup((current) => current ?? item);
        }
      } else if (!first) {
        if (item.kind === "battle_accepted" && item.battleId && item.fromUserId) {
          const battleId = item.battleId;
          const from = item.fromUserId;
          const valid = navigationScope();
          toast(title, {
            description: body,
            duration: 15_000,
            action: {
              label: "Warteraum öffnen",
              onClick: () => {
                if (!valid()) return;
                void openBattleById(battleId, from).then((failure) => {
                  if (failure && valid()) toast(failure);
                });
              },
            },
          });
        } else {
          toast(title, { description: body });
        }
      }
      if (!first && typeof document !== "undefined" && document.visibilityState === "hidden") {
        void showNotification(
          "Alo-Postfach",
          "Du hast eine neue Meldung.",
          "np-postfach",
          "/postfach",
        );
      }
    },
    [currentAccount, navigationScope, openBattleById],
  );

  const refresh = useCallback(async () => {
    if (isGuest || !currentAccount() || inFlight.current || writeLock.current) return;
    const run = {};
    const started = epoch.current;
    const ownerEpoch = getAloOwnerEpoch();
    inFlight.current = run;
    const valid = () =>
      currentAccount() &&
      epoch.current === started &&
      getAloOwnerEpoch() === ownerEpoch &&
      inFlight.current === run;
    setSyncStatus((previous) => ({ ...previous, checking: true }));
    const matchesSession = async () => {
      if (!valid()) return false;
      const { data, error } = await supabase.auth.getSession();
      return (
        valid() && !error && data.session?.user.id === userId && !data.session.user.is_anonymous
      );
    };
    try {
      if (!(await matchesSession())) {
        if (valid()) setSyncStatus((previous) => ({ ...previous, failed: true }));
        return;
      }
      const next = await postfachClient.list();
      if (!(await matchesSession())) {
        if (valid()) setSyncStatus((previous) => ({ ...previous, failed: true }));
        return;
      }
      itemsRef.current = next;
      setItems(next);
      setAvailable(true);
      setSyncStatus({ lastConfirmed: new Date().toISOString(), checking: true, failed: false });
      const first = known.current === null;
      const previous = known.current ?? new Set<string>();
      for (const item of next) {
        if (previous.has(item.id) || item.resolvedAt) continue;
        if (first && item.kind !== "battle_invitation") continue;
        announce(item, first);
      }
      known.current = new Set(next.map((item) => item.id));
    } catch (error) {
      if (valid()) {
        setSyncStatus((previous) => ({ ...previous, failed: true }));
        if (error instanceof BackendNotReadyError) setAvailable(false);
      }
    } finally {
      if (inFlight.current === run) {
        if (valid()) {
          setLoading(false);
          setSyncStatus((previous) => ({ ...previous, checking: false }));
        } else if (currentAccount() && epoch.current === started) {
          // Navigation away and back invalidates the response, not the next retry.
          setSyncStatus((previous) => ({ ...previous, checking: false, failed: true }));
          setLoading(false);
        }
        inFlight.current = null;
      }
    }
  }, [announce, currentAccount, isGuest, userId]);

  useEffect(() => {
    if (isGuest) return;
    void refresh();
    let debounce: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => void refresh(), 250);
    };
    const channel = supabase
      .channel(`postfach-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "postfach_items", filter: `user_id=eq.${userId}` },
        schedule,
      )
      .subscribe();
    const interval = setInterval(() => void refresh(), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", schedule);
    window.addEventListener("online", schedule);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(debounce);
      clearInterval(interval);
      window.removeEventListener("focus", schedule);
      window.removeEventListener("online", schedule);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [isGuest, refresh, userId]);

  useEffect(() => {
    if (isGuest) return;
    let cancelled = false;
    let closeChannel: (() => void) | null = null;
    const seenMessageIds = new Set<string>();

    void detectChatMode().then((mode) => {
      if (cancelled || !currentAccount() || mode !== "supabase") return;
      const channel = supabase
        .channel(`nexus-message-notifications-${userId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "messages" },
          (event) => {
            if (cancelled || !currentAccount()) return;
            const message = event.new as unknown as NexusNotificationMessage;
            if (!message.id || seenMessageIds.has(message.id)) return;
            seenMessageIds.add(message.id);
            if (seenMessageIds.size > 500) {
              const oldestId = seenMessageIds.values().next().value;
              if (oldestId) seenMessageIds.delete(oldestId);
            }

            const visibleInNexus =
              document.visibilityState === "visible" && window.location.pathname === "/chat";
            if (
              !shouldAnnounceNexusMessage({
                message,
                userId,
                mutedRoomIds: loadChatPrefs(userId).mutedRoomIds,
                isTargetVisible: visibleInNexus,
              })
            )
              return;
            const notification = createNexusNotificationPayload(message);
            if (!notification) return;

            if (document.visibilityState === "hidden") {
              void showNotification(
                notification.title,
                notification.body,
                notification.tag,
                notification.url,
              );
              return;
            }

            const valid = navigationScope();
            const openTarget = () => {
              if (!valid() || cancelled) return;
              if (message.conversation_id) {
                void navigate({ to: "/chat", search: { dm: message.conversation_id } });
              } else {
                void navigate({ to: "/chat" });
              }
            };
            toast(notification.title, {
              description: notification.body,
              duration: 10_000,
              action: { label: "Öffnen", onClick: openTarget },
            });
          },
        )
        .subscribe();
      closeChannel = () => void supabase.removeChannel(channel);
    });

    return () => {
      cancelled = true;
      closeChannel?.();
    };
  }, [currentAccount, isGuest, navigate, navigationScope, userId]);

  // Keep the last confirmed list intact until a fresh server retrieval succeeds.
  const writeHistory = useCallback(
    async (ids: string[], kind: "read" | "remove") => {
      const valid = navigationScope();
      if (!valid() || isGuest || !ids.length || writeLock.current) return;
      if (inFlight.current) {
        toast("Das Postfach wird gerade aktualisiert. Bitte versuche es danach erneut.");
        return;
      }
      if (kind === "remove" && syncStatus.failed) {
        toast("Aktualisiere das Postfach vor dem Entfernen.");
        return;
      }
      const selected = [...new Set(ids)];
      if (
        selected.some(
          (id) =>
            !itemsRef.current.some(
              (item) => item.id === id && (kind === "read" || !isActionable(item)),
            ),
        )
      ) {
        toast("Die Auswahl ist nicht mehr aktuell.");
        return;
      }
      const token = {};
      writeLock.current = token;
      setMutationPending(true);
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!valid()) return;
        if (error || data.session?.user.id !== userId || data.session.user.is_anonymous)
          throw Error("Sitzung nicht bestätigt");
        if (kind === "read") await postfachClient.markRead(selected);
        else await postfachClient.remove(selected);
      } catch {
        if (valid()) toast("Änderung nicht bestätigt. Bitte prüfe die Meldungen erneut.");
      } finally {
        if (writeLock.current === token) {
          writeLock.current = null;
          if (mounted.current) setMutationPending(false);
        }
      }
      if (valid()) await refresh();
    },
    [isGuest, navigationScope, refresh, syncStatus.failed, userId],
  );

  const markRead = useCallback((ids: string[]) => writeHistory(ids, "read"), [writeHistory]);
  const remove = useCallback((ids: string[]) => writeHistory(ids, "remove"), [writeHistory]);

  const respondFriend = useCallback(
    async (item: PostfachItem, accept: boolean): Promise<string> => {
      if (!item.refId) return "Diese Einladung ist nicht mehr gültig.";
      try {
        const result = await friendsClient.respond(item.refId, accept);
        await refresh();
        if (result === "stale") return "Diese Einladung ist nicht mehr offen.";
        return result === "accepted"
          ? `Du und ${item.fromName} seid jetzt Freunde.`
          : "Einladung abgelehnt.";
      } catch {
        return "Die Antwort konnte nicht gesendet werden. Versuche es erneut.";
      }
    },
    [refresh],
  );

  const respondBattle = useCallback(
    async (item: PostfachItem, accept: boolean): Promise<string> => {
      if (!item.refId || !item.fromUserId) return "Diese Einladung ist nicht mehr gültig.";
      const valid = navigationScope();
      if (!valid()) return "";
      try {
        const response = await battleInvitationClient.respondToInvitation(
          item.refId,
          item.fromUserId,
          accept,
        );
        if (!valid()) return "";
        await refresh();
        if (!valid()) return "";
        if (response.result === "accepted" && response.battleId) {
          const failure = await openBattleById(response.battleId, item.fromUserId);
          return failure;
        }
        if (response.result === "declined") return "Battle abgelehnt.";
        return "Diese Einladung ist nicht mehr offen oder abgelaufen.";
      } catch {
        if (!valid()) return "";
        await refresh();
        return valid()
          ? "Die Antwort konnte nicht verarbeitet werden. Prüfe den Status im Postfach."
          : "";
      }
    },
    [navigationScope, openBattleById, refresh],
  );

  const openBattle = useCallback(
    async (item: PostfachItem): Promise<string> => {
      if (!item.battleId || !item.fromUserId) return "Der Warteraum ist nicht mehr verfügbar.";
      return openBattleById(item.battleId, item.fromUserId);
    },
    [openBattleById],
  );

  const value = useMemo<PostfachContextValue>(
    () => ({
      userId,
      isGuest,
      items,
      unreadCount: countUnread(items),
      actionableCount: countActionable(items),
      loading,
      syncStatus,
      mutationPending,
      available,
      refresh,
      markRead,
      respondFriend,
      respondBattle,
      openBattle,
      remove,
    }),
    [
      available,
      userId,
      isGuest,
      items,
      loading,
      syncStatus,
      mutationPending,
      markRead,
      openBattle,
      refresh,
      remove,
      respondBattle,
      respondFriend,
    ],
  );

  const closePopup = useCallback(
    (later: boolean) => {
      const current = popup;
      setPopup(null);
      if (current && later) void markRead([current.id]);
    },
    [markRead, popup],
  );

  // Show the next unseen invitation after the current popup closed.
  useEffect(() => {
    if (popup) return;
    const next = items.find(
      (item) =>
        item.kind === "battle_invitation" &&
        isActionable(item) &&
        !item.readAt &&
        !popupSeen.current.has(item.id),
    );
    if (next) {
      popupSeen.current.add(next.id);
      setPopup(next);
    }
  }, [items, popup]);

  // Drop the popup when the invitation was answered elsewhere or ran out while it was held back.
  useEffect(() => {
    if (!popup) return;
    const latest = items.find((item) => item.id === popup.id) ?? popup;
    if (!isActionable(latest)) setPopup(null);
  }, [heldBack, items, popup]);

  return (
    <PostfachContext.Provider value={value}>
      {children}
      <BattleInvitationPopup
        item={heldBack ? null : popup}
        onAnswer={async (accept) => {
          if (!popup) return "";
          const item = popup;
          const message = await respondBattle(item, accept);
          setPopup(null);
          return message;
        }}
        onLater={() => closePopup(true)}
      />
    </PostfachContext.Provider>
  );
}
