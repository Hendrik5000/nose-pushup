import { chatRowSummary } from "@/lib/alo-ui";
import { RoomTools } from "@/components/alo/RoomTools";
import { ALO_REMOTE_EVENT, cloudEnabled } from "@/lib/alo-store";
import { getSyncState } from "@/lib/alo-sync";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  ChevronDown,
  MessageCircle,
  MessageCirclePlus,
  Pin,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import "@/components/chat/nexus-chat.css";
import { NexusChatInfo } from "@/components/chat/NexusChatInfo";
import { NexusComposer } from "@/components/chat/NexusComposer";
import { NexusInboxRow } from "@/components/chat/NexusInboxRow";
import { NexusMessageMenu } from "@/components/chat/NexusMessageMenu";
import { NexusMessageRow, type NexusMenuAnchor } from "@/components/chat/NexusMessageRow";
import { NexusMediaInventory } from "@/components/chat/NexusMediaInventory";
import { MiraNexusPanel } from "@/components/chat/MiraNexusPanel";
import { PostfachBell } from "@/components/postfach/PostfachBell";
import {
  AloPageSidebarTrigger,
  useAloPageSidebarCommands,
  type AloPageSidebarCommands,
} from "@/components/alo/AloPageSidebar";
import { CallButtons, FriendDmPicker, ImageLightbox } from "@/components/chat/NexusFriendFeatures";
import { BackendNotReadyError } from "@/lib/friends/rpc";
import {
  loadCloudDms,
  loadDisplayNames,
  prepareChatImage,
  removeChatImage,
  signChatImages,
  uploadChatImage,
  type UploadedChatImage,
} from "@/lib/nexus-cloud";
import { supabase } from "@/integrations/supabase/client";
import { notifyNexusMessage } from "@/lib/nexus-notifications.functions";
import {
  createNexusNotificationPayload,
  shouldAnnounceNexusMessage,
  type NexusNotificationMessage,
} from "@/lib/nexus-notifications";
import {
  createChatRoom,
  deleteChatMessage,
  detectChatMode,
  editChatMessage,
  loadMessages,
  loadDmPreview,
  loadRoomPreview,
  loadRoomsForUser,
  postMessage,
  reactToMessage,
  type ChatMode,
  type LocalDm,
  type LocalMessage,
  type LocalRoom,
  getOrCreateLocalDm,
  loadChatStore,
} from "@/lib/chat-backend";
import { formatTime, initials } from "@/components/chat/types";
import {
  countUnread,
  exportMessagesMarkdown,
  getDraft,
  loadChatPrefs,
  markRead,
  saveDraft,
  toggleFavoriteRoom,
  toggleMute,
  togglePinMessage,
  type ChatPrefs,
} from "@/lib/chat-extras";
import { validateNexusHandoffTarget } from "@/lib/mira-nexus-draft";
import { useServerFn } from "@tanstack/react-start";
import { superAiChat } from "@/lib/super-ai.functions";
import { classifyTask, loadProviders, selectProvider, toPayload } from "@/lib/ai-providers";
import {
  MIRA_REPLY_DRAFT_SYSTEM,
  buildNexusReplyDraftHistory,
  buildNexusReplyDraftPrompt,
  cleanReplyDraftText,
} from "@/lib/mira-nexus-reply-draft";
import { recordMiraUsage } from "@/lib/mira-usage";

import {
  groupNexusDays,
  groupNexusReactions,
  nexusHue,
  trackNexusArrivals,
  type NexusArrivals,
  type NexusReactionGroup,
} from "@/lib/nexus-bubbles";
import { NEXUS_SEARCH_LIMIT, searchNexusMessages } from "@/lib/nexus-message-search";
import { nexusNearLatest, scrollNexusLatest, scrollNexusMessage } from "@/lib/nexus-scroll";
import { NexusMessageEditor } from "@/components/chat/NexusMessageEditor";
import {
  canApplyNexusConversation,
  nexusDayLabel,
  nexusDayName,
  sameNexusConversation,
  visibleNexusConversation,
  type NexusConversationBatch,
} from "@/lib/nexus-conversation-view";

type Target = { kind: "room" | "dm"; id: string };

const NO_REACTIONS: NexusReactionGroup[] = [];
const PRESS_HINT_KEY = "alo-nexus-press-hint:v1";

function chatScrollBehavior(): ScrollBehavior {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? "instant" : "smooth";
}

