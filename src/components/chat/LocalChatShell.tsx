import { MiraMark } from "@/components/mira/MiraMark";
import { NexusTogether } from "./NexusTogether";
import { sharedInterests } from "@/lib/shared-interests";
import { SharedInterests } from "./SharedInterests";
import { background, backgrounds } from "@/lib/conversation-layout";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { roomTaskProposalId, taskProposalBody } from "@/lib/nexus-room-planning";
import { chatRowSummary } from "@/lib/alo-ui";
import { RoomTools } from "@/components/alo/RoomTools";
import { ALO_REMOTE_EVENT, cloudEnabled, getAloOwnerEpoch } from "@/lib/alo-store";
import { applyNexusReactionIntent } from "@/lib/nexus-reaction-intent";
import { getSyncState } from "@/lib/alo-sync";
import { scrollMotion } from "@/lib/alo-motion";
import { recallPage, rememberPage } from "@/lib/page-memory";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  ChevronDown,
  MessageCircle,
  MessageCirclePlus,
  Pin,
  Search,
  Users,
  X,
} from "lucide-react";
import "@/components/chat/nexus-chat.css";
import "@/components/chat/nexus-media.css";
import { NexusFavoritesPanel } from "@/components/chat/NexusMessageFavorites";
import { NexusSharedPins } from "@/components/chat/NexusSharedPins";
import { NexusFriendGoals } from "@/components/chat/NexusFriendGoals";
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
import { lazyPart } from "@/components/alo/lazy-part";
import { useChatPresence } from "@/components/social/useChatPresence";
import { useSocialReady } from "@/components/social/useSocialReady";
import { presenceText, readReceipt } from "@/lib/social";
import { CallButtons, FriendDmPicker, ImageLightbox } from "@/components/chat/NexusFriendFeatures";
import {
  loadDisplayNames,
  prepareChatFile,
  prepareChatImage,
  signChatImages,
  uploadChatImage,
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
  discardUnsentImage,
  editChatMessage,
  loadMessageReactions,
  loadMessages,
  postMessage,
  reactToMessage,
  type ChatMode,
  type LocalDm,
  type LocalMessage,
  type LocalReaction,
  type LocalRoom,
  getOrCreateLocalDm,
  loadChatStore,
  withdrawChatMessage,
} from "@/lib/chat-backend";
import { formatTime, initials } from "@/components/chat/types";
import {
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
  groupNexusAlbums,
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
  dropNexusMessage,
  firstUnreadNexusMessage,
  createNexusLoadJournal,
  mergeNexusHistory,
  nexusDayLabel,
  nexusDayName,
  prependNexusHistory,
  putNexusMessage,
  sameNexusConversation,
  visibleNexusConversation,
  type NexusConversationBatch,
} from "@/lib/nexus-conversation-view";
import {
  nexusChatKey,
  nexusUnreadLabel,
  noteNexusMessage,
  readNexusPreview,
  sortNexusDms,
  sortNexusRooms,
  type NexusPreviews,
} from "@/lib/nexus-inbox";
import { loadNexusInbox } from "@/lib/nexus-inbox-cloud";
import {
  createNexusOutgoing,
  loadNexusOutbox,
  NEXUS_MESSAGE_LIMIT,
  pendingNexusMessages,
  saveNexusOutbox,
  type NexusOutgoing,
} from "@/lib/nexus-outbox";
import { plainNexusText } from "@/lib/nexus-text";

type Target = { kind: "room" | "dm"; id: string };
type PreviewBatch = { owner: string; entries: NexusPreviews };
type NexusLists = {
  rooms: LocalRoom[];
  dmBatch: { owner: string; entries: LocalDm[] } | null;
  previewBatch: PreviewBatch | null;
};

const chatSocial = () => import("@/components/social/ChatSocial");
const BlockPerson = lazyPart(() => chatSocial().then((part) => part.BlockPerson));
const GroupTools = lazyPart(() => chatSocial().then((part) => part.GroupTools));
const NewGroup = lazyPart(() => chatSocial().then((part) => part.NewGroup));
const ReportContent = lazyPart(() =>
  import("@/components/social/ReportContent").then((part) => part.ReportContent),
);

const NO_REACTIONS: NexusReactionGroup[] = [];
const NO_PREVIEWS: NexusPreviews = {};
/** Signed addresses are valid for an hour. Asking again earlier would load every picture again. */
const IMAGE_ADDRESS_MS = 45 * 60_000;
/** After a longer break, missed messages are fetched instead of waiting for the next one. */
const AWAY_MS = 20_000;
const PRESS_HINT_KEY = "alo-nexus-press-hint:v1";

