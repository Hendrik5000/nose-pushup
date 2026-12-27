import { chatRowSummary } from "@/lib/alo-ui";
import { RoomTools } from "@/components/alo/RoomTools";
import { ContentActions } from "@/components/alo/ContentActions";
import { ALO_REMOTE_EVENT, cloudEnabled } from "@/lib/alo-store";
import { getSyncState } from "@/lib/alo-sync";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowLeft,
  House,
  HardDrive,
  MessageCircle,
  MoreVertical,
  Search,
  Sparkles,
  Users,
  Mic,
  MessageCirclePlus,
} from "lucide-react";
import { NexusConversationActions } from "@/components/chat/NexusConversationActions";
import { NexusMediaInventory } from "@/components/chat/NexusMediaInventory";
import { MiraNexusPanel } from "@/components/chat/MiraNexusPanel";
import { Link } from "@tanstack/react-router";
import { PostfachBell } from "@/components/postfach/PostfachBell";
import {
  AloPageSidebarTrigger,
  useAloPageSidebarCommands,
  type AloPageSidebarCommands,
} from "@/components/alo/AloPageSidebar";
import {
  AttachImageButton,
  CallButtons,
  FriendDmPicker,
  ImageLightbox,
  MessageImage,
} from "@/components/chat/NexusFriendFeatures";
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
import { QUICK_EMOJIS, formatTime, initials } from "@/components/chat/types";
import {
  countUnread,
  exportMessagesMarkdown,
  getDraft,
  loadChatPrefs,
  markRead,
  QUICK_REPLIES,
  saveDraft,
  toggleFavoriteRoom,
  toggleMute,
  togglePinMessage,
  workoutShareTemplate,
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

import { MessageLinkEmbeds } from "@/components/chat/MessageLinkEmbeds";
import { onlyNexusEmbedLinks } from "@/lib/nexus-video-embeds";
import { NEXUS_SEARCH_LIMIT, searchNexusMessages } from "@/lib/nexus-message-search";
import { nexusNearLatest, scrollNexusLatest, scrollNexusMessage } from "@/lib/nexus-scroll";
import { NexusReplyPreview } from "@/components/chat/NexusReplyPreview";
import { NexusMessageEditor } from "@/components/chat/NexusMessageEditor";
import {
  canApplyNexusConversation,
  nexusDayKey,
  nexusDayLabel,
  sameNexusConversation,
  visibleNexusConversation,
  type NexusConversationBatch,
} from "@/lib/nexus-conversation-view";

type Target = { kind: "room" | "dm"; id: string };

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
  const setMenuOpen = setMobileListOpen;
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
      <CallButtons peer={dmPeer} conversationId={active.id} compact />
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
    <div className="community-dm-create mb-2 flex gap-1">
      <input
        value={dmName}
        onChange={(e) => setDmName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && void onStartDm()}
        placeholder="Name…"
        aria-label="Name für Direktnachricht"
        className="min-w-0 flex-1 rounded-xl border border-border bg-background/60 px-2 py-1.5 text-xs outline-none focus:border-primary"
      />
      <button
        type="button"
        onClick={() => void onStartDm()}
        className="rounded-xl bg-primary px-2 py-1.5 text-xs font-semibold text-primary-foreground"
      >
        DM
      </button>
    </div>
  );

  const sidebar = (
    <div className="sport-chat-sidebar alo-nexus-inbox flex h-full flex-col">
      <div className="community-list-heading border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <AloPageSidebarTrigger className="community-roomlist-toggle md:hidden" />
          <span className="classic-only flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/20 text-xl">
            <Users aria-hidden="true" />
          </span>
          <div>
            <div className="text-sm font-bold">
              <span className="classic-only">Nexus Chat</span>
              <span className="sport-only">{mode === "local" ? "Lokale Chats" : "Chats"}</span>
            </div>
            <div className="classic-only text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              {modeLabel}
            </div>
          </div>
          {mode === "supabase" && (
            <span className="ml-auto">
              <PostfachBell className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground" />
            </span>
          )}
        </div>
      </div>

      <div className="sport-only community-list-controls">
        <div className="community-search-row">
          <AloPageSidebarTrigger className="community-roomlist-toggle md:hidden" />
          <label className="community-search">
            <Search aria-hidden="true" />
            <input
              value={roomQuery}
              onChange={(event) => setRoomQuery(event.target.value)}
              placeholder="Chats durchsuchen"
              aria-label="Nexus Chats durchsuchen"
            />
          </label>
        </div>
        <div className="community-filter-chips" role="group" aria-label="Nexus Chats filtern">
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
        <p role="status">
          {mode === "local"
            ? "Nur auf diesem Gerät gespeichert. Kein Versand an andere Geräte."
            : "Mit Nexus Chat verbunden."}
        </p>
      </div>
      <div className="community-list-scroll flex-1 overflow-y-auto px-3 py-3">
        {!visibleRooms.length && !visibleDms.length && (roomQuery || roomFilter !== "all") && (
          <div className="studio-no-results" role="status">
            {roomQuery
              ? "Keine passenden Chats"
              : roomFilter === "favorites"
                ? "Noch keine Favoriten"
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
        <button
          type="button"
          onClick={() => {
            setMiraOpen(true);
            setSearchOpen(false);
            setMobileListOpen(false);
          }}
          aria-label="Mira in Nexus öffnen"
          aria-current={miraOpen || undefined}
          className="alo-nexus-inbox-row flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left transition hover:bg-secondary/60"
        >
          <span
            aria-hidden="true"
            className="community-room-avatar flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary"
          >
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="community-room-copy min-w-0 flex-1 truncate font-medium">
            <strong className="truncate">Mira</strong>
            <small>Assistentin — direkt in Nexus fragen</small>
          </span>
        </button>
        <div className="mb-1 flex items-center justify-between px-1">
          <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            {mode === "local" ? "Lokale Räume" : "Räume"}
          </span>
          <button
            type="button"
            aria-label="Neuen Raum erstellen"
            onClick={(event) => {
              newRoomTriggerRef.current = event.currentTarget;
              setNewRoomOpen(true);
            }}
            className="alo-nexus-inbox-add rounded-full px-2 py-0.5 text-sm font-semibold"
          >
            +
          </button>
        </div>
        <div className="space-y-1 pb-2">
          {!roomsReady &&
            (roomLoadError ? (
              <div role="alert" className="rounded-xl bg-muted p-3 text-sm">
                Räume konnten nicht geladen werden.
                <button
                  type="button"
                  className="block min-h-11 underline"
                  onClick={() => {
                    setRoomLoadError(false);
                    setRetry((n) => n + 1);
                  }}
                >
                  Erneut versuchen
                </button>
              </div>
            ) : (
              <p role="status" className="p-3 text-sm text-muted-foreground">
                Räume werden geladen …
              </p>
            ))}
          {roomsReady && !rooms.length && (
            <p className="p-3 text-sm text-muted-foreground">
              Noch keine Räume. Mit + erstellst du den ersten.
            </p>
          )}
          {visibleRooms.map((r) => {
            const muted = prefs?.mutedRoomIds.includes(r.id);
            const fav = prefs?.favoriteRoomIds.includes(r.id);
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
            const previewText =
              latest?.content ??
              (mode === "supabase" && (!summary || ("error" in summary && summary.error))
                ? !summary
                  ? "Vorschau wird geladen"
                  : "Vorschau nicht verfügbar"
                : "Noch keine Nachrichten · Raum öffnen");
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setActive({ kind: "room", id: r.id });
                  setMiraOpen(false);
                  setDmPickerOpen(false);
                  setMobileListOpen(false);
                }}
                aria-current={!miraOpen && active?.kind === "room" && active.id === r.id}
                className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition ${
                  !miraOpen && active?.kind === "room" && active.id === r.id
                    ? "bg-secondary text-foreground"
                    : "hover:bg-secondary/60"
                }`}
              >
                <span className="community-room-avatar">
                  <span className="classic-only">{fav ? "★" : "#"}</span>
                  <Users className="sport-only" aria-hidden="true" />
                </span>
                <span className="community-room-copy min-w-0 flex-1 truncate font-medium">
                  <strong className="truncate">
                    {r.name}
                    {fav ? " ★" : ""}
                    {muted ? " 🔇" : ""}
                  </strong>
                  <small>{previewText}</small>
                </span>
                {latest && (
                  <time className="community-room-time" dateTime={latest.created_at}>
                    {formatTime(latest.created_at)}
                  </time>
                )}
                {unknownUnread && (
                  <span
                    className="community-room-time"
                    aria-label={
                      summary ? "Ungelesen-Status nicht verfügbar" : "Ungelesen-Status wird geladen"
                    }
                  >
                    ?
                  </span>
                )}
                {typeof unread === "number" &&
                  unread > 0 &&
                  (mobileListOpen || active?.id !== r.id) && (
                    <span
                      aria-label={`${unread} ungelesene Nachrichten`}
                      className="community-unread rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground"
                    >
                      {unread > 9 ? "9+" : unread}
                    </span>
                  )}
              </button>
            );
          })}
        </div>

        <div className="mb-1 px-1 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Direktnachrichten
        </div>
        <div className="classic-only">
          {mode === "local" ? (
            dmComposer
          ) : userId ? (
            <FriendDmPicker userId={userId} onOpen={(id) => void onOpenFriendDm(id)} />
          ) : null}
        </div>
        <div className="sport-only">
          {mode === "local" ? (
            <details
              className="community-dm-details"
              open={dmPickerOpen}
              onToggle={(event) => setDmPickerOpen(event.currentTarget.open)}
            >
              <summary>Direktnachricht starten</summary>
              {dmComposer}
            </details>
          ) : userId ? (
            <details
              className="community-dm-details"
              open={dmPickerOpen}
              onToggle={(event) => setDmPickerOpen(event.currentTarget.open)}
            >
              <summary>Mit Freund schreiben</summary>
              <FriendDmPicker userId={userId} onOpen={(id) => void onOpenFriendDm(id)} />
            </details>
          ) : null}
        </div>
        <div className="space-y-1">
          {dms.length === 0 && !roomQuery && roomFilter === "all" && (
            <p className="px-2 py-2 text-xs text-muted-foreground">
              Noch keine Direktnachrichten. Starte oben ein Gespräch.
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
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setActive({ kind: "dm", id: d.id });
                  setMiraOpen(false);
                  setDmPickerOpen(false);
                  setMobileListOpen(false);
                }}
                aria-current={!miraOpen && active?.kind === "dm" && active.id === d.id}
                className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition ${
                  !miraOpen && active?.kind === "dm" && active.id === d.id
                    ? "bg-secondary text-foreground"
                    : "hover:bg-secondary/60"
                }`}
              >
                <span className="community-room-avatar flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-[10px] font-semibold">
                  {initials(d.other_name)}
                </span>
                <span className="community-room-copy min-w-0 flex-1 truncate font-medium">
                  <strong className="truncate">{d.other_name}</strong>
                  <small>{previewText}</small>
                </span>
                {latest && (
                  <time className="community-room-time" dateTime={latest.created_at}>
                    {formatTime(latest.created_at)}
                  </time>
                )}
                {mode === "supabase" && (!summary || unread === null) && (
                  <span
                    className="community-room-time"
                    aria-label={
                      summary ? "Ungelesen-Status nicht verfügbar" : "Ungelesen-Status wird geladen"
                    }
                  >
                    ?
                  </span>
                )}
                {typeof unread === "number" && unread > 0 && (
                  <span
                    className="community-unread"
                    aria-label={`${unread} ungelesene Nachrichten`}
                  >
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="community-account border-t border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-xs font-semibold">
            {initials(myName)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{myName}</div>
            <div className="text-[10px] text-muted-foreground">{modeLabel}</div>
          </div>
          <Link
            to="/"
            aria-label="Zur Alo-Startseite"
            className="text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Startseite
          </Link>
        </div>
      </div>
    </div>
  );

  const conversationActions = miraOpen ? null : (
    <NexusConversationActions
      room={
        active?.kind === "room" && userId
          ? {
              favorite: !!prefs?.favoriteRoomIds.includes(active.id),
              muted: !!prefs?.mutedRoomIds.includes(active.id),
              onFavorite: () => setPrefs(toggleFavoriteRoom(userId, active.id)),
              onMute: () => setPrefs(toggleMute(userId, active.id)),
            }
          : undefined
      }
      searchOpen={searchOpen}
      onSearch={() => {
        setMediaScope("");
        setSearchOpen((v) => !v);
      }}
      onExport={() => void exportActive()}
    />
  );

  return (
    <div
      className={`app-chat-shell sport-chat-app alo-tablet-nexus flex overflow-hidden bg-background ${mobileListOpen ? "community-show-list" : "community-show-conversation"}`}
    >
      <aside
        id="nexus-mobile-chat-list"
        aria-label="Chats und Räume"
        className="community-mobile-list w-72 shrink-0 border-r border-border"
      >
        {sidebar}
        <button
          type="button"
          className="sport-only community-new-chat min-h-11 min-w-11"
          aria-label="Neuen Gruppenraum erstellen"
          onClick={(event) => {
            newRoomTriggerRef.current = event.currentTarget;
            setNewRoomOpen(true);
          }}
        >
          <MessageCirclePlus aria-hidden="true" />
        </button>
      </aside>

      <section className="community-conversation flex min-w-0 flex-1 flex-col">
        <header className="classic-only flex items-center gap-2 border-b border-border bg-card/50 px-3 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur">
          <button
            type="button"
            className="community-roomlist-switch flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border text-sm md:hidden"
            onClick={() => setMenuOpen(true)}
            aria-label="Chatliste öffnen"
            aria-controls="nexus-mobile-chat-list"
            aria-expanded={mobileListOpen}
          >
            ☰
          </button>
          <AloPageSidebarTrigger />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{headerTitle}</div>
            <div className="text-[10px] text-muted-foreground">
              {miraOpen
                ? "Assistentin"
                : `${active?.kind === "room" ? "Raum" : "DM"} · ${mode === "supabase" ? "Cloud" : "lokal"}`}
            </div>
          </div>
          <div className="flex items-center gap-1">
            {callButtons}
            {conversationActions}
            <Link
              to="/"
              aria-label="Zur Alo-Startseite"
              className="rounded-full border border-border px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground"
            >
              Startseite
            </Link>
          </div>
        </header>

        <div className="sport-only sport-chat-topbar alo-nexus-thread-topbar border-b border-border/70 bg-card/70 px-4 py-4 pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur sm:px-6">
          <div className="community-conversation-heading">
            <button
              type="button"
              className="community-back"
              onClick={() => setMobileListOpen(true)}
              aria-label="Zur Chatliste"
              aria-controls="nexus-mobile-chat-list"
              aria-expanded={mobileListOpen}
            >
              <ArrowLeft aria-hidden="true" />
            </button>
            <span className="community-room-avatar">
              <MessageCircle aria-hidden="true" />
            </span>
            <div className="alo-nexus-thread-title min-w-0 flex-1">
              <h1 title={headerTitle}>{headerTitle}</h1>
              <p>{mode === "local" ? "Lokal auf diesem Gerät" : "Nexus Chat · Cloud"}</p>
            </div>
          </div>
          <div className="alo-nexus-thread-tools" role="group" aria-label="Chat und Navigation">
            {callButtons}
            {miraOpen && (
              <>
                <AloPageSidebarTrigger />
                <Link
                  to="/"
                  aria-label="Zur Alo-Startseite"
                  title="Startseite"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground"
                >
                  <House aria-hidden="true" />
                </Link>
              </>
            )}
            {!miraOpen && (
              <details className="community-conversation-menu">
                <summary aria-label="Chataktionen">
                  <MoreVertical aria-hidden="true" />
                </summary>
                <div className="community-conversation-actions">
                  {conversationActions}
                  <AloPageSidebarTrigger />
                  <Link
                    to="/"
                    aria-label="Zur Alo-Startseite"
                    title="Startseite"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground"
                  >
                    <House aria-hidden="true" />
                  </Link>
                </div>
              </details>
            )}
          </div>
        </div>
        {miraOpen && userId ? (
          <MiraNexusPanel userId={userId} onBack={() => setMiraOpen(false)} />
        ) : (
          <>
            {active?.kind === "room" && userId && (
              <RoomTools
                key={active.id}
                userId={userId}
                roomId={active.id}
                roomName={headerTitle}
                mode={mode}
              />
            )}
            <div className="alo-nexus-status" aria-label="Speicher- und Synchronisierungsstatus">
              <span className="alo-nexus-status-mode">
                <span className="alo-nexus-status-dot" aria-hidden="true" />
                {mode === "supabase" ? "Cloud-Chat" : "Nur auf diesem Gerät"}
              </span>
              <span className="alo-nexus-status-divider" aria-hidden="true">
                ·
              </span>
              <span className="alo-nexus-status-draft">
                Entwurf: {cloudEnabled(userId) ? getSyncState().message : "nur auf diesem Gerät"}
              </span>
              {conversationReady && scrollScope && (
                <button
                  type="button"
                  aria-label="Nexus Cleaner: Medien & Speicher"
                  aria-expanded={mediaOpen}
                  aria-controls={mediaOpen ? "nexus-media-inventory" : undefined}
                  className="ml-auto flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  onClick={() => {
                    setSearchOpen(false);
                    setMediaScope((scope) => (scope === scrollScope ? "" : scrollScope));
                  }}
                >
                  <HardDrive size={14} aria-hidden="true" />
                  <span>Medien</span>
                </button>
              )}
            </div>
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
              <div className="border-b border-border bg-card/40 px-3 py-2">
                <input
                  autoFocus
                  value={search}
                  maxLength={NEXUS_SEARCH_LIMIT}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Nachrichten durchsuchen…"
                  aria-label="Nachrichten durchsuchen"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Suche in den geladenen Nachrichten dieses Gesprächs. Mehrere Wörter sind möglich.
                </p>
                {search.trim() && (
                  <p role="status" className="mt-1 text-xs text-muted-foreground">
                    {messageSearch.total} Treffer
                    {messageSearch.total > hits.length ? ` · letzte ${hits.length} angezeigt` : ""}
                  </p>
                )}
                {search.trim() && (
                  <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto">
                    {hits.length === 0 && (
                      <li className="text-xs text-muted-foreground">Keine Treffer</li>
                    )}
                    {hits.map((h) => (
                      <li key={h.id}>
                        <button
                          type="button"
                          className="w-full rounded-lg px-2 py-1.5 text-left text-xs hover:bg-secondary/50"
                          onClick={() => {
                            scrollToMessage(h.id);
                          }}
                        >
                          <span className="block text-muted-foreground">
                            {nexusDayLabel(h.created_at)} · {formatTime(h.created_at)}
                          </span>
                          <span className="line-clamp-3 break-words">{h.excerpt}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {pinned.length > 0 && (
              <div className="flex gap-2 overflow-x-auto border-b border-border bg-primary/5 px-3 py-2">
                {pinned.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => scrollToMessage(p.id)}
                    className="max-w-[200px] shrink-0 rounded-xl border border-primary/30 bg-background/60 px-2 py-1.5 text-left text-[11px]"
                  >
                    📌 <span className="line-clamp-2">{p.content}</span>
                  </button>
                ))}
              </div>
            )}

            <div
              ref={messageListRef}
              className="sport-chat-message-list flex-1 overflow-y-auto px-4 py-5 sm:px-6"
              onScroll={(event) => {
                const near = nexusNearLatest(event.currentTarget);
                followsLatest.current = near;
                setAwayFromLatest(!near);
              }}
              tabIndex={0}
              aria-label="Nachrichtenverlauf"
            >
              <div className="space-y-3">
                {!messages.length && (
                  <div className="studio-nexus-empty">
                    <Users aria-hidden="true" />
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
                      <button
                        type="button"
                        className="mt-3 min-h-11 rounded-full border border-border px-4 text-sm font-medium"
                        onClick={() => void refresh(userId, active)}
                      >
                        Erneut versuchen
                      </button>
                    )}
                  </div>
                )}
                {messages.map((m, i) => {
                  const own = m.user_id === userId;
                  const prev = messages[i - 1];
                  const newDay =
                    !prev || nexusDayKey(prev.created_at) !== nexusDayKey(m.created_at);
                  const showAuthor = newDay || prev?.user_id !== m.user_id;
                  const author =
                    m.user_id === "system"
                      ? "System"
                      : own
                        ? myName
                        : dms.find((d) => d.other_id === m.user_id)?.other_name ||
                          names[m.user_id] ||
                          "Mitglied";
                  const reply = m.reply_to_id ? messages.find((x) => x.id === m.reply_to_id) : null;
                  const msgReactions = reactions.filter((r) => r.message_id === m.id);
                  const grouped = msgReactions.reduce<
                    Record<string, { count: number; mine: boolean }>
                  >((acc, r) => {
                    const e = acc[r.emoji] ?? { count: 0, mine: false };
                    e.count += 1;
                    if (r.user_id === userId) e.mine = true;
                    acc[r.emoji] = e;
                    return acc;
                  }, {});
                  const isPinned = prefs?.pinnedMessageIds.includes(m.id);
                  const embedsOnly = onlyNexusEmbedLinks(m.content);

                  return (
                    <Fragment key={m.id}>
                      {newDay && (
                        <p
                          className="my-4 text-center text-xs text-muted-foreground"
                          role="separator"
                          aria-label={nexusDayLabel(m.created_at)}
                        >
                          {nexusDayLabel(m.created_at)}
                        </p>
                      )}
                      <div
                        id={`msg-${m.id}`}
                        tabIndex={-1}
                        className={`alo-nexus-message flex flex-col gap-1 ${own ? "items-end" : "items-start"} ${showAuthor ? "alo-message-start" : "alo-message-continuation"}`}
                      >
                        {showAuthor && (
                          <div className="flex items-center gap-2 px-1 text-[10px] text-muted-foreground">
                            <span className="font-medium">{own ? "Du" : author}</span>
                            <span>{formatTime(m.created_at)}</span>
                            {isPinned && <span>📌</span>}
                          </div>
                        )}
                        {(!embedsOnly || m.reply_to_id || m.attachment_url) && (
                          <div
                            className={`sport-chat-bubble max-w-[85%] rounded-2xl px-3.5 py-2 text-sm shadow-sm ${
                              own
                                ? "rounded-br-sm bg-primary text-primary-foreground"
                                : m.user_id === "system"
                                  ? "rounded-bl-sm border border-border bg-card/60 text-muted-foreground"
                                  : "rounded-bl-sm border border-border/50 bg-secondary/90 text-secondary-foreground"
                            } ${isPinned ? "ring-1 ring-primary/40" : ""}`}
                          >
                            {m.reply_to_id && (
                              <NexusReplyPreview
                                original={reply}
                                answerCreatedAt={m.created_at}
                                onOpen={(id) => {
                                  scrollToMessage(id);
                                }}
                              />
                            )}
                            {m.attachment_url && (
                              <MessageImage
                                url={imageUrls[m.attachment_url]}
                                name={m.attachment_name}
                                onOpen={(url, name, origin) => {
                                  if (userId && active && m.attachment_url)
                                    setLightbox({
                                      url,
                                      name,
                                      origin,
                                      owner: userId,
                                      target: active,
                                      messageId: m.id,
                                      attachmentPath: m.attachment_url,
                                    });
                                }}
                              />
                            )}
                            {m.content && !embedsOnly && (
                              <div className="whitespace-pre-wrap break-words select-text">
                                {m.content}
                              </div>
                            )}
                          </div>
                        )}
                        <MessageLinkEmbeds content={m.content} />
                        {m.edited_at && (
                          <div className="mt-0.5 text-[10px] opacity-60">Bearbeitet</div>
                        )}

                        {Object.keys(grouped).length > 0 && (
                          <div className={`flex flex-wrap gap-1 px-1 ${own ? "justify-end" : ""}`}>
                            {Object.entries(grouped).map(([emoji, info]) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  if (!userId || !active) return;
                                  void reactToMessage(userId, m.id, emoji).then(() =>
                                    refresh(userId, active),
                                  );
                                }}
                                className={`community-reaction-button rounded-full border px-2 py-0.5 text-xs ${
                                  info.mine
                                    ? "border-primary bg-primary/15"
                                    : "border-border bg-card/50"
                                }`}
                              >
                                {emoji} {info.count}
                              </button>
                            ))}
                          </div>
                        )}

                        <details className="alo-message-actions">
                          <summary
                            aria-label="Weitere Nachrichtenaktionen"
                            title="Weitere Nachrichtenaktionen"
                          >
                            <MoreVertical aria-hidden="true" />
                            <span className="sr-only">Weitere Nachrichtenaktionen</span>
                          </summary>
                          <div className={`flex flex-wrap gap-1 px-1 ${own ? "justify-end" : ""}`}>
                            {QUICK_EMOJIS.slice(0, 4).map((e) => (
                              <button
                                key={e}
                                type="button"
                                className="text-xs opacity-40 transition hover:opacity-100"
                                onClick={() => {
                                  if (!userId || !active) return;
                                  void reactToMessage(userId, m.id, e).then(() =>
                                    refresh(userId, active),
                                  );
                                }}
                              >
                                {e}
                              </button>
                            ))}
                            <button
                              type="button"
                              className="text-[10px] text-muted-foreground"
                              onClick={() => setReplyTo(m)}
                            >
                              Antwort
                            </button>
                            {userId && (
                              <button
                                type="button"
                                className="text-[10px] text-muted-foreground"
                                onClick={() => setPrefs(togglePinMessage(userId, m.id))}
                              >
                                {isPinned ? "Lösen" : "Pin"}
                              </button>
                            )}
                            {userId && (
                              <ContentActions
                                userId={userId}
                                text={m.content}
                                title={`Nachricht aus ${headerTitle}`}
                                source="Nexus"
                              />
                            )}
                            {own && m.user_id !== "system" && (
                              <>
                                <button
                                  type="button"
                                  className="text-[10px] text-muted-foreground"
                                  disabled={!!editing}
                                  onClick={() => {
                                    if (userId && active)
                                      setEditing({ message: m, owner: userId, target: active });
                                  }}
                                >
                                  Bearbeiten
                                </button>
                                <button
                                  type="button"
                                  className="text-[10px] text-destructive disabled:opacity-50"
                                  disabled={!!deletingMessage}
                                  onClick={() => void confirmAndDeleteMessage(m.id)}
                                >
                                  Löschen
                                </button>
                              </>
                            )}
                          </div>
                        </details>
                      </div>
                    </Fragment>
                  );
                })}
              </div>
            </div>
            {awayFromLatest && (
              <button
                type="button"
                onClick={jumpToLatest}
                className="alo-nexus-latest mx-auto mb-1 flex min-h-11 shrink-0 items-center rounded-full px-4 text-xs font-medium"
              >
                ↓ Neueste Nachrichten
              </button>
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

            {replyTo && (
              <div className="flex items-center gap-2 border-t border-border bg-secondary/30 px-3 py-2 text-xs">
                <span className="min-w-0 flex-1 line-clamp-2 [overflow-wrap:anywhere]">
                  Antwort auf:{" "}
                  <strong>{replyTo.content || replyTo.attachment_name || "Anhang"}</strong>
                </span>
                <button
                  type="button"
                  aria-label="Antwort abbrechen"
                  onClick={() => setReplyTo(null)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  ×
                </button>
              </div>
            )}

            {/* Quick replies + workout share */}
            {active && (
              <details key={`${active.kind}:${active.id}`} className="alo-chat-quick-options">
                <summary>
                  <Sparkles aria-hidden="true" />
                  <span>Schnell senden</span>
                </summary>
                <div className="community-quick-replies flex flex-wrap gap-2">
                  {QUICK_REPLIES.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => void onSend(q.text)}
                      className="shrink-0 rounded-full border border-border bg-background/60 px-2.5 py-1 text-[10px] font-medium"
                    >
                      {q.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={todayReps <= 0}
                    title={
                      todayReps > 0
                        ? "Erfasste Wiederholungen teilen"
                        : "Noch keine Wiederholungen erfasst"
                    }
                    onClick={() => void onSend(workoutShareTemplate(todayReps))}
                    className="shrink-0 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[10px] font-semibold text-primary"
                  >
                    🏋️ Workout teilen
                  </button>
                </div>
              </details>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void onSend();
              }}
              className="classic-only community-chat-composer flex items-end gap-2 border-t border-border bg-card/60 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <button
                type="button"
                onClick={toggleVoice}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-sm ${
                  listening
                    ? "border-primary bg-primary/20 text-primary"
                    : "border-border bg-secondary/40"
                }`}
                aria-label="Sprache"
              >
                🎤
              </button>
              <button
                type="button"
                onClick={() => void askMiraDraft()}
                disabled={!active || draftBusy}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-sm ${
                  draftBusy
                    ? "border-primary bg-primary/20 text-primary"
                    : "border-border bg-secondary/40"
                }`}
                aria-label="Antwortentwurf bei Mira anfragen"
                title="Antwortentwurf bei Mira anfragen"
              >
                ✨
              </button>
              <AttachImageButton
                enabled={mode === "supabase" && !!active}
                busy={uploading || sending}
                onPick={(file) => void onAttachImage(file)}
              />
              <textarea
                value={draft}
                onChange={(e) => {
                  draftRef.current = e.target.value;
                  setDraft(e.target.value);
                  if (userId && active) {
                    try {
                      saveDraft(userId, active.kind, active.id, e.target.value);
                    } catch {
                      flash("Entwurf nicht gespeichert. Gerätespeicher prüfen.");
                    }
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void onSend();
                  }
                }}
                placeholder={active ? "Nachricht…" : "Raum wählen…"}
                aria-label="Nachricht in Nexus Chat"
                rows={1}
                disabled={!active}
                className="min-w-0 flex-1 resize-none rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-primary disabled:opacity-50"
                style={{ maxHeight: 120 }}
              />
              <button
                type="submit"
                disabled={!active || !draft.trim() || sending}
                aria-label="Nachricht senden"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-foreground disabled:opacity-40"
              >
                ↑<span className="sr-only">Nachricht senden</span>
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void onSend();
              }}
              className="sport-only sport-chat-composer flex items-end gap-3 border-t border-border/70 bg-card/80 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6"
            >
              <button
                type="button"
                onClick={toggleVoice}
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border text-lg ${listening ? "border-primary bg-primary/20 text-primary" : "border-border bg-secondary/40"}`}
                aria-label="Spracheingabe"
              >
                <Mic className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void askMiraDraft()}
                disabled={!active || draftBusy}
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border text-lg ${
                  draftBusy
                    ? "border-primary bg-primary/20 text-primary"
                    : "border-border bg-secondary/40"
                }`}
                aria-label="Antwortentwurf bei Mira anfragen"
                title="Antwortentwurf bei Mira anfragen"
              >
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </button>
              <AttachImageButton
                size="lg"
                enabled={mode === "supabase" && !!active}
                busy={uploading || sending}
                onPick={(file) => void onAttachImage(file)}
              />
              <textarea
                value={draft}
                onChange={(e) => {
                  draftRef.current = e.target.value;
                  setDraft(e.target.value);
                  if (userId && active) saveDraft(userId, active.kind, active.id, e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void onSend();
                  }
                }}
                placeholder={replyTo ? "Antwort…" : "Nachricht…"}
                aria-label="Nachricht in Nexus Chat"
                rows={1}
                disabled={!active}
                className="min-h-12 min-w-0 flex-1 resize-none rounded-2xl border border-border/60 bg-background/70 px-4 py-3 text-sm outline-none focus:border-primary"
                style={{ maxHeight: 120 }}
              />
              <button
                type="submit"
                disabled={!active || !draft.trim() || sending}
                className="flex h-12 items-center justify-center rounded-2xl bg-primary px-5 text-sm font-bold text-primary-foreground disabled:opacity-40"
              >
                <span className="sr-only">Nachricht senden</span>
                <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </form>
          </>
        )}
        <ImageLightbox image={visibleLightbox} onClose={() => setLightbox(null)} />
        {toast && (
          <div className="pointer-events-none fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full border border-border bg-card px-4 py-2 text-xs shadow-lg">
            {toast}
          </div>
        )}
      </section>
      {newRoomOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-room-title"
            ref={newRoomDialogRef}
            className="w-full max-w-sm rounded-2xl border border-border bg-card p-4"
          >
            <h2 id="new-room-title" className="text-sm font-semibold">
              Neuer Raum
            </h2>
            <input
              autoFocus
              ref={newRoomInputRef}
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void onCreateRoom()}
              placeholder="Name"
              aria-label="Name des neuen Raums"
              className="mt-3 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
            />
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setNewRoomOpen(false);
                  newRoomTriggerRef.current?.focus();
                }}
                className="flex-1 rounded-xl border border-border py-2 text-sm"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={() => void onCreateRoom()}
                className="flex-1 rounded-xl bg-primary py-2 text-sm font-semibold text-primary-foreground"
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