export function LocalChatShell({ initialDmId }: { initialDmId?: string } = {}) {
  const sendMira = useServerFn(superAiChat);
  const [userId, setUserId] = useState<string | null>(null);
  const [myName, setMyName] = useState("Du");
  const [mode, setMode] = useState<ChatMode>("local");
  const [rooms, setRooms] = useState<LocalRoom[]>([]);
  const [roomsReady, setRoomsReady] = useState(false);
  const [roomLoadError, setRoomLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [dmBatch, setDmBatch] = useState<{ owner: string; entries: LocalDm[] } | null>(null);
  const dms = useMemo(() => (dmBatch?.owner === userId ? dmBatch.entries : []), [dmBatch, userId]);
  const [dmPreviews, setDmPreviews] = useState<{
    owner: string;
    entries: Record<string, Awaited<ReturnType<typeof loadDmPreview>>>;
  } | null>(null);
  const [active, setActive] = useState<Target | null>(null);
  const [conversationBatch, setConversationBatch] = useState<NexusConversationBatch | null>(null);
  const [conversationUnavailable, setConversationUnavailable] = useState<{
    owner: string;
    target: Target;
  } | null>(null);
  const conversationReady =
    conversationBatch !== null &&
    conversationBatch.owner === userId &&
    sameNexusConversation(conversationBatch.target, active);
  const conversationFailed =
    conversationUnavailable !== null &&
    conversationUnavailable.owner === userId &&
    sameNexusConversation(conversationUnavailable.target, active);

  const { messages, reactions } = useMemo(
    () => visibleNexusConversation(conversationBatch, userId, active),
    [conversationBatch, userId, active],
  );
  const [replySelection, setReplyTo] = useState<LocalMessage | null>(null);
  const replyTo = messages.find((message) => message.id === replySelection?.id) ?? null;
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<{
    message: LocalMessage;
    owner: string;
    target: Target;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const [mobileListOpen, setMobileListOpen] = useState(true);
  const [previews, setPreviews] = useState<
    Record<string, Awaited<ReturnType<typeof loadRoomPreview>>>
  >({});
  const mobileListOpenRef = useRef(mobileListOpen);
  mobileListOpenRef.current = mobileListOpen;
  const [roomQuery, setRoomQuery] = useState("");
  const [roomFilter, setRoomFilter] = useState<"all" | "favorites" | "dms">("all");
  const [newRoomOpen, setNewRoomOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [dmName, setDmName] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [lightbox, setLightbox] = useState<{
    url: string;
    name: string;
    origin: HTMLButtonElement;
    owner: string;
    target: Target;
    messageId: string;
    attachmentPath: string;
  } | null>(null);
  const visibleLightbox =
    lightbox &&
    lightbox.owner === userId &&
    sameNexusConversation(lightbox.target, active) &&
    messages.some(
      (message) =>
        message.id === lightbox.messageId && message.attachment_url === lightbox.attachmentPath,
    )
      ? lightbox
      : null;
  const [uploading, setUploading] = useState(false);
  const [prefs, setPrefs] = useState<ChatPrefs | null>(null);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [mediaScope, setMediaScope] = useState("");
  const [deletingMessage, setDeletingMessage] = useState<{ scope: string; id: string } | null>(
    null,
  );
  const deletionRef = useRef<{ scope: string; id: string } | null>(null);
  const [listening, setListening] = useState(false);
  const [dmPickerOpen, setDmPickerOpen] = useState(false);
  const [miraOpen, setMiraOpen] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [todayReps, setTodayReps] = useState(0);
  const [, refreshSyncLabel] = useState(0);
  const messageListRef = useRef<HTMLDivElement>(null);
  const followsLatest = useRef(true);
  const lastScrollScope = useRef("");
  const [awayFromLatest, setAwayFromLatest] = useState(false);
  const scrollScope = userId && active ? JSON.stringify([userId, active.kind, active.id]) : "";
  const latestMessageId = messages.at(-1)?.id;
  const mediaOpen = !!scrollScope && mediaScope === scrollScope && conversationReady && !searchOpen;

  function jumpToLatest() {
    followsLatest.current = true;
    setAwayFromLatest(false);
    if (messageListRef.current) scrollNexusLatest(messageListRef.current);
  }

  const [infoOpen, setInfoOpen] = useState(false);
  const [menu, setMenu] = useState<{
    scope: string;
    message: LocalMessage;
    anchor: NexusMenuAnchor;
  } | null>(null);
  const [showPressHint, setShowPressHint] = useState(false);
  const newChatRef = useRef<HTMLButtonElement>(null);
  const arrivals = useRef<NexusArrivals>({ scope: "", known: null, fresh: new Set() });
  arrivals.current = trackNexusArrivals(
    arrivals.current,
    scrollScope,
    conversationReady ? messages.map((message) => message.id) : null,
  );
  const days = useMemo(() => groupNexusDays(messages), [messages]);
  const reactionGroups = useMemo(
    () =>
      new Map(
        messages.map((message) => [message.id, groupNexusReactions(reactions, message.id, userId)]),
      ),
    [messages, reactions, userId],
  );

  useEffect(() => {
    // Touch has no visible menu button, so the gesture is explained exactly once.
    try {
      setShowPressHint(
        window.matchMedia("(pointer: coarse)").matches && !localStorage.getItem(PRESS_HINT_KEY),
      );
    } catch {
      setShowPressHint(false);
    }
  }, []);
  const dismissPressHint = useCallback(() => {
    setShowPressHint(false);
    try {
      localStorage.setItem(PRESS_HINT_KEY, "1");
    } catch {
      /* The hint may return next time. */
    }
  }, []);

  function scrollToMessage(id: string) {
    const message = document.getElementById(`msg-${id}`);
    const pane = messageListRef.current;
    if (!pane || !message || !pane.contains(message)) return;
    followsLatest.current = false;
    message.focus({ preventScroll: true });
    scrollNexusMessage(pane, message, chatScrollBehavior());
  }
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const sendingRef = useRef(false);
  const replyToRef = useRef(replyTo);
  replyToRef.current = replyTo;
  const newRoomDialogRef = useRef<HTMLDivElement>(null);
  const newRoomInputRef = useRef<HTMLInputElement>(null);
  const newRoomTriggerRef = useRef<HTMLButtonElement>(null);
  const ownerRef = useRef<string | null>(null);
  ownerRef.current = userId;
  const messageRequest = useRef(0);
  const activeRef = useRef<Target | null>(null);
  activeRef.current = active;
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const flash = useCallback((t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(null), 2200);
  }, []);

  const resolveCloudExtras = useCallback(async (uid: string, msgs: LocalMessage[]) => {
    const unknownAuthors = Array.from(
      new Set(
        msgs
          .map((m) => m.user_id)
          .filter((id) => id !== uid && id !== "system" && /^[0-9a-f-]{36}$/i.test(id)),
      ),
    );
    if (unknownAuthors.length > 0) {
      const resolved = await loadDisplayNames(unknownAuthors);
      if (resolved.size > 0)
        setNames((previous) => ({ ...previous, ...Object.fromEntries(resolved) }));
    }
    const paths = msgs.flatMap((m) => (m.attachment_url ? [m.attachment_url] : []));
    if (paths.length > 0) {
      const signed = await signChatImages(paths);
      if (signed.size > 0)
        setImageUrls((previous) => ({ ...previous, ...Object.fromEntries(signed) }));
    }
  }, []);

  const refresh = useCallback(
    async (uid: string, target: Target | null) => {
      const roomList = await loadRoomsForUser(uid);
      setRooms(roomList);
      setRoomsReady(true);
      setPrefs(loadChatPrefs(uid));

      if (mode === "local" || (await detectChatMode()) === "local") {
        const store = loadChatStore(uid);
        if (ownerRef.current === uid) setDmBatch({ owner: uid, entries: store.dms });
      } else {
        try {
          const cloudDms = await loadCloudDms();
          if (ownerRef.current === uid) setDmBatch({ owner: uid, entries: cloudDms });
        } catch (error) {
          if (!(error instanceof BackendNotReadyError) && ownerRef.current === uid)
            setDmBatch({ owner: uid, entries: [] });
        }
      }

      const t =
        target ??
        activeRef.current ??
        (roomList[0] ? ({ kind: "room", id: roomList[0].id } as Target) : null);
      if (!target && t && !activeRef.current) {
        setActive(t);
        return; // the active-conversation effect loads this target
      }
      if (!t) {
        if (!activeRef.current) setConversationBatch(null);
        return;
      }
      if (!sameNexusConversation(t, activeRef.current) || ownerRef.current !== uid) return;
      const request = ++messageRequest.current;
      setConversationUnavailable(null);
      const {
        messages: msgs,
        reactions: reacts,
        available,
      } = await loadMessages(uid, t).catch(() => ({
        messages: [],
        reactions: [],
        available: false,
      }));
      if (
        !canApplyNexusConversation(
          request,
          messageRequest.current,
          uid,
          ownerRef.current,
          t,
          activeRef.current,
        )
      )
        return;
      if (!available) {
        setConversationUnavailable({ owner: uid, target: t });
        setConversationBatch(null);
        setToast("Nachrichten nicht verfügbar. Der Ungelesen-Status bleibt unverändert.");
        return;
      }
      const batch = { owner: uid, target: t, messages: msgs, reactions: reacts };
      const current = visibleNexusConversation(batch, uid, t);
      setConversationBatch({ ...batch, ...current });
      void resolveCloudExtras(uid, current.messages);
      const viewingConversation =
        window.matchMedia("(min-width: 768px)").matches || !mobileListOpenRef.current;
      if (viewingConversation)
        setPrefs(
          markRead(uid, t.kind, t.id, current.messages[current.messages.length - 1]?.created_at),
        );
    },
    [mode, resolveCloudExtras],
  );

  useEffect(() => {
    (async () => {
      const m = await detectChatMode();
      setMode(m);
      const { data } = await supabase.auth.getUser();
      const u = data.user;
      if (!u) {
        setRoomLoadError(true);
        return;
      }
      ownerRef.current = u.id;
      setUserId(u.id);
      setPrefs(loadChatPrefs(u.id));
      // Profile and fitness requests must not block local conversations.
      void refresh(u.id, null).catch(() => setRoomLoadError(true));
      const today = new Date().toISOString().slice(0, 10);
      const [{ data: p }, { data: ds }] = await Promise.all([
        supabase.from("profiles").select("display_name").eq("id", u.id).maybeSingle(),
        supabase
          .from("daily_stats")
          .select("total_reps")
          .eq("user_id", u.id)
          .eq("day", today)
          .maybeSingle(),
      ]);
      setMyName(
        (p?.display_name as string | null) ||
          (u.user_metadata?.display_name as string | undefined) ||
          (u.is_anonymous ? "Gast" : u.email?.split("@")[0]) ||
          "Du",
      );
      setTodayReps(ds?.total_reps ?? 0);
    })().catch(() => setRoomLoadError(true));
  }, [refresh, retry]);

  const openedInitialDm = useRef<string | null>(null);
  useEffect(() => {
    if (!initialDmId || !userId || mode !== "supabase") return;
    if (openedInitialDm.current === initialDmId) return;
    if (!dms.some((dm) => dm.id === initialDmId)) return;
    openedInitialDm.current = initialDmId;
    setActive({ kind: "dm", id: initialDmId });
    setMiraOpen(false);
    setMobileListOpen(false);
  }, [initialDmId, userId, mode, dms]);

  useEffect(() => {
    if (!userId || !active) return;
    void refresh(userId, active);
    setReplyTo(null);
    setEditing(null);
    setLightbox(null);
    const savedDraft = getDraft(userId, active.kind, active.id);
    draftRef.current = savedDraft;
    setDraft(savedDraft);
    setSearch("");
    setSearchOpen(false);
    setMediaScope("");
  }, [userId, active?.kind, active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!mobileListOpen && userId && activeRef.current) void refresh(userId, activeRef.current);
  }, [mobileListOpen, userId, refresh]);

  useEffect(() => {
    if (!userId || mode !== "supabase") {
      setPreviews({});
      return;
    }
    let cancelled = false;
    let index = 0;
    const loadNext = async () => {
      while (!cancelled && index < rooms.length) {
        const room = rooms[index++];
        try {
          const preview = await loadRoomPreview(
            userId,
            room.id,
            prefs?.lastRead[`room:${room.id}`],
          );
          if (!cancelled) setPreviews((previous) => ({ ...previous, [room.id]: preview }));
        } catch {
          if (!cancelled)
            setPreviews((previous) => ({
              ...previous,
              [room.id]: { latest: null, unread: null, error: true },
            }));
        }
      }
    };
    void Promise.all(Array.from({ length: Math.min(4, rooms.length) }, loadNext));
    return () => {
      cancelled = true;
    };
  }, [userId, mode, rooms, prefs?.lastRead]);

  useEffect(() => {
    if (!userId || mode !== "supabase") {
      setDmPreviews(null);
      return;
    }
    let cancelled = false;
    let index = 0;
    const owner = userId;
    const applyPreview = (id: string, preview: Awaited<ReturnType<typeof loadDmPreview>>) => {
      if (cancelled || ownerRef.current !== owner) return;
      setDmPreviews((previous) => ({
        owner,
        entries: { ...(previous?.owner === owner ? previous.entries : {}), [id]: preview },
      }));
    };
    const loadNext = async () => {
      while (!cancelled && index < dms.length) {
        const dm = dms[index++];
        try {
          const preview = await loadDmPreview(owner, dm.id, prefs?.lastRead[`dm:${dm.id}`]);
          applyPreview(dm.id, preview);
        } catch {
          applyPreview(dm.id, { latest: null, unread: null, error: true });
        }
      }
    };
    void Promise.all(Array.from({ length: Math.min(4, dms.length) }, loadNext));
    return () => {
      cancelled = true;
    };
  }, [userId, mode, dms, prefs?.lastRead]);

  useEffect(() => {
    const pane = messageListRef.current;
    if (lastScrollScope.current !== scrollScope) {
      lastScrollScope.current = scrollScope;
      followsLatest.current = true;
      setAwayFromLatest(false);
    }
    if (pane && followsLatest.current) scrollNexusLatest(pane);
  }, [scrollScope, messages.length, latestMessageId, mobileListOpen, miraOpen]);

  useEffect(() => {
    const pane = messageListRef.current;
    if (!pane || typeof ResizeObserver === "undefined") return;
    const content = pane.firstElementChild;
    const observer = new ResizeObserver(() => {
      if (followsLatest.current) scrollNexusLatest(pane);
    });
    if (content) observer.observe(content);
    observer.observe(pane);
    return () => observer.disconnect();
  }, [scrollScope, mobileListOpen, miraOpen]);

  useEffect(() => {
    if (!newRoomOpen) return;
    newRoomInputRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setNewRoomOpen(false);
        newRoomTriggerRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = newRoomDialogRef.current;
      const focusable = dialog?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (
        event.shiftKey &&
        (document.activeElement === first || !dialog?.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || !dialog?.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [newRoomOpen]);

  useEffect(() => {
    if (mode !== "supabase" || !userId) return;
    const channel = supabase
      .channel("nose-chat-stream")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (event) => {
        const message = event.new as unknown as NexusNotificationMessage;
        const target = message.room_id
          ? { kind: "room" as const, id: message.room_id }
          : message.conversation_id
            ? { kind: "dm" as const, id: message.conversation_id }
            : null;
        const activeTarget = activeRef.current;
        const isTargetVisible =
          document.visibilityState === "visible" &&
          Boolean(
            activeTarget &&
            target &&
            activeTarget.kind === target.kind &&
            activeTarget.id === target.id,
          );
        const notification = createNexusNotificationPayload(message);
        if (
          notification &&
          document.visibilityState === "visible" &&
          shouldAnnounceNexusMessage({
            message,
            userId,
            mutedRoomIds: loadChatPrefs(userId).mutedRoomIds,
            isTargetVisible,
          })
        ) {
          setToast(notification.body);
          window.setTimeout(() => setToast(null), 2200);
        }
        const t = activeRef.current;
        if (t) void refresh(userId, t);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "message_reactions" }, () => {
        const t = activeRef.current;
        if (t) void refresh(userId, t);
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [mode, userId, refresh]);

  useEffect(() => {
    const refreshDraft = () => {
      const raw = window.sessionStorage.getItem("alo-open-nexus");
      if (raw && userId && roomsReady) {
        const validation = validateNexusHandoffTarget(
          raw,
          userId,
          rooms.map((candidate) => candidate.id),
        );
        if (validation.status === "valid") {
          const target = validation.target;
          setActive(target);
          setMiraOpen(false);
          setMobileListOpen(false);
          window.sessionStorage.removeItem("alo-open-nexus");
          if (target.messageId)
            setTimeout(() => {
              if (ownerRef.current !== userId || !sameNexusConversation(target, activeRef.current))
                return;
              const pane = messageListRef.current;
              const message = document.getElementById(`msg-${target.messageId}`);
              if (scrollNexusMessage(pane, message)) followsLatest.current = false;
            }, 700);
        } else {
          window.sessionStorage.removeItem("alo-open-nexus");
          if (validation.status === "account-changed")
            flash("Konto gewechselt. Der Nexus-Entwurf wurde nicht in dieses Konto übernommen.");
          else if (validation.status === "stale-target")
            flash("Der Nexus-Zielraum ist nicht mehr verfügbar. Bitte den Entwurf erneut prüfen.");
          else flash("Ungültige Nexus-Übergabe wurde verworfen.");
        }
      }
      const t = activeRef.current;
      if (userId && t) {
        const text = getDraft(userId, t.kind, t.id);
        draftRef.current = text;
        setDraft(text);
      }
      refreshSyncLabel((n) => n + 1);
    };
    refreshDraft();
    window.addEventListener(ALO_REMOTE_EVENT, refreshDraft);
    window.addEventListener("alo-sync-state", refreshDraft);
    return () => {
      window.removeEventListener(ALO_REMOTE_EVENT, refreshDraft);
      window.removeEventListener("alo-sync-state", refreshDraft);
    };
  }, [userId, rooms, roomsReady, flash]);

  const headerTitle = useMemo(() => {
    if (miraOpen) return "Mira · Assistentin";
    if (!active) return "Chat";
    if (active.kind === "room") return rooms.find((r) => r.id === active.id)?.name ?? "Raum";
    return dms.find((d) => d.id === active.id)?.other_name ?? "DM";
  }, [active, rooms, dms, miraOpen]);

  const dmPeer = useMemo(() => {
    if (mode !== "supabase" || active?.kind !== "dm") return null;
    const dm = dms.find((d) => d.id === active.id);
    return dm && dm.other_id ? { id: dm.other_id, name: dm.other_name || "Freund" } : null;
  }, [mode, active, dms]);
  const callButtons =
    !miraOpen && active?.kind === "dm" && dmPeer ? (
      <CallButtons peer={dmPeer} conversationId={active.id} />
    ) : null;

  const sortedRooms = useMemo(() => {
    if (!prefs) return rooms;
    const fav = prefs.favoriteRoomIds;
    return [...rooms].sort((a, b) => {
      const af = fav.includes(a.id) ? 0 : 1;
      const bf = fav.includes(b.id) ? 0 : 1;
      if (af !== bf) return af - bf;
      return a.name.localeCompare(b.name);
    });
  }, [rooms, prefs]);

  const authorName = (message: LocalMessage) =>
    message.user_id === "system"
      ? "System"
      : message.user_id === userId
        ? myName
        : dms.find((dm) => dm.other_id === message.user_id)?.other_name ||
          names[message.user_id] ||
          "Mitglied";

  const headerDetail = (() => {
    if (!active) return "Tippe links auf ein Gespräch";
    if (mode === "local") return "Nur auf diesem Gerät gespeichert";
    if (active.kind === "dm") return "Tippe für Infos";
    // Only people who really wrote something in the loaded messages.
    const people = [
      ...new Set(
        messages
          .filter((message) => message.user_id !== "system")
          .map((message) =>
            message.user_id === userId ? "Du" : authorName(message).split(" ")[0],
          ),
      ),
    ];
    return people.length ? people.slice(0, 5).join(", ") : "Raum · Tippe für Infos";
  })();

  const openMessageMenu = useCallback(
    (message: LocalMessage, anchor: NexusMenuAnchor) => {
      dismissPressHint();
      setMenu({ scope: scrollScope, message, anchor });
    },
    [dismissPressHint, scrollScope],
  );
  const react = useCallback(
    (message: LocalMessage, emoji: string) => {
      if (!userId || !active) return;
      void reactToMessage(userId, message.id, emoji)
        .then(() => refresh(userId, active))
        .catch(() => flash("Reaktion nicht gespeichert."));
    },
    [active, flash, refresh, userId],
  );
  const openImage = useCallback(
    (message: LocalMessage, url: string, name: string, origin: HTMLButtonElement) => {
      if (userId && active && message.attachment_url)
        setLightbox({
          url,
          name,
          origin,
          owner: userId,
          target: active,
          messageId: message.id,
          attachmentPath: message.attachment_url,
        });
    },
    [active, userId],
  );
  const openQuoted = useCallback((id: string) => scrollToMessage(id), []);

  const copyMessage = async (message: LocalMessage) => {
    try {
      await navigator.clipboard.writeText(message.content);
      flash("Kopiert");
    } catch {
      flash("Kopieren fehlgeschlagen");
    }
  };

  const changeDraft = (value: string) => {
    draftRef.current = value;
    setDraft(value);
    if (!userId || !active) return;
    try {
      saveDraft(userId, active.kind, active.id, value);
    } catch {
      flash("Entwurf nicht gespeichert. Gerätespeicher prüfen.");
    }
  };

  const toggleSearch = () => {
    setMediaScope("");
    setSearchOpen((value) => !value);
  };

  const pinned = useMemo(() => {
    if (!prefs) return [];
    return messages.filter((m) => prefs.pinnedMessageIds.includes(m.id));
  }, [messages, prefs]);

  const messageSearch = useMemo(() => searchNexusMessages(messages, search), [messages, search]);
  const hits = messageSearch.hits;

  const confirmAndDeleteMessage = async (messageId: string) => {
    if (!userId || !active || !conversationReady || deletionRef.current || !scrollScope) return;
    if (ownerRef.current !== userId || !sameNexusConversation(activeRef.current, active)) return;
    const message = messages.find((candidate) => candidate.id === messageId);
    if (!message || message.user_id !== userId || message.user_id === "system") return;
    if (
      !window.confirm(
        `Diese Nachricht einschließlich Text ${mode === "supabase" ? "in der Cloud für alle Teilnehmer" : "auf diesem Gerät"} löschen?${message.attachment_url ? " Das eigene Bild kann dabei ebenfalls entfernt werden." : ""} Gespeicherte Kopien in Sammlungen bleiben erhalten.`,
      )
    )
      return;
    if (ownerRef.current !== userId || !sameNexusConversation(activeRef.current, active)) return;
    const ticket = { scope: scrollScope, id: message.id };
    deletionRef.current = ticket;
    setDeletingMessage(ticket);
    try {
      const deleted = await deleteChatMessage(userId, message.id, active, mode, message);
      if (ownerRef.current !== userId || !sameNexusConversation(activeRef.current, active)) return;
      if (!deleted) {
        flash("Löschen konnte nicht bestätigt werden.");
        return;
      }
      flash("Nachricht gelöscht.");
      await refresh(userId, active).catch(() => {
        if (ownerRef.current === userId && sameNexusConversation(activeRef.current, active))
          flash("Gelöscht. Die Ansicht konnte nicht aktualisiert werden.");
      });
    } catch {
      if (ownerRef.current === userId && sameNexusConversation(activeRef.current, active))
        flash("Löschen konnte nicht bestätigt werden.");
    } finally {
      if (deletionRef.current === ticket) {
        deletionRef.current = null;
        setDeletingMessage(null);
      }
    }
  };

  const onSend = async (text?: string, attachment?: UploadedChatImage) => {
    if (!userId || !active || sendingRef.current) return;
    const content = (text ?? draft).trim();
    if (!content && !attachment) return;
    const target = active;
    const submittedDraft = draft;
    const submittedReply = replyTo;
    sendingRef.current = true;
    setSending(true);
    try {
      let posted: LocalMessage | null;
      try {
        posted = await postMessage(userId, {
          roomId: target.kind === "room" ? target.id : null,
          conversationId: target.kind === "dm" ? target.id : null,
          content,
          replyToId: submittedReply?.id ?? null,
          attachment: attachment
            ? {
                path: attachment.path,
                type: attachment.type,
                name: attachment.name,
                size: attachment.size,
              }
            : null,
        });
      } catch {
        if (attachment) void removeChatImage(attachment.path);
        flash("Nicht gesendet. Entwurf und Antwort bleiben erhalten.");
        return;
      }
      if (!posted) {
        if (attachment) void removeChatImage(attachment.path);
        flash("Nicht gesendet. Entwurf und Antwort bleiben erhalten.");
        return;
      }
      if (mode === "supabase" && target.kind === "dm") {
        void notifyNexusMessage({ data: { messageId: posted.id } }).catch(() => undefined);
      }
      if (
        text === undefined &&
        activeRef.current?.kind === target.kind &&
        activeRef.current.id === target.id &&
        draftRef.current === submittedDraft
      ) {
        draftRef.current = "";
        setDraft("");
        saveDraft(userId, target.kind, target.id, "");
      }
      if (
        activeRef.current?.kind === target.kind &&
        activeRef.current.id === target.id &&
        replyToRef.current?.id === submittedReply?.id
      ) {
        setReplyTo(null);
      }
      if (activeRef.current?.kind === target.kind && activeRef.current.id === target.id) {
        try {
          await refresh(userId, target);
        } catch {
          flash("Nachricht gesendet, aber der Chat konnte nicht aktualisiert werden.");
        }
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const onAttachImage = async (file: File) => {
    if (!userId || !active || mode !== "supabase" || sendingRef.current || uploading) return;
    setUploading(true);
    try {
      const prepared = await prepareChatImage(file);
      const uploaded = await uploadChatImage(userId, active, prepared);
      await onSend(undefined, uploaded);
    } catch (error) {
      flash(error instanceof Error ? error.message : "Das Bild konnte nicht gesendet werden.");
    } finally {
      setUploading(false);
    }
  };

  const onOpenFriendDm = async (conversationId: string) => {
    if (!userId) return;
    setActive({ kind: "dm", id: conversationId });
    setMiraOpen(false);
    setMobileListOpen(false);
    setDmPickerOpen(false);
    await refresh(userId, { kind: "dm", id: conversationId });
  };

  const onCreateRoom = async () => {
    if (!userId || !newRoomName.trim()) return;
    const room = await createChatRoom(userId, newRoomName);
    setNewRoomName("");
    setDmPickerOpen(false);
    setNewRoomOpen(false);
    if (room) {
      setActive({ kind: "room", id: room.id });
      setMiraOpen(false);
      setMobileListOpen(false);
      await refresh(userId, { kind: "room", id: room.id });
    }
  };

  const onStartDm = async () => {
    if (mode !== "local") return;
    if (!userId || !dmName.trim()) return;
    const otherId = `local-${dmName.trim().toLowerCase().replace(/\s+/g, "-")}`;
    const dm = getOrCreateLocalDm(userId, otherId, dmName.trim());
    setDmName("");
    setDmPickerOpen(false);
    setActive({ kind: "dm", id: dm.id });
    setMiraOpen(false);
    setMobileListOpen(false);
    await refresh(userId, { kind: "dm", id: dm.id });
  };

  const toggleVoice = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      flash("Spracheingabe nicht unterstützt");
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new SR();
    rec.lang = "de-DE";
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const t = ev.results?.[0]?.[0]?.transcript ?? "";
      if (t) setDraft((d) => (d ? `${d} ${t}` : t));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const askMiraDraft = async () => {
    if (!userId || !active || draftBusy) return;
    const transcript = buildNexusReplyDraftHistory(
      messages.map((m) => ({
        author:
          m.user_id === userId
            ? myName
            : m.user_id === "system"
              ? "System"
              : dms.find((d) => d.other_id === m.user_id)?.other_name ||
                names[m.user_id] ||
                "Mitglied",
        own: m.user_id === userId,
        content: m.content,
      })),
    );
    if (!transcript) {
      flash("Noch keine Nachrichten anderer, auf die Mira entwerfen könnte.");
      return;
    }
    const task = classifyTask("Antwortentwurf verfassen");
    const selection = selectProvider(loadProviders(userId), task);
    if (!selection.provider) {
      flash("Kein aktiver KI-Anbieter. Hinterlege einen Schlüssel in Mira.");
      return;
    }
    setDraftBusy(true);
    try {
      const res = await sendMira({
        data: {
          messages: [
            {
              role: "user" as const,
              content: buildNexusReplyDraftPrompt(headerTitle, myName, transcript),
            },
          ],
          provider: toPayload(selection.provider),
          task,
          systemExtra: MIRA_REPLY_DRAFT_SYSTEM,
        },
      });
      recordMiraUsage({ userId, provider: res.provider, model: res.model, ok: true });
      const text = cleanReplyDraftText(res.reply);
      if (!text) {
        flash("Mira hat keinen verwertbaren Entwurf geliefert.");
        return;
      }
      const next = draftRef.current ? draftRef.current + "\n" + text : text;
      draftRef.current = next;
      setDraft(next);
      saveDraft(userId, active.kind, active.id, next);
      flash("Entwurf von Mira eingefügt. Bitte prüfen und selbst senden.");
    } catch {
      flash("Mira konnte gerade keinen Entwurf erstellen.");
    } finally {
      setDraftBusy(false);
    }
  };

  const exportActive = useCallback(async () => {
    if (!active || miraOpen) return;
    const md = exportMessagesMarkdown(headerTitle, messages, (uid) =>
      uid === userId
        ? myName
        : uid === "system"
          ? "System"
          : dms.find((d) => d.other_id === uid)?.other_name || "Mitglied",
    );
    try {
      await navigator.clipboard.writeText(md);
      flash("Chat als Markdown kopiert");
    } catch {
      flash("Kopieren fehlgeschlagen");
    }
  }, [active, dms, flash, headerTitle, messages, miraOpen, myName, userId]);

  const sidebarCommands = useMemo<AloPageSidebarCommands>(
    () => ({
      "nexus-open-list": () => {
        setMediaScope("");
        setSearchOpen(false);
        setMobileListOpen(true);
      },
      "nexus-new-room": () => {
        setMediaScope("");
        setSearchOpen(false);
        newRoomTriggerRef.current = document.querySelector<HTMLButtonElement>(
          '[data-alo-sidebar-action="nexus-new-room"]',
        );
        setNewRoomOpen(true);
      },
      "nexus-new-dm": () => {
        setMediaScope("");
        setSearchOpen(false);
        setDmPickerOpen(true);
        setMobileListOpen(true);
      },
      "nexus-open-search": () => {
        setMediaScope("");
        if (miraOpen || !active) {
          setSearchOpen(false);
          setMobileListOpen(true);
          return;
        }
        setSearchOpen(true);
        setMobileListOpen(false);
      },
      "nexus-export-current": () => void exportActive(),
    }),
    [active, exportActive, miraOpen],
  );
  const activeSidebarItem = newRoomOpen
    ? "nexus-new-room"
    : dmPickerOpen
      ? "nexus-new-dm"
      : searchOpen
        ? "nexus-open-search"
        : "nexus-open-list";
  useAloPageSidebarCommands(sidebarCommands, activeSidebarItem);

  const modeLabel = mode === "supabase" ? "Online · Cloud" : "Lokal · Gerät";

  const visibleRooms = sortedRooms.filter(
    (room) =>
      roomFilter !== "dms" &&
      (roomFilter !== "favorites" || prefs?.favoriteRoomIds.includes(room.id)) &&
      room.name.toLocaleLowerCase("de-DE").includes(roomQuery.toLocaleLowerCase("de-DE")),
  );
  const visibleDms = dms.filter(
    (dm) =>
      roomFilter !== "favorites" &&
      dm.other_name.toLocaleLowerCase("de-DE").includes(roomQuery.toLocaleLowerCase("de-DE")),
  );

  const dmComposer = (
    <form
      className="nx-dm-create"
      onSubmit={(event) => {
        event.preventDefault();
        void onStartDm();
      }}
    >
      <input
        value={dmName}
        onChange={(e) => setDmName(e.target.value)}
        placeholder="Name …"
        aria-label="Name für Direktnachricht"
      />
      <button type="submit" className="nx-primary" disabled={!dmName.trim()}>
        Starten
      </button>
    </form>
  );

  const openRoom = (id: string) => {
    setActive({ kind: "room", id });
    setMiraOpen(false);
    setDmPickerOpen(false);
    setMobileListOpen(false);
  };

  const sidebar = (
    <div className="nx-inbox">
      <header className="nx-inbox-head">
        <AloPageSidebarTrigger className="community-roomlist-toggle md:hidden" />
        <div>
          <h1>{mode === "local" ? "Lokale Chats" : "Chats"}</h1>
          <p>
            Nexus · {modeLabel}
            {mode === "local" && " · Kein Versand an andere Geräte."}
          </p>
        </div>
        {mode === "supabase" && <PostfachBell className="nx-icon relative" />}
        <button
          ref={newChatRef}
          type="button"
          className="nx-icon nx-icon-strong"
          aria-label="Neuen Chat starten"
          aria-haspopup="dialog"
          onClick={() => setDmPickerOpen(true)}
        >
          <MessageCirclePlus aria-hidden="true" />
        </button>
      </header>

      <div className="nx-inbox-tools">
        <label className="nx-search">
          <Search aria-hidden="true" />
          <input
            value={roomQuery}
            onChange={(event) => setRoomQuery(event.target.value)}
            placeholder="Chats durchsuchen"
            aria-label="Nexus Chats durchsuchen"
          />
        </label>
        <div className="nx-filters" role="group" aria-label="Nexus Chats filtern">
          {(
            [
              ["all", "Alle"],
              ["favorites", "Favoriten"],
              ["dms", "Direkt"],
            ] as const
          ).map(([filter, label]) => (
            <button
              key={filter}
              type="button"
              aria-pressed={roomFilter === filter}
              onClick={() => setRoomFilter(filter)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="community-list-scroll nx-list">
        {!visibleRooms.length && !visibleDms.length && (roomQuery || roomFilter !== "all") && (
          <div className="nx-none" role="status">
            {roomQuery
              ? "Keine passenden Chats"
              : roomFilter === "favorites"
                ? "Noch keine Favoriten. Halte einen Raum gedrückt, um ihn zu merken."
                : "Noch keine Direktnachrichten"}
            <button
              type="button"
              onClick={() => {
                setRoomQuery("");
                setRoomFilter("all");
              }}
            >
              Alle Chats anzeigen
            </button>
          </div>
        )}
        {roomFilter === "all" && !roomQuery && (
          <NexusInboxRow
            id="mira"
            title="Mira"
            label="Mira in Nexus öffnen"
            preview="Assistentin, direkt hier fragen"
            avatar={<Sparkles aria-hidden="true" />}
            tone="mira"
            current={miraOpen}
            onOpen={() => {
              setMiraOpen(true);
              setSearchOpen(false);
              setMobileListOpen(false);
            }}
          />
        )}
        {roomFilter !== "dms" && (visibleRooms.length > 0 || !roomsReady || !rooms.length) && (
          <h2>{mode === "local" ? "Lokale Räume" : "Räume"}</h2>
        )}
        {!roomsReady &&
          (roomLoadError ? (
            <div role="alert" className="nx-none">
              Räume konnten nicht geladen werden.
              <button
                type="button"
                onClick={() => {
                  setRoomLoadError(false);
                  setRetry((n) => n + 1);
                }}
              >
                Erneut versuchen
              </button>
            </div>
          ) : (
            <div role="status" className="nx-skeletons">
              <span className="sr-only">Räume werden geladen …</span>
              <i />
              <i />
              <i />
            </div>
          ))}
        {roomsReady && !rooms.length && (
          <p className="nx-none">Noch keine Räume. Über das Plus oben erstellst du den ersten.</p>
        )}
        {visibleRooms.map((r) => {
          const muted = !!prefs?.mutedRoomIds.includes(r.id);
          const fav = !!prefs?.favoriteRoomIds.includes(r.id);
          const storeMsgs =
            userId && mode === "local"
              ? loadChatStore(userId).messages.filter((m) => m.room_id === r.id)
              : [];
          const summary =
            mode === "local"
              ? chatRowSummary(storeMsgs, userId ?? "", prefs?.lastRead[`room:${r.id}`])
              : previews[r.id];
          const unread = summary?.unread;
          const unknownUnread = mode === "supabase" && (!summary || summary.unread === null);
          const latest = summary?.latest;
          const previewText = latest
            ? latest.content.trim() || "Anhang"
            : mode === "supabase" && (!summary || ("error" in summary && summary.error))
              ? !summary
                ? "Vorschau wird geladen"
                : "Vorschau nicht verfügbar"
              : "Noch keine Nachrichten · Raum öffnen";
          return (
            <NexusInboxRow
              key={r.id}
              id={r.id}
              title={r.name}
              preview={previewText}
              sender={latest && latest.user_id === userId ? "Du" : names[latest?.user_id ?? ""]}
              time={latest?.created_at}
              unread={mobileListOpen || active?.id !== r.id ? unread : 0}
              unknown={unknownUnread ? (summary ? "failed" : "loading") : undefined}
              favorite={fav}
              muted={muted}
              current={!miraOpen && active?.kind === "room" && active.id === r.id}
              onOpen={() => openRoom(r.id)}
              onFavorite={userId ? () => setPrefs(toggleFavoriteRoom(userId, r.id)) : undefined}
              onMute={userId ? () => setPrefs(toggleMute(userId, r.id)) : undefined}
            />
          );
        })}

        {roomFilter !== "favorites" && (visibleDms.length > 0 || !roomQuery) && (
          <h2>Direktnachrichten</h2>
        )}
        {dms.length === 0 && !roomQuery && roomFilter === "all" && (
          <p className="nx-none">
            Noch keine Direktnachrichten.
            <button type="button" onClick={() => setDmPickerOpen(true)}>
              Gespräch starten
            </button>
          </p>
        )}
        {visibleDms.map((d) => {
          const dmMessages =
            userId && mode === "local"
              ? loadChatStore(userId).messages.filter((m) => m.conversation_id === d.id)
              : [];
          const summary =
            mode === "local"
              ? chatRowSummary(dmMessages, userId ?? "", prefs?.lastRead[`dm:${d.id}`])
              : dmPreviews?.owner === userId
                ? dmPreviews.entries[d.id]
                : undefined;
          const latest = summary?.latest;
          const unread = summary?.unread;
          const previewText = latest
            ? latest.content.trim() || "Anhang"
            : mode === "supabase" && (!summary || ("error" in summary && summary.error))
              ? !summary
                ? "Vorschau wird geladen"
                : "Vorschau nicht verfügbar"
              : "Noch keine Nachrichten";
          return (
            <NexusInboxRow
              key={d.id}
              id={d.other_id}
              title={d.other_name}
              preview={previewText}
              sender={latest && latest.user_id === userId ? "Du" : undefined}
              time={latest?.created_at}
              unread={unread}
              unknown={
                mode === "supabase" && (!summary || unread === null)
                  ? summary
                    ? "failed"
                    : "loading"
                  : undefined
              }
              current={!miraOpen && active?.kind === "dm" && active.id === d.id}
              onOpen={() => {
                setActive({ kind: "dm", id: d.id });
                setMiraOpen(false);
                setDmPickerOpen(false);
                setMobileListOpen(false);
              }}
            />
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      className={`app-chat-shell sport-chat-app alo-tablet-nexus nx-app flex overflow-hidden bg-background ${mobileListOpen ? "community-show-list" : "community-show-conversation"}`}
    >
      <aside
        id="nexus-mobile-chat-list"
        aria-label="Chats und Räume"
        className="community-mobile-list w-72 shrink-0 border-r border-border"
      >
        {sidebar}
      </aside>

      <section className="community-conversation flex min-w-0 flex-1 flex-col">
        <header className="nx-head">
          <button
            type="button"
            className="community-back nx-icon"
            onClick={() => setMobileListOpen(true)}
            aria-label="Zur Chatliste"
            aria-controls="nexus-mobile-chat-list"
            aria-expanded={mobileListOpen}
          >
            <ArrowLeft aria-hidden="true" />
          </button>
          <h1 title={headerTitle}>
            {miraOpen ? (
              <span className="nx-head-title">
                <span className="nx-avatar" data-tone="mira" aria-hidden="true">
                  <Sparkles />
                </span>
                <span>
                  <strong>Mira</strong>
                  <small>Assistentin</small>
                </span>
              </span>
            ) : (
              <button
                type="button"
                className="nx-head-title"
                disabled={!active}
                aria-haspopup="dialog"
                aria-label={`${headerTitle}: Chat-Info öffnen`}
                onClick={() => setInfoOpen(true)}
              >
                <span
                  className="nx-avatar"
                  aria-hidden="true"
                  style={{ "--nx-hue": nexusHue(dmPeer?.id ?? active?.id ?? "") } as CSSProperties}
                >
                  {initials(headerTitle)}
                </span>
                <span>
                  <strong>{headerTitle}</strong>
                  <small>{headerDetail}</small>
                </span>
              </button>
            )}
          </h1>
          <div className="nx-head-tools" role="group" aria-label="Chat-Werkzeuge">
            {callButtons}
            {!miraOpen && active && (
              <button
                type="button"
                className="nx-icon"
                aria-label="Suche"
                aria-pressed={searchOpen}
                onClick={toggleSearch}
              >
                <Search aria-hidden="true" />
              </button>
            )}
          </div>
        </header>
        {miraOpen && userId ? (
          <MiraNexusPanel userId={userId} onBack={() => setMiraOpen(false)} />
        ) : (
          <>
            {mediaOpen && userId && active && (
              <NexusMediaInventory
                key={scrollScope}
                messages={messages}
                owner={userId}
                target={active}
                chatTitle={headerTitle}
                cloud={mode === "supabase"}
                onClose={() => setMediaScope("")}
                deletingId={deletingMessage?.scope === scrollScope ? deletingMessage.id : null}
                deletionBusy={!!deletingMessage}
                onDeleteMessage={(id) => void confirmAndDeleteMessage(id)}
                onOpenMessage={(id) => {
                  if (
                    ownerRef.current === userId &&
                    sameNexusConversation(activeRef.current, active) &&
                    messages.some((message) => message.id === id)
                  )
                    scrollToMessage(id);
                }}
              />
            )}
            {searchOpen && (
              <div className="nx-find">
                <input
                  autoFocus
                  value={search}
                  maxLength={NEXUS_SEARCH_LIMIT}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Nachrichten durchsuchen…"
                  aria-label="Nachrichten durchsuchen"
                />
                <p>
                  Suche in den geladenen Nachrichten dieses Gesprächs. Mehrere Wörter sind möglich.
                </p>
                {search.trim() && (
                  <p role="status">
                    {messageSearch.total} Treffer
                    {messageSearch.total > hits.length ? ` · letzte ${hits.length} angezeigt` : ""}
                  </p>
                )}
                {search.trim() && (
                  <ul>
                    {hits.length === 0 && <li>Keine Treffer</li>}
                    {hits.map((h) => (
                      <li key={h.id}>
                        <button
                          type="button"
                          onClick={() => {
                            scrollToMessage(h.id);
                          }}
                        >
                          <span>
                            {nexusDayLabel(h.created_at)} · {formatTime(h.created_at)}
                          </span>
                          <strong>{h.excerpt}</strong>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {pinned.length > 0 && (
              <div className="nx-pins" role="group" aria-label="Angeheftete Nachrichten">
                {pinned.map((p) => (
                  <button key={p.id} type="button" onClick={() => scrollToMessage(p.id)}>
                    <Pin aria-hidden="true" />
                    <span>{p.content || p.attachment_name || "Anhang"}</span>
                  </button>
                ))}
              </div>
            )}

            <div
              ref={messageListRef}
              className="sport-chat-message-list nx-thread"
              onScroll={(event) => {
                const near = nexusNearLatest(event.currentTarget);
                followsLatest.current = near;
                setAwayFromLatest(!near);
              }}
              tabIndex={0}
              aria-label="Nachrichtenverlauf"
            >
              <div className="nx-thread-inner" data-room={active?.kind === "room" || undefined}>
                {!messages.length && (
                  <div className="nx-empty">
                    {active && !conversationReady && !conversationFailed ? (
                      <span className="nx-dots" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                    ) : (
                      <MessageCircle aria-hidden="true" />
                    )}
                    <h2>{active ? headerTitle : "Wähle einen Chat"}</h2>
                    <p role="status" aria-live="polite">
                      {!active
                        ? "Öffne einen Raum oder eine Direktnachricht."
                        : conversationFailed
                          ? "Nachrichten konnten nicht geladen werden."
                          : conversationReady
                            ? "Schreib die erste Nachricht."
                            : "Nachrichten werden geladen …"}
                    </p>
                    {active && conversationFailed && userId && (
                      <button type="button" onClick={() => void refresh(userId, active)}>
                        Erneut versuchen
                      </button>
                    )}
                  </div>
                )}
                {days.map((day) => (
                  // One section per day, so a sticky date leaves together with its day.
                  <section key={day.key} aria-label={nexusDayLabel(day.at)}>
                    <p className="nx-day" aria-hidden="true">
                      <span>{nexusDayName(day.at)}</span>
                    </p>
                    {day.bubbles.map(({ message: m, first, last }) => {
                      const reply = m.reply_to_id
                        ? messages.find((x) => x.id === m.reply_to_id)
                        : null;
                      return (
                        <NexusMessageRow
                          key={m.id}
                          message={m}
                          author={authorName(m)}
                          own={m.user_id === userId}
                          room={active?.kind === "room"}
                          first={first}
                          last={last}
                          fresh={arrivals.current.fresh.has(m.id)}
                          pinned={!!prefs?.pinnedMessageIds.includes(m.id)}
                          menuOpen={menu?.message.id === m.id}
                          reply={reply}
                          replyAuthor={reply ? authorName(reply) : ""}
                          imageUrl={m.attachment_url ? imageUrls[m.attachment_url] : undefined}
                          reactions={reactionGroups.get(m.id) ?? NO_REACTIONS}
                          onMenu={openMessageMenu}
                          onReply={setReplyTo}
                          onReact={react}
                          onOpenMessage={openQuoted}
                          onOpenImage={openImage}
                        />
                      );
                    })}
                  </section>
                ))}
              </div>
            </div>
            <div className="nx-latest">
              {awayFromLatest && (
                <button type="button" onClick={jumpToLatest} aria-label="Neueste Nachrichten">
                  <ChevronDown aria-hidden="true" />
                </button>
              )}
            </div>
            {showPressHint && messages.length > 0 && !menu && (
              <p className="nx-hint" role="note">
                Nachricht halten für Aktionen, nach rechts ziehen zum Antworten
                <button type="button" onClick={dismissPressHint} aria-label="Hinweis schließen">
                  <X aria-hidden="true" />
                </button>
              </p>
            )}

            {editing &&
              editing.owner === userId &&
              sameNexusConversation(editing.target, active) && (
                <NexusMessageEditor
                  key={editing.message.id}
                  original={editing.message}
                  onClose={() => setEditing((current) => (current === editing ? null : current))}
                  onSave={async (original, text) => {
                    if (
                      ownerRef.current !== editing.owner ||
                      !sameNexusConversation(activeRef.current, editing.target)
                    )
                      return null;
                    const saved = await editChatMessage(editing.owner, original, text);
                    if (
                      saved &&
                      ownerRef.current === editing.owner &&
                      sameNexusConversation(activeRef.current, editing.target)
                    ) {
                      // Invalidate any read started before the confirmed update. Never create a missing row.
                      messageRequest.current += 1;
                      setConversationBatch((current) => {
                        if (
                          !current ||
                          current.owner !== editing.owner ||
                          !sameNexusConversation(current.target, editing.target)
                        )
                          return current;
                        return {
                          ...current,
                          messages: current.messages.map((row) =>
                            row.id === original.id &&
                            row.user_id === original.user_id &&
                            row.content === original.content &&
                            row.edited_at === original.edited_at
                              ? saved
                              : row,
                          ),
                        };
                      });
                      void refresh(editing.owner, editing.target).catch(() =>
                        flash("Bearbeitung gespeichert, Ansicht konnte nicht aktualisiert werden."),
                      );
                    }
                    return saved;
                  }}
                />
              )}

            <NexusComposer
              scope={scrollScope}
              active={!!active}
              draft={draft}
              sending={sending}
              uploading={uploading}
              listening={listening}
              draftBusy={draftBusy}
              imagesEnabled={mode === "supabase" && !!active}
              todayReps={todayReps}
              replyTo={replyTo ?? null}
              replyAuthor={replyTo ? authorName(replyTo) : ""}
              onDraft={changeDraft}
              onSend={(text) => void onSend(text)}
              onVoice={toggleVoice}
              onAskMira={() => void askMiraDraft()}
              onAttach={(file) => void onAttachImage(file)}
              onCancelReply={() => setReplyTo(null)}
            />
          </>
        )}
        <ImageLightbox image={visibleLightbox} onClose={() => setLightbox(null)} />
        {toast && (
          <div className="nx-toast" role="status">
            {toast}
          </div>
        )}
      </section>
      {menu && menu.scope === scrollScope && userId && (
        <NexusMessageMenu
          message={menu.message}
          anchor={menu.anchor}
          own={menu.message.user_id === userId}
          author={authorName(menu.message)}
          userId={userId}
          chatTitle={headerTitle}
          pinned={!!prefs?.pinnedMessageIds.includes(menu.message.id)}
          myReactions={(reactionGroups.get(menu.message.id) ?? NO_REACTIONS)
            .filter((group) => group.mine)
            .map((group) => group.emoji)}
          canEdit={menu.message.user_id === userId && !editing}
          canDelete={menu.message.user_id === userId && !deletingMessage}
          onClose={() => setMenu(null)}
          onReact={(emoji) => react(menu.message, emoji)}
          onReply={() => setReplyTo(menu.message)}
          onCopy={() => void copyMessage(menu.message)}
          onPin={() => setPrefs(togglePinMessage(userId, menu.message.id))}
          onEdit={() => {
            if (active) setEditing({ message: menu.message, owner: userId, target: active });
          }}
          onDelete={() => void confirmAndDeleteMessage(menu.message.id)}
        />
      )}
      {active && userId && !miraOpen && (
        <NexusChatInfo
          open={infoOpen}
          onOpenChange={setInfoOpen}
          id={dmPeer?.id ?? active.id}
          title={headerTitle}
          kindLabel={active.kind === "room" ? "Raum" : "Direktnachricht"}
          storage={mode === "supabase" ? "Cloud-Chat" : "Nur auf diesem Gerät"}
          draftStatus={cloudEnabled(userId) ? getSyncState().message : "nur auf diesem Gerät"}
          messageCount={messages.length}
          mediaReady={conversationReady}
          room={
            active.kind === "room"
              ? {
                  favorite: !!prefs?.favoriteRoomIds.includes(active.id),
                  muted: !!prefs?.mutedRoomIds.includes(active.id),
                  onFavorite: () => setPrefs(toggleFavoriteRoom(userId, active.id)),
                  onMute: () => setPrefs(toggleMute(userId, active.id)),
                }
              : undefined
          }
          onSearch={() => {
            setMediaScope("");
            setSearchOpen(true);
          }}
          onMedia={() => {
            setSearchOpen(false);
            setMediaScope(scrollScope);
          }}
          onExport={() => void exportActive()}
        >
          {active.kind === "room" && (
            <RoomTools
              key={active.id}
              userId={userId}
              roomId={active.id}
              roomName={headerTitle}
              mode={mode}
            />
          )}
        </NexusChatInfo>
      )}
      <Dialog.Root open={dmPickerOpen} onOpenChange={setDmPickerOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="nx-sheet-backdrop" />
          <Dialog.Content className="nx-sheet" aria-describedby={undefined}>
            <Dialog.Close className="nx-icon nx-sheet-close" aria-label="Schließen">
              <X aria-hidden="true" />
            </Dialog.Close>
            <Dialog.Title>Neuer Chat</Dialog.Title>
            <div className="nx-sheet-list">
              <button
                type="button"
                aria-label="Neuen Raum erstellen"
                onClick={() => {
                  newRoomTriggerRef.current = newChatRef.current;
                  setDmPickerOpen(false);
                  setNewRoomOpen(true);
                }}
              >
                <Users aria-hidden="true" /> Neuer Gruppenraum
              </button>
            </div>
            {mode === "local" ? (
              dmComposer
            ) : userId ? (
              <FriendDmPicker userId={userId} onOpen={(id) => void onOpenFriendDm(id)} />
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {newRoomOpen && (
        <div className="nx-sheet-backdrop nx-dialog-backdrop">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-room-title"
            ref={newRoomDialogRef}
            className="nx-dialog"
          >
            <h2 id="new-room-title">Neuer Raum</h2>
            <input
              autoFocus
              ref={newRoomInputRef}
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void onCreateRoom()}
              placeholder="Name"
              aria-label="Name des neuen Raums"
            />
            <div>
              <button
                type="button"
                onClick={() => {
                  setNewRoomOpen(false);
                  newRoomTriggerRef.current?.focus();
                }}
              >
                Abbrechen
              </button>
              <button
                type="button"
                className="nx-primary"
                disabled={!newRoomName.trim()}
                onClick={() => void onCreateRoom()}
              >
                Erstellen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type SpeechResultEvent = { results?: { [i: number]: { [j: number]: { transcript?: string } } } };

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((ev: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};