const isWide = () => window.matchMedia("(min-width: 768px)").matches;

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
  const [dmsFailed, setDmsFailed] = useState(false);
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
  const [mobileListOpen, setMobileListOpen] = useState(true);
  const [previewBatch, setPreviewBatch] = useState<PreviewBatch | null>(null);
  const previews = previewBatch?.owner === userId ? previewBatch.entries : NO_PREVIEWS;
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
  const lastScrollTop = useRef(0);
  const [awayFromLatest, setAwayFromLatest] = useState(false);
  const wallpaperKey = userId ? scopedStorageKey("alo-nexus-wallpaper", userId) : "";
  const [wall, setWall] = useState({ key: "", value: background(null), failed: false });
  useEffect(() => {
    if (!wallpaperKey) return;
    try {
      setWall({
        key: wallpaperKey,
        value: background(localStorage.getItem(wallpaperKey)),
        failed: false,
      });
    } catch {
      setWall({ key: wallpaperKey, value: "plain", failed: true });
    }
  }, [wallpaperKey]);
  const paper = wall.key === wallpaperKey ? wall.value : "plain";
  const scrollScope = userId && active ? JSON.stringify([userId, active.kind, active.id]) : "";
  const [outbox, setOutbox] = useState<NexusOutgoing[]>([]);
  const outboxRef = useRef(outbox);
  const pending = useMemo(
    () => pendingNexusMessages(outbox, userId, active, messages),
    [outbox, userId, active, messages],
  );
  /** Everything in the thread: confirmed messages and those still on their way. */
  const shown = useMemo(
    () => (pending.length ? [...messages, ...pending.map((entry) => entry.message)] : messages),
    [messages, pending],
  );
  const visibleLightbox =
    lightbox &&
    lightbox.owner === userId &&
    sameNexusConversation(lightbox.target, active) &&
    shown.some(
      (message) =>
        message.id === lightbox.messageId &&
        (message.attachment_url ?? "") === lightbox.attachmentPath,
    )
      ? lightbox
      : null;
  const pendingById = useMemo(
    () => new Map(pending.map((entry) => [entry.message.id, entry])),
    [pending],
  );
  const latestMessageId = shown.at(-1)?.id;
  const [unreadMark, setUnreadMark] = useState<{
    scope: string;
    id: string;
    count: number;
  } | null>(null);
  const unreadId = unreadMark?.scope === scrollScope ? unreadMark.id : null;
  /** The conversation whose unread messages were already announced since it was opened. */
  const announcedScope = useRef("");
  const lastSeen = useRef("");
  const [loadingOlder, setLoadingOlder] = useState<"" | "busy" | "failed">("");
  const loadingOlderRef = useRef(false);
  const keepInPlace = useRef<{ id: string; top: number } | null>(null);
  const mediaOpen = !!scrollScope && mediaScope === scrollScope && conversationReady && !searchOpen;

  function jumpToLatest() {
    followsLatest.current = true;
    setAwayFromLatest(false);
    if (messageListRef.current) scrollNexusLatest(messageListRef.current);
  }

  const [infoOpen, setInfoOpen] = useState(false);
  const socialAvailable = useSocialReady();
  const social = socialAvailable && mode === "supabase";
  const [reporting, setReporting] = useState<{ scope: string; id: string } | null>(null);
  const activeGroup =
    active?.kind === "dm" ? dms.find((dm) => dm.id === active.id)?.group : undefined;
  /** Several people speak here, so every message shows its author. */
  const manyPeople = active?.kind === "room" || !!activeGroup;
  const watching = social && active?.kind === "dm" && !miraOpen && conversationReady;
  const peers = useChatPresence(
    watching && (!mobileListOpen || (typeof window !== "undefined" && isWide())) ? active.id : null,
    draft,
    messages.at(-1)?.created_at,
  );
  const readText = readReceipt(
    peers,
    messages.filter((message) => message.user_id === userId).at(-1),
    !!activeGroup,
  );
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
    conversationReady ? shown.map((message) => message.id) : null,
  );
  const days = useMemo(() => groupNexusDays(shown), [shown]);
  const messageById = useMemo(
    () => new Map(messages.map((message) => [message.id, message])),
    [messages],
  );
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
    scrollNexusMessage(pane, message, scrollMotion());
  }
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const miraOpenRef = useRef(miraOpen);
  miraOpenRef.current = miraOpen;
  const batchRef = useRef(conversationBatch);
  batchRef.current = conversationBatch;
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

  const knownNames = useRef(new Set<string>());
  const signedAt = useRef(new Map<string, number>());

  const resolveNames = useCallback(async (uid: string, userIds: string[]) => {
    const unknownAuthors = Array.from(
      new Set(
        userIds.filter(
          (id) => id !== uid && !knownNames.current.has(id) && /^[0-9a-f-]{36}$/i.test(id),
        ),
      ),
    );
    if (!unknownAuthors.length) return;
    const resolved = await loadDisplayNames(unknownAuthors);
    if (!resolved.size) return;
    for (const id of resolved.keys()) knownNames.current.add(id);
    setNames((previous) => ({ ...previous, ...Object.fromEntries(resolved) }));
  }, []);

  const resolveCloudExtras = useCallback(
    async (uid: string, msgs: LocalMessage[]) => {
      const now = Date.now();
      const paths = msgs.flatMap((m) =>
        m.attachment_url && now - (signedAt.current.get(m.attachment_url) ?? 0) > IMAGE_ADDRESS_MS
          ? [m.attachment_url]
          : [],
      );
      const [signed] = await Promise.all([
        signChatImages(paths),
        resolveNames(
          uid,
          msgs.map((m) => m.user_id),
        ),
      ]);
      if (!signed.size) return;
      for (const path of signed.keys()) signedAt.current.set(path, now);
      setImageUrls((previous) => ({ ...previous, ...Object.fromEntries(signed) }));
    },
    [resolveNames],
  );

  const changePreviews = useCallback(
    (owner: string, change: (previews: NexusPreviews) => NexusPreviews) =>
      setPreviewBatch((current) => ({
        owner,
        entries: change(current?.owner === owner ? current.entries : NO_PREVIEWS),
      })),
    [],
  );

  /** Changes only the conversation that is still open for the same account. */
  const changeConversation = useCallback(
    (target: Target, change: (batch: NexusConversationBatch) => NexusConversationBatch) =>
      setConversationBatch((current) =>
        current &&
        current.owner === ownerRef.current &&
        sameNexusConversation(current.target, target)
          ? change(current)
          : current,
      ),
    [],
  );

  const isViewing = useCallback(
    () =>
      document.visibilityState === "visible" &&
      !miraOpenRef.current &&
      (isWide() || !mobileListOpenRef.current),
    [],
  );

  const markConversationRead = useCallback(
    (uid: string, target: Target, at: string | undefined) => {
      setPrefs(markRead(uid, target.kind, target.id, at));
      changePreviews(uid, (entries) => readNexusPreview(entries, `${target.kind}:${target.id}`));
    },
    [changePreviews],
  );

  const listRequest = useRef(0);
  const arrivedMeanwhile = useRef<LocalMessage[]>([]);
  /** Sent or received while a conversation is loading: the answer on its way does not know them. */
  const newWhileLoading = useRef<ReturnType<typeof createNexusLoadJournal> | null>(null);

  /** Rooms, direct messages and their previews. */
  const loadLists = useCallback(
    async (uid: string): Promise<LocalRoom[]> => {
      if ((await detectChatMode()) === "local") {
        const store = loadChatStore(uid);
        if (ownerRef.current !== uid) return [];
        setRooms(store.rooms);
        setRoomsReady(true);
        setDmBatch({ owner: uid, entries: store.dms });
        return store.rooms;
      }
      const request = ++listRequest.current;
      arrivedMeanwhile.current = [];
      const inbox = await loadNexusInbox(uid, loadChatPrefs(uid).lastRead);
      if (ownerRef.current !== uid || request !== listRequest.current) return inbox.rooms;
      setRooms(inbox.rooms);
      setRoomsReady(true);
      setRoomLoadError(false);
      setDmsFailed(!inbox.dms);
      if (inbox.dms) setDmBatch({ owner: uid, entries: inbox.dms });
      const arrived = arrivedMeanwhile.current;
      changePreviews(uid, () =>
        arrived.reduce(
          (entries, message) =>
            noteNexusMessage(entries, message, message.user_id === uid, message.user_id === uid),
          inbox.previews,
        ),
      );
      void resolveNames(
        uid,
        inbox.rooms.flatMap((room) => inbox.previews[`room:${room.id}`]?.latest?.user_id ?? []),
      );
      const favorites = loadChatPrefs(uid).favoriteRoomIds;
      return sortNexusRooms(
        inbox.rooms,
        favorites,
        (id) => inbox.previews[`room:${id}`]?.latest?.created_at,
      );
    },
    [changePreviews, resolveNames],
  );

  const loadConversation = useCallback(
    async (uid: string, t: Target) => {
      if (!sameNexusConversation(t, activeRef.current) || ownerRef.current !== uid) return;
      const request = ++messageRequest.current;
      const epoch = getAloOwnerEpoch();
      const journal = createNexusLoadJournal(uid, t, epoch);
      newWhileLoading.current = journal;
      setConversationUnavailable(null);
      const {
        messages: msgs,
        reactions: reacts,
        available,
        complete,
      } = await loadMessages(uid, t).catch(() => ({
        messages: [],
        reactions: [],
        available: false,
        complete: false,
      }));
      if (newWhileLoading.current === journal) newWhileLoading.current = null;
      if (
        !canApplyNexusConversation(
          request,
          messageRequest.current,
          uid,
          ownerRef.current,
          t,
          activeRef.current,
        ) ||
        getAloOwnerEpoch() !== epoch
      )
        return;
      if (!available) {
        // What is already on the screen stays readable without a connection.
        if (sameNexusConversation(batchRef.current?.target ?? null, t)) return;
        setConversationUnavailable({ owner: uid, target: t });
        setConversationBatch(null);
        setToast("Nachrichten nicht verfügbar. Der Ungelesen-Status bleibt unverändert.");
        return;
      }
      let previous = batchRef.current;
      for (const id of journal.removed) if (previous) previous = dropNexusMessage(previous, id);
      const batch = mergeNexusHistory(previous, {
        owner: uid,
        target: t,
        messages: journal.apply(msgs),
        reactions: reacts,
        complete,
      });
      const current = visibleNexusConversation(batch, uid, t);
      setConversationBatch({ ...batch, ...current });
      void resolveCloudExtras(uid, current.messages);
      const viewingConversation = isViewing();
      if (viewingConversation) {
        const scope = JSON.stringify([uid, t.kind, t.id]);
        if (announcedScope.current !== scope) {
          announcedScope.current = scope;
          const unread = firstUnreadNexusMessage(
            current.messages,
            loadChatPrefs(uid).lastRead[`${t.kind}:${t.id}`],
            uid,
          );
          setUnreadMark(unread && { scope, ...unread });
        }
        markConversationRead(uid, t, current.messages[current.messages.length - 1]?.created_at);
      }
    },
    [isViewing, markConversationRead, resolveCloudExtras],
  );

  const refresh = useCallback(
    async (uid: string, target: Target | null) => {
      setPrefs(loadChatPrefs(uid));
      const lists = loadLists(uid);
      const opened = target ?? activeRef.current;
      if (opened) {
        await Promise.all([lists, loadConversation(uid, opened)]);
        return;
      }
      // A phone starts with the list. Beside it there is room for the most recent conversation.
      const first = (await lists)[0];
      const t: Target | null = first && isWide() ? { kind: "room", id: first.id } : null;
      if (!target && t && !activeRef.current) {
        setActive(t);
        return; // the active-conversation effect loads this target
      }
      if (!activeRef.current) setConversationBatch(null);
    },
    [loadConversation, loadLists],
  );

  const loadOlder = useCallback(async () => {
    const batch = batchRef.current;
    const uid = ownerRef.current;
    if (!batch || !uid || batch.owner !== uid || batch.complete || loadingOlderRef.current) return;
    const before = batch.messages[0]?.created_at;
    if (!before) return;
    loadingOlderRef.current = true;
    setLoadingOlder("busy");
    const page = await loadMessages(uid, batch.target, { before }).catch(() => null);
    loadingOlderRef.current = false;
    setLoadingOlder(page?.available ? "" : "failed");
    if (!page?.available || !sameNexusConversation(batch.target, activeRef.current)) return;
    const pane = messageListRef.current;
    const edge = pane?.getBoundingClientRect().top ?? 0;
    const row = [...(pane?.querySelectorAll<HTMLElement>(".nx-row") ?? [])].find(
      (candidate) => candidate.getBoundingClientRect().bottom > edge,
    );
    if (row) keepInPlace.current = { id: row.id, top: row.getBoundingClientRect().top };
    const older = visibleNexusConversation(
      { owner: uid, target: batch.target, messages: page.messages, reactions: page.reactions },
      uid,
      batch.target,
    );
    changeConversation(batch.target, (current) =>
      prependNexusHistory(current, { ...current, ...older, complete: page.complete }),
    );
    void resolveCloudExtras(uid, older.messages);
  }, [changeConversation, resolveCloudExtras]);

  // Older messages grow above; what is being read must not move.
  useLayoutEffect(() => {
    const pane = messageListRef.current;
    const kept = keepInPlace.current;
    keepInPlace.current = null;
    const row = kept && document.getElementById(kept.id);
    if (pane && row) pane.scrollTop += row.getBoundingClientRect().top - kept.top;
  }, [messages]);

  useEffect(() => {
    (async () => {
      const m = await detectChatMode();
      setMode(m);
      const { data } = await supabase.auth.getSession();
      const u = data.session?.user;
      if (!u) {
        setRoomLoadError(true);
        return;
      }
      ownerRef.current = u.id;
      setUserId(u.id);
      setPrefs(loadChatPrefs(u.id));
      outboxRef.current = loadNexusOutbox(u.id);
      setOutbox(outboxRef.current);
      const before = m === "supabase" ? recallPage<NexusLists>(`nexus-lists:${u.id}`) : null;
      if (before) {
        setRooms(before.rooms);
        setDmBatch(before.dmBatch);
        setPreviewBatch(before.previewBatch);
        setRoomsReady(true);
      }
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

  // What the list shows now, read messages included, is what it shows first next time.
  useEffect(() => {
    if (mode !== "supabase" || !roomsReady || !userId) return;
    rememberPage(`nexus-lists:${userId}`, { rooms, dmBatch, previewBatch } satisfies NexusLists);
  }, [mode, roomsReady, userId, rooms, dmBatch, previewBatch]);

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
    const target = activeRef.current;
    if (!userId || !target) return;
    if (!isViewing()) {
      announcedScope.current = "";
      // Only the list is visible: an already loaded conversation can wait until it is opened.
      if (sameNexusConversation(batchRef.current?.target ?? null, target)) return;
    }
    void loadConversation(userId, target);
  }, [userId, active?.kind, active?.id, mobileListOpen, miraOpen, isViewing, loadConversation]);

  useEffect(() => {
    const pane = messageListRef.current;
    if (lastScrollScope.current !== scrollScope) {
      lastScrollScope.current = scrollScope;
      lastScrollTop.current = 0;
      followsLatest.current = true;
      setAwayFromLatest(false);
      setLoadingOlder("");
    }
    if (pane && followsLatest.current) scrollNexusLatest(pane);
  }, [scrollScope, shown.length, latestMessageId, mobileListOpen, miraOpen]);

  // Reading starts at the first unread message if they do not fit on the screen together.
  useLayoutEffect(() => {
    const pane = messageListRef.current;
    const mark = unreadId && document.getElementById("nx-unread");
    if (!pane || !mark) return;
    const top =
      pane.scrollTop + mark.getBoundingClientRect().top - pane.getBoundingClientRect().top;
    if (pane.scrollHeight - top <= pane.clientHeight) return;
    followsLatest.current = false;
    setAwayFromLatest(true);
    pane.scrollTop = top - 52;
  }, [unreadId]);

  if (!awayFromLatest) lastSeen.current = latestMessageId ?? "";
  const newBelow = awayFromLatest
    ? shown
        .slice(shown.findIndex((message) => message.id === lastSeen.current) + 1)
        .filter((message) => message.user_id !== userId).length
    : 0;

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

  const roomsRef = useRef(rooms);
  roomsRef.current = rooms;
  const dmsRef = useRef(dms);
  dmsRef.current = dms;

  useEffect(() => {
    if (mode !== "supabase" || !userId) return;
    const streamEpoch = getAloOwnerEpoch();
    const onMessage = (message: LocalMessage & NexusNotificationMessage) => {
      if (ownerRef.current !== userId || getAloOwnerEpoch() !== streamEpoch) return;
      const target = message.room_id
        ? { kind: "room" as const, id: message.room_id }
        : message.conversation_id
          ? { kind: "dm" as const, id: message.conversation_id }
          : null;
      if (!target) return;
      const isTargetVisible = isViewing() && sameNexusConversation(target, activeRef.current);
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
      )
        flash(notification.body);
      const own = message.user_id === userId;
      arrivedMeanwhile.current.push(message);
      changePreviews(userId, (entries) =>
        noteNexusMessage(entries, message, own, own || isTargetVisible),
      );
      const known =
        target.kind === "room"
          ? roomsRef.current.some((room) => room.id === target.id)
          : dmsRef.current.some((dm) => dm.id === target.id);
      if (!known) void loadLists(userId).catch(() => undefined);
      if (!sameNexusConversation(target, activeRef.current)) return;
      newWhileLoading.current?.record(userId, target, streamEpoch, message);
      changeConversation(target, (batch) => putNexusMessage(batch, message));
      void resolveCloudExtras(userId, [message]);
      if (isTargetVisible) markConversationRead(userId, target, message.created_at);
    };
    let interrupted = false;
    const channel = supabase
      .channel("nose-chat-stream")
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, (event) => {
        if (ownerRef.current !== userId || getAloOwnerEpoch() !== streamEpoch) return;
        if (event.eventType === "DELETE") {
          const id = (event.old as { id?: string }).id;
          const target = activeRef.current;
          if (id && target) newWhileLoading.current?.remove(userId, target, streamEpoch, id);
          if (id && target) changeConversation(target, (batch) => dropNexusMessage(batch, id));
          void loadLists(userId).catch(() => undefined);
          return;
        }
        const message = event.new as unknown as LocalMessage & NexusNotificationMessage;
        // A very long message can arrive without its text; then it is read from the database.
        if (typeof message.content !== "string" || !nexusChatKey(message)) {
          if (activeRef.current) void loadConversation(userId, activeRef.current);
          return;
        }
        if (event.eventType === "INSERT") {
          onMessage(message);
          return;
        }
        const target = activeRef.current;
        if (target && batchRef.current?.messages.some((known) => known.id === message.id))
          changeConversation(target, (batch) => putNexusMessage(batch, message));
        void loadLists(userId).catch(() => undefined);
      })
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "message_reactions" },
        (event) => {
          const target = activeRef.current;
          if (!target) return;
          const id = (event.old as { id?: string }).id;
          const added = event.new as Partial<LocalReaction>;
          changeConversation(target, (batch) => {
            const reactions = batch.reactions.filter(
              (reaction) =>
                reaction.id !== id &&
                !(
                  reaction.message_id === added.message_id &&
                  reaction.user_id === added.user_id &&
                  reaction.emoji === added.emoji
                ),
            );
            return {
              ...batch,
              reactions:
                added.id && batch.messages.some((message) => message.id === added.message_id)
                  ? [...reactions, added as LocalReaction]
                  : reactions,
            };
          });
        },
      )
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") {
          interrupted = true;
          return;
        }
        // Nobody repeats what was said while the connection was gone.
        if (interrupted) void refresh(userId, activeRef.current).catch(() => undefined);
        interrupted = false;
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [
    mode,
    userId,
    refresh,
    flash,
    isViewing,
    loadLists,
    loadConversation,
    changeConversation,
    changePreviews,
    markConversationRead,
    resolveCloudExtras,
  ]);

  // Phones stop everything in the background, so coming back fetches what was missed.
  useEffect(() => {
    if (mode !== "supabase" || !userId) return;
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      const target = activeRef.current;
      if (Date.now() - hiddenAt > AWAY_MS) void refresh(userId, target).catch(() => undefined);
      else if (target && isViewing())
        markConversationRead(userId, target, batchRef.current?.messages.at(-1)?.created_at);
    };
    const onOnline = () => void refresh(userId, activeRef.current).catch(() => undefined);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
  }, [mode, userId, refresh, isViewing, markConversationRead]);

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
    const local = mode === "local" && userId ? loadChatStore(userId).messages : [];
    return sortNexusRooms(rooms, prefs?.favoriteRoomIds ?? [], (id) =>
      mode === "local"
        ? local.filter((message) => message.room_id === id).at(-1)?.created_at
        : previews[`room:${id}`]?.latest?.created_at,
    );
  }, [rooms, prefs, previews, mode, userId]);
  const sortedDms = useMemo(
    () => sortNexusDms(dms, (id) => previews[`dm:${id}`]?.latest?.created_at),
    [dms, previews],
  );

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
    const presence = presenceText(peers, !!activeGroup);
    if (presence) return presence;
    if (activeGroup) return `Gruppe · ${activeGroup.members} Mitglieder`;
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
  const reactionInFlight = useRef(new Set<string>());
  const react = useCallback(
    (message: LocalMessage, emoji: string) => {
      if (!userId || !active || !conversationReady || !messages.some((m) => m.id === message.id))
        return;
      const target = active;
      const epoch = getAloOwnerEpoch();
      const ticket = JSON.stringify([userId, epoch, target.kind, target.id, message.id]);
      if (reactionInFlight.current.has(ticket)) return;
      reactionInFlight.current.add(ticket);
      const current = () =>
        ownerRef.current === userId &&
        getAloOwnerEpoch() === epoch &&
        sameNexusConversation(activeRef.current, target);
      void applyNexusReactionIntent(
        {
          read: () => loadMessageReactions(userId, message.id),
          toggle: (value) => reactToMessage(userId, message.id, value),
          current,
        },
        message.id,
        userId,
        emoji,
      )
        .then(({ reactions: confirmed, complete }) => {
          if (!current()) return;
          if (confirmed)
            changeConversation(target, (batch) => {
              if (!current() || !batch.messages.some((m) => m.id === message.id)) return batch;
              return {
                ...batch,
                reactions: [
                  ...batch.reactions.filter((reaction) => reaction.message_id !== message.id),
                  ...confirmed,
                ],
              };
            });
          if (!complete) flash("Reaktion nicht vollständig gespeichert. Bitte erneut prüfen.");
        })
        .finally(() => reactionInFlight.current.delete(ticket));
    },
    [active, changeConversation, conversationReady, flash, messages, userId],
  );
  const openImage = useCallback(
    (message: LocalMessage, url: string, name: string, origin: HTMLButtonElement) => {
      if (userId && active)
        setLightbox({
          url,
          name,
          origin,
          owner: userId,
          target: active,
          messageId: message.id,
          attachmentPath: message.attachment_url ?? "",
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

  const roomTaskBusy = useRef(false);
  const proposeRoomTask = async (message: LocalMessage) => {
    if (
      !active ||
      active.kind !== "room" ||
      mode !== "supabase" ||
      !userId ||
      message.room_id !== active.id ||
      message.conversation_id ||
      !conversationReady ||
      roomTaskBusy.current
    )
      return;
    const target = active;
    const epoch = getAloOwnerEpoch();
    const current = () => {
      const batch = batchRef.current;
      return (
        ownerRef.current === userId &&
        getAloOwnerEpoch() === epoch &&
        sameNexusConversation(activeRef.current, target) &&
        !!batch &&
        batch.owner === userId &&
        sameNexusConversation(batch.target, target) &&
        batch.messages.some(
          (m) =>
            m.id === message.id &&
            m.room_id === target.id &&
            !m.conversation_id &&
            m.content === message.content,
        )
      );
    };
    const body = taskProposalBody(message.content, message.id);
    if (!body || !current()) return;
    if (
      !window.confirm(
        `Als Aufgabe im öffentlichen Nexus-Raum „${headerTitle}“ vorschlagen? Alle angemeldeten Nexus-Nutzer können die Kopie sehen und selbst übernehmen. Keine automatische Zuteilung. Die Kopie bleibt unabhängig vom Original bestehen.\n\n${message.content}`,
      )
    )
      return;
    if (!current()) return;
    roomTaskBusy.current = true;
    try {
      const id = await roomTaskProposalId(target.id, userId, message.id);
      if (!current()) return;
      const { error } = await supabase.from("alo_room_tools" as never).insert({
        id,
        room_id: target.id,
        user_id: userId,
        kind: "info",
        body,
        created_at: new Date().toISOString(),
      } as never);
      if (!current()) return;
      if (error) {
        const { data: saved, error: readError } = await supabase
          .from("alo_room_tools" as never)
          .select("id,room_id,user_id,kind,body")
          .eq("id", id)
          .eq("room_id", target.id)
          .eq("user_id", userId)
          .maybeSingle();
        if (!current()) return;
        const row = saved as unknown as { body?: Record<string, unknown> } | null;
        if (
          readError ||
          row?.body?.taskProposal !== true ||
          row?.body?.sourceMessageId !== message.id
        )
          throw Error("Aufgabe nicht gespeichert.");
        flash("Dieser Aufgabenvorschlag ist schon in den Raumdetails vorhanden.");
      } else {
        flash("Aufgabe in Raumdetails vorgeschlagen.");
      }
    } catch {
      if (current()) flash("Aufgabenvorschlag nicht bestätigt.");
    } finally {
      roomTaskBusy.current = false;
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
      changeConversation(active, (batch) => dropNexusMessage(batch, message.id));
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

  const withdraw = async (message: LocalMessage) => {
    if (!userId || !active) return;
    const target = active;
    if (
      !window.confirm(
        "Diese Nachricht für alle zurückziehen? Text, Anhang und Reaktionen verschwinden sofort, ein Hinweis bleibt bis zu 30 Tage stehen.",
      )
    )
      return;
    try {
      if (!(await withdrawChatMessage(userId, message)))
        throw new Error("Nachricht nicht gefunden.");
      changeConversation(target, (batch) => ({
        ...batch,
        messages: batch.messages.map((row) =>
          row.id === message.id
            ? { ...row, content: "", attachment_url: null, attachment_name: null, edited_at: null }
            : row,
        ),
        reactions: batch.reactions.filter((reaction) => reaction.message_id !== message.id),
      }));
      flash("Nachricht zurückgezogen.");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Zurückziehen konnte nicht bestätigt werden.");
    }
  };

  const changeOutbox = useCallback(
    (owner: string, change: (entries: NexusOutgoing[]) => NexusOutgoing[]) => {
      outboxRef.current = change(outboxRef.current);
      saveNexusOutbox(owner, outboxRef.current);
      setOutbox(outboxRef.current);
    },
    [],
  );

  const sendQueue = useRef(Promise.resolve());
  /** One after the other, so that quick messages keep their order. */
  const deliver = useCallback(
    (entry: NexusOutgoing) => {
      const { owner, target, image } = entry;
      const epoch = getAloOwnerEpoch();
      const id = entry.message.id;
      const setEntry = (change: Partial<NexusOutgoing>) =>
        changeOutbox(owner, (entries) =>
          entries.map((known) => (known.message.id === id ? { ...known, ...change } : known)),
        );
      setEntry({ status: "sending" });
      sendQueue.current = sendQueue.current.then(async () => {
        if (ownerRef.current !== owner) return;
        let posted: LocalMessage | null = null;
        let uploaded = image;
        try {
          if (image && !image.path) {
            uploaded = { ...image, path: (await uploadChatImage(owner, target, image)).path };
            setEntry({ image: uploaded });
          }
          posted = await postMessage(owner, {
            id,
            roomId: entry.message.room_id,
            conversationId: entry.message.conversation_id,
            content: entry.message.content,
            replyToId: entry.message.reply_to_id,
            attachment:
              uploaded?.path !== undefined
                ? {
                    path: uploaded.path,
                    type: uploaded.type,
                    name: uploaded.name,
                    size: uploaded.blob.size,
                  }
                : null,
          });
        } catch {
          posted = null;
        }
        if (!posted) {
          setEntry({ status: "failed" });
          return;
        }
        const sent = posted;
        const cloud = (await detectChatMode()) === "supabase";
        if (cloud && target.kind === "dm")
          void notifyNexusMessage({ data: { messageId: sent.id } }).catch(() => undefined);
        if (ownerRef.current !== owner) return;
        if (image && sent.attachment_url) {
          // The picture is on this device already; loading it again would only make it flicker.
          signedAt.current.set(sent.attachment_url, Number.POSITIVE_INFINITY);
          const path = sent.attachment_url;
          setImageUrls((previous) => ({ ...previous, [path]: image.url }));
        }
        newWhileLoading.current?.record(owner, target, epoch, sent);
        changeConversation(target, (batch) => putNexusMessage(batch, sent));
        changePreviews(owner, (entries) => noteNexusMessage(entries, sent, true, true));
        changeOutbox(owner, (entries) => entries.filter((known) => known.message.id !== id));
        if (isViewing() && sameNexusConversation(target, activeRef.current))
          markConversationRead(owner, target, sent.created_at);
        if (!cloud) void loadLists(owner);
      });
    },
    [changeConversation, changeOutbox, changePreviews, isViewing, loadLists, markConversationRead],
  );

  const send = (content: string, image?: NexusOutgoing["image"]) => {
    if (!userId || !active) return false;
    const length = [...content].length;
    if (length > NEXUS_MESSAGE_LIMIT) {
      flash(
        `Zu lang: ${length.toLocaleString("de-DE")} von ${NEXUS_MESSAGE_LIMIT.toLocaleString("de-DE")} Zeichen.`,
      );
      return false;
    }
    const entry = createNexusOutgoing(userId, active, content, replyTo?.id ?? null, image);
    followsLatest.current = true;
    setAwayFromLatest(false);
    setUnreadMark(null);
    setReplyTo(null);
    changeOutbox(userId, (entries) => [...entries, entry]);
    deliver(entry);
    return true;
  };

  const onSend = (text?: string) => {
    const content = (text ?? draft).trim();
    if (!content || !send(content) || text !== undefined || !userId || !active) return;
    // The text is kept in the outbox until it is confirmed, so the field is free at once.
    draftRef.current = "";
    setDraft("");
    saveDraft(userId, active.kind, active.id, "");
  };

  const discardOutgoing = useCallback(
    (entry: NexusOutgoing) => {
      changeOutbox(entry.owner, (entries) =>
        entries.filter((known) => known.message.id !== entry.message.id),
      );
      if (entry.image?.path)
        void discardUnsentImage(entry.message.id, entry.image.path).catch(() => undefined);
    },
    [changeOutbox],
  );

  useEffect(() => {
    const onOnline = () =>
      outboxRef.current.filter((entry) => entry.status === "failed").forEach(deliver);
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [deliver]);

  const onAttachFile = async (file: File) => {
    if (!userId || !active || !social || uploading) return;
    const target = active;
    setUploading(true);
    try {
      const prepared = await prepareChatFile(file);
      if (!sameNexusConversation(target, activeRef.current)) {
        flash("Datei nicht gesendet, weil du den Chat gewechselt hast.");
        return;
      }
      send("", { ...prepared, url: URL.createObjectURL(prepared.blob) });
    } catch (error) {
      flash(error instanceof Error ? error.message : "Die Datei konnte nicht gesendet werden.");
    } finally {
      setUploading(false);
    }
  };

  const onAttachImage = async (file: File) => {
    if (!userId || !active || mode !== "supabase" || uploading) return;
    const target = active;
    setUploading(true);
    try {
      const prepared = await prepareChatImage(file);
      // Preparing a large photo takes a moment; it must not end up in another chat.
      if (!sameNexusConversation(target, activeRef.current)) {
        flash("Bild nicht gesendet, weil du den Chat gewechselt hast.");
        return;
      }
      send("", { ...prepared, url: URL.createObjectURL(prepared.blob) });
    } catch (error) {
      flash(error instanceof Error ? error.message : "Das Bild konnte nicht gesendet werden.");
    } finally {
      setUploading(false);
    }
  };

  const leaveChat = () => {
    if (!userId) return;
    setInfoOpen(false);
    setActive(null);
    setConversationBatch(null);
    setMobileListOpen(true);
    void loadLists(userId).catch(() => undefined);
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
  const visibleDms = sortedDms.filter(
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

  const describeChat = (kind: "room" | "dm", id: string) => {
    const summary =
      mode === "local"
        ? chatRowSummary(
            userId
              ? loadChatStore(userId).messages.filter(
                  (message) => (kind === "room" ? message.room_id : message.conversation_id) === id,
                )
              : [],
            userId ?? "",
            prefs?.lastRead[`${kind}:${id}`],
          )
        : previews[`${kind}:${id}`];
    const failed = !!summary && "error" in summary && summary.error;
    const latest = summary?.latest;
    return {
      latest,
      unread: summary?.unread,
      text: latest
        ? plainNexusText(latest.content).trim() ||
          (latest.attachment_url === null
            ? "Nachricht zurückgezogen"
            : /\.(pdf|txt)$/.test(latest.attachment_url ?? "")
              ? "Datei"
              : "Bild")
        : !summary
          ? "Vorschau wird geladen"
          : failed
            ? "Vorschau nicht verfügbar"
            : "Noch keine Nachrichten",
      unknown: !summary
        ? ("loading" as const)
        : summary.unread === null
          ? ("failed" as const)
          : undefined,
    };
  };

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
            avatar={<MiraMark onLight />}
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
          const { latest, unread, text, unknown } = describeChat("room", r.id);
          return (
            <NexusInboxRow
              key={r.id}
              id={r.id}
              title={r.name}
              preview={text}
              sender={
                latest && latest.user_id === userId
                  ? "Du"
                  : names[latest?.user_id ?? ""]?.split(" ")[0]
              }
              time={latest?.created_at}
              unread={unread}
              unknown={unknown}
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
        {dmsFailed && !roomQuery && roomFilter !== "favorites" && userId && (
          <p className="nx-none" role="alert">
            Direktnachrichten konnten nicht geladen werden.
            <button type="button" onClick={() => void loadLists(userId).catch(() => undefined)}>
              Erneut versuchen
            </button>
          </p>
        )}
        {dmBatch?.owner === userId && dms.length === 0 && !roomQuery && roomFilter === "all" && (
          <p className="nx-none">
            Noch keine Direktnachrichten.
            <button type="button" onClick={() => setDmPickerOpen(true)}>
              Gespräch starten
            </button>
          </p>
        )}
        {visibleDms.map((d) => {
          const { latest, unread, text, unknown } = describeChat("dm", d.id);
          return (
            <NexusInboxRow
              key={d.id}
              id={d.other_id || d.id}
              title={d.other_name}
              preview={text}
              sender={latest && latest.user_id === userId ? "Du" : undefined}
              time={latest?.created_at}
              unread={unread}
              unknown={unknown}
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
                  <MiraMark onLight />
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
                    <span>{plainNexusText(p.content) || p.attachment_name || "Anhang"}</span>
                  </button>
                ))}
              </div>
            )}

            <div
              ref={messageListRef}
              className="sport-chat-message-list nx-thread"
              data-paper={paper}
              onScroll={(event) => {
                const { scrollTop } = event.currentTarget;
                // Turning the device or opening the menu changes the height. Only scrolling up
                // means that somebody wants to leave the end.
                const wentUp = scrollTop < lastScrollTop.current - 1;
                lastScrollTop.current = scrollTop;
                const near =
                  nexusNearLatest(event.currentTarget) || (followsLatest.current && !wentUp);
                followsLatest.current = near;
                setAwayFromLatest(!near);
                // Older messages are ready before the finger reaches the top.
                if (scrollTop < 600 && !near && !loadingOlder) void loadOlder();
              }}
              tabIndex={0}
              aria-label="Nachrichtenverlauf"
            >
              <div className="nx-thread-inner" data-room={manyPeople || undefined}>
                {!shown.length && (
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
                {conversationReady && !conversationBatch?.complete && messages.length > 0 && (
                  <div className="nx-older">
                    {loadingOlder === "busy" ? (
                      <span className="nx-dots" role="status" aria-label="Ältere Nachrichten laden">
                        <i />
                        <i />
                        <i />
                      </span>
                    ) : (
                      <button type="button" onClick={() => void loadOlder()}>
                        {loadingOlder === "failed"
                          ? "Nicht geladen. Erneut versuchen"
                          : "Ältere Nachrichten laden"}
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
                    {groupNexusAlbums(day.bubbles, unreadId).map((group) => {
                      const rows = group.map(({ message: m, first, last }) => {
                        const reply = m.reply_to_id ? messageById.get(m.reply_to_id) : null;
                        const outgoing = pendingById.get(m.id);
                        return (
                          <Fragment key={m.id}>
                            {m.id === unreadId && (
                              <p id="nx-unread" className="nx-unread">
                                <span>{nexusUnreadLabel(unreadMark?.count ?? 1).long}</span>
                              </p>
                            )}
                            <NexusMessageRow
                              message={m}
                              author={authorName(m)}
                              own={m.user_id === userId}
                              room={manyPeople}
                              first={first || m.id === unreadId}
                              last={last}
                              fresh={arrivals.current.fresh.has(m.id)}
                              pinned={!!prefs?.pinnedMessageIds.includes(m.id)}
                              menuOpen={menu?.message.id === m.id}
                              reply={reply}
                              replyAuthor={reply ? authorName(reply) : ""}
                              imageUrl={
                                outgoing?.image?.url ??
                                (m.attachment_url ? imageUrls[m.attachment_url] : undefined)
                              }
                              reactions={reactionGroups.get(m.id) ?? NO_REACTIONS}
                              outgoing={outgoing}
                              onMenu={openMessageMenu}
                              onReply={setReplyTo}
                              onReact={react}
                              onOpenMessage={openQuoted}
                              onOpenImage={openImage}
                              onRetry={deliver}
                              onDiscard={discardOutgoing}
                            />
                          </Fragment>
                        );
                      });
                      if (group.length === 1) return rows;
                      const { id, user_id } = group[0].message;
                      return (
                        <div
                          key={`album-${id}`}
                          className="nx-album"
                          role="group"
                          aria-label={`${group.length} Bilder`}
                          data-own={user_id === userId || undefined}
                          data-room={(manyPeople && user_id !== userId) || undefined}
                        >
                          {rows}
                        </div>
                      );
                    })}
                  </section>
                ))}
                {readText && <p className="nx-read">{readText}</p>}
              </div>
            </div>
            <div className="nx-latest">
              {awayFromLatest && (
                <button
                  type="button"
                  onClick={jumpToLatest}
                  aria-label={
                    newBelow ? `Neueste Nachrichten, ${newBelow} neue` : "Neueste Nachrichten"
                  }
                >
                  <ChevronDown aria-hidden="true" />
                  {newBelow > 0 && (
                    <i key={newBelow} className="nx-badge" aria-hidden="true">
                      {nexusUnreadLabel(newBelow).short}
                    </i>
                  )}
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
              onAttachFile={social ? (file) => void onAttachFile(file) : undefined}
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
          favoriteReady={conversationReady && messages.some((m) => m.id === menu.message.id)}
          myReactions={(reactionGroups.get(menu.message.id) ?? NO_REACTIONS)
            .filter((group) => group.mine)
            .map((group) => group.emoji)}
          canEdit={menu.message.user_id === userId && !editing}
          canDelete={menu.message.user_id === userId && !deletingMessage}
          onClose={() => setMenu(null)}
          onReact={(emoji) => react(menu.message, emoji)}
          onReply={() => setReplyTo(menu.message)}
          onCopy={() => void copyMessage(menu.message)}
          onRoomTask={
            mode === "supabase" &&
            active?.kind === "room" &&
            menu.message.room_id === active.id &&
            !menu.message.conversation_id &&
            !!menu.message.content.trim()
              ? () => void proposeRoomTask(menu.message)
              : undefined
          }
          onPin={() => setPrefs(togglePinMessage(userId, menu.message.id))}
          onEdit={() => {
            if (active) setEditing({ message: menu.message, owner: userId, target: active });
          }}
          onDelete={() => void confirmAndDeleteMessage(menu.message.id)}
          onWithdraw={
            social &&
            (menu.message.user_id === userId || (activeGroup && activeGroup.role !== "member"))
              ? () => void withdraw(menu.message)
              : undefined
          }
          onReport={
            social && menu.message.user_id !== userId
              ? () => setReporting({ scope: scrollScope, id: menu.message.id })
              : undefined
          }
        />
      )}
      {active && userId && !miraOpen && (
        <NexusChatInfo
          open={infoOpen}
          onOpenChange={setInfoOpen}
          id={dmPeer?.id ?? active.id}
          title={headerTitle}
          kindLabel={active.kind === "room" ? "Raum" : activeGroup ? "Gruppe" : "Direktnachricht"}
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
          {infoOpen && conversationReady && (
            <NexusTogether
              key={scrollScope}
              owner={userId}
              peer={dmPeer?.id}
              conversationId={active.kind === "dm" ? active.id : undefined}
              groupConversationId={mode === "supabase" && activeGroup ? active.id : undefined}
              messages={messages.filter((m) =>
                active.kind === "room"
                  ? m.room_id === active.id && !m.conversation_id
                  : m.conversation_id === active.id && !m.room_id,
              )}
              complete={conversationBatch?.complete === true}
              onJump={(id) => {
                if (
                  ownerRef.current !== userId ||
                  !sameNexusConversation(activeRef.current, active)
                )
                  return;
                setInfoOpen(false);
                requestAnimationFrame(() => {
                  if (
                    ownerRef.current === userId &&
                    sameNexusConversation(activeRef.current, active)
                  )
                    scrollToMessage(id);
                });
              }}
              onMedia={() => {
                setInfoOpen(false);
                setSearchOpen(false);
                setMediaScope(scrollScope);
              }}
              blocked={!!draft || draftBusy || !!editing || listening || uploading}
              draft={(text) => {
                if (
                  ownerRef.current !== userId ||
                  !sameNexusConversation(activeRef.current, active) ||
                  draftRef.current ||
                  draftBusy ||
                  editing ||
                  listening ||
                  uploading
                )
                  return;
                changeDraft(text);
                setInfoOpen(false);
              }}
            />
          )}
          <label className="flex flex-wrap items-center justify-between gap-2 p-3">
            Chat-Hintergrund
            <select
              className="rounded-lg bg-muted p-2"
              value={paper}
              onChange={(event) => {
                const value = background(event.target.value);
                try {
                  localStorage.setItem(wallpaperKey, value);
                  setWall({ key: wallpaperKey, value, failed: false });
                } catch {
                  setWall({ key: wallpaperKey, value: paper, failed: true });
                }
              }}
            >
              {Object.entries(backgrounds).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {active.kind === "dm" && dmPeer && conversationReady && infoOpen && (
            <SharedInterests
              key={scrollScope}
              name={dmPeer.name}
              values={sharedInterests(messages, active.id, dmPeer.id)}
              blocked={!!draft || draftBusy || !!editing || listening || uploading}
              insert={(text) => {
                if (!draftRef.current && text) {
                  changeDraft(text);
                  setInfoOpen(false);
                }
              }}
            />
          )}
          {wall.key === wallpaperKey && wall.failed && (
            <p role="status">Hintergrund konnte nicht gelesen oder gespeichert werden.</p>
          )}
          {conversationReady && (
            <NexusFavoritesPanel
              userId={userId}
              target={active}
              messages={messages}
              complete={conversationBatch?.complete === true}
              loadingOlder={loadingOlder === "busy"}
              canLoadOlder={messages.length > 0}
              onLoadOlder={() => void loadOlder()}
              onJump={(id) => {
                if (
                  ownerRef.current !== userId ||
                  !sameNexusConversation(activeRef.current, active) ||
                  !messages.some((m) => m.id === id)
                )
                  return;
                setInfoOpen(false);
                setMediaScope("");
                setSearchOpen(false);
                requestAnimationFrame(() => {
                  if (
                    ownerRef.current === userId &&
                    sameNexusConversation(activeRef.current, active)
                  )
                    scrollToMessage(id);
                });
              }}
            />
          )}
          {infoOpen && conversationReady && mode === "supabase" && (
            <NexusSharedPins
              key={userId + ":" + active.kind + ":" + active.id}
              owner={userId}
              target={active}
              messages={messages}
            />
          )}
          {infoOpen &&
            conversationReady &&
            mode === "supabase" &&
            active.kind === "dm" &&
            dmPeer && (
              <NexusFriendGoals
                key={userId + ":" + active.id}
                owner={userId}
                peer={dmPeer.id}
                conversationId={active.id}
                messages={messages}
                pending={outbox
                  .filter(
                    (entry) =>
                      entry.owner === userId && sameNexusConversation(entry.target, active),
                  )
                  .map((entry) => entry.message.content)}
                complete={conversationBatch?.complete === true}
                onSend={(content) => {
                  if (
                    ownerRef.current !== userId ||
                    !sameNexusConversation(activeRef.current, active) ||
                    !dmsRef.current.some((dm) => dm.id === active.id && dm.other_id === dmPeer.id)
                  )
                    return false;
                  return send(content);
                }}
              />
            )}
          {active.kind === "room" && (
            <RoomTools
              key={active.id}
              userId={userId}
              roomId={active.id}
              roomName={headerTitle}
              mode={mode}
            />
          )}
          {social && activeGroup && (
            <GroupTools
              key={active.id}
              userId={userId}
              groupId={active.id}
              onChanged={() => void loadLists(userId).catch(() => undefined)}
              onLeft={leaveChat}
            />
          )}
          {social && dmPeer && (
            <BlockPerson key={dmPeer.id} person={dmPeer} onBlocked={leaveChat} />
          )}
        </NexusChatInfo>
      )}
      <Dialog.Root
        open={!!reporting && reporting.scope === scrollScope}
        onOpenChange={(open) => !open && setReporting(null)}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="nx-sheet-backdrop" />
          <Dialog.Content className="nx-sheet" aria-describedby={undefined}>
            <Dialog.Close className="nx-icon nx-sheet-close" aria-label="Schließen">
              <X aria-hidden="true" />
            </Dialog.Close>
            <Dialog.Title>Nachricht melden</Dialog.Title>
            {reporting && (
              <ReportContent
                kind="message"
                target={reporting.id}
                open
                onDone={() => setReporting(null)}
              />
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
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
              <>
                <FriendDmPicker userId={userId} onOpen={(id) => void onOpenFriendDm(id)} />
                {social && <NewGroup userId={userId} onOpen={(id) => void onOpenFriendDm(id)} />}
              </>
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
