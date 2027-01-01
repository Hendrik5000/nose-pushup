import { LineField } from "@/components/alo/AloLineField";
import { priorityTasks } from "@/lib/alo-ui";
import {
  attachmentByteLength,
  attachmentTextPreview,
  formatAttachmentSize,
  readAttachment,
  filterAttachmentRecords,
  sortAttachmentRecords,
  type AttachmentFilter,
} from "@/lib/alo-attachments";
import { useCallback, useEffect, useState, useRef } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Search,
  Layers,
  Plus,
  CalendarDays,
  ShieldCheck,
  Zap,
  ChevronDown,
  Paperclip,
  NotebookPen,
  Wrench,
  Star,
  X,
  Check,
  Trash2,
  Undo2,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { FocusModeCard } from "@/components/alo/FocusModeCard";
import {
  normalizeFocusState,
  shouldFilterFocusDistractions,
  type FocusState,
} from "@/lib/focus-mode";
import { TodayOverviewCard } from "@/components/alo/TodayOverviewCard";
import { PersonalCalendar } from "@/components/alo/PersonalCalendar";
import { PersonalTools } from "@/components/alo/PersonalTools";
import { KnowledgeLinks } from "@/components/alo/KnowledgeLinks";
import {
  ALO_EVENT,
  ALO_REMOTE_EVENT,
  cloudEnabled,
  getAloOwner,
  getAloOwnerEpoch,
  listAlo,
  localDay,
  putAlo,
  readRecords,
  removeAlo,
  resolveConflict,
  signalAlo,
  safeLink,
  type AloRecord,
} from "@/lib/alo-store";
import { getSyncState, SYNC_EVENT, syncAlo } from "@/lib/alo-sync";
import { rememberRecentTool } from "@/lib/recent-tool-history";
import {
  applyRemoteOpenCommand,
  getRemoteDeviceId,
  remoteDeviceDisplayName,
  REMOTE_COMMAND_POLL_MS,
} from "@/lib/alo-remote";
import { claimRemoteCommands, registerRemoteDevice } from "@/lib/remote.functions";
import { readLocal, writeLocal } from "@/lib/local-store";
import { loadRoomsForUser, loadMessages, type LocalRoom } from "@/lib/chat-backend";
import { aggregateUnread, loadChatPrefs } from "@/lib/chat-extras";
import { GlobalSearch } from "./GlobalSearch";
import { openAloTool, type AloToolId } from "@/lib/alo-tools";
import { AloTaskChecklist, AloTaskChecklistProgress } from "./AloTaskChecklist";
import { patchTaskChecklist } from "@/lib/alo-task-checklist";
import { AloTaskEstimate, AloTaskTimeFilter } from "./AloTaskEstimate";
import { matchesTaskTime, patchTaskEstimate } from "@/lib/alo-task-estimate";
import { AloTaskWaiting } from "./AloTaskWaiting";
import { AloTaskDependency } from "./AloTaskDependency";
import {
  patchTaskDependency,
  resolveTaskDependency,
  taskDependency,
} from "@/lib/alo-task-dependency";
import { isTaskWaiting, patchTaskWait } from "@/lib/alo-task-wait";
import { compareTaskGroups, TASK_GROUPS, taskDay, taskGroup } from "@/lib/alo-task-groups";
import { offerUndo } from "@/lib/undo";
import { SwipeRow } from "@/components/alo/SwipeRow";
import { UndoBar } from "./UndoBar";
import { AloTaskReminder } from "./AloTaskReminder";
import { AloRoutines } from "./AloRoutines";
import { lazyPart } from "./lazy-part";
import { SocialArea } from "@/components/social/SocialArea";
import { runDueRoutines } from "@/lib/alo-routines";
import { AloTaskSummary } from "./AloTaskSummary";
import { AloTaskPriority } from "./AloTaskPriority";
import { AloTaskHistoryFilter } from "./AloTaskHistoryFilter";
import { AloTaskConflict } from "./AloTaskConflict";
import { AloTaskLink } from "./AloTaskLink";
import { parsePrivateTaskHash } from "@/lib/alo-task-link";
import { unchangedTaskConflict } from "@/lib/alo-task-conflict";
import {
  matchesCompletionFilter,
  patchTaskCompletion,
  taskCompletionAt,
  taskCompletionLabel,
  type CompletionFilter,
} from "@/lib/alo-task-completion";
import {
  compareTaskPriorities,
  patchTaskPriority,
  taskPriorityLabel,
} from "@/lib/alo-task-priority";
import { patchTaskReminder, type DeviceReminderState } from "@/lib/alo-task-reminder";
import { taskNotificationsEnabled, isTaskNotificationLocation } from "@/lib/task-notifications";
import {
  collectNoteTags,
  findNoteTextMatches,
  noteParagraphs,
  matchesNoteFilters,
  MAX_NOTE_TAGS,
  normalizeNoteTag,
  notePreview,
  noteTagKey,
  readNoteTags,
  sortNoteRecords,
} from "@/lib/alo-note-list";
import "./alo-note-list.css";
import {
  copyShortcutDraft,
  matchesShortcutTitle,
  matchesShortcutTarget,
  shortcutFormBody,
  unchangedShortcut,
} from "@/lib/alo-shortcut-edit";
import { QuickCapture } from "./QuickCapture";
import { AloPrivacy } from "./AloPrivacy";
import { ContentActions } from "./ContentActions";
import { MiraHandoff } from "./MiraHandoff";
import { scrollMotion } from "@/lib/alo-motion";
import "@/alo-workspace.css";

const SharedLists = lazyPart(() =>
  import("@/components/social/SharedLists").then((part) => part.SharedLists),
);
const AREA_LABELS: Record<string, string> = {
  all: "Alo",
  nose: "Training",
  mira: "Mira",
  nexus: "Nexus",
};
type TaskOpenRequest = { id: string; userId: string; epoch: number };
type Tab =
  | "menu"
  | "today"
  | "search"
  | "capture"
  | "collections"
  | "shortcuts"
  | "privacy"
  | "personal-tools";
/** Alo 1.233: zuletzt genutzter Arbeitsbereich-Reiter (Kontext-Erhalt beim App-Wechsel). */
const WORKSPACE_LAST_TAB_KEY = "workspace-last-tab";
const TABS = [
  { id: "today", label: "Tagesübersicht", icon: CalendarDays },
  { id: "search", label: "Überall suchen", icon: Search },
  { id: "capture", label: "Schnell speichern", icon: Plus },
  { id: "collections", label: "Sammlungen", icon: Layers },
  { id: "shortcuts", label: "Schnellaktionen", icon: Zap },
  { id: "privacy", label: "Daten & Datenschutz", icon: ShieldCheck },
  { id: "personal-tools", label: "Persönliche Werkzeuge", icon: Wrench },
] as const;
const MENU_LABELS: Record<(typeof TABS)[number]["id"], string> = {
  today: "Heute",
  search: "Suchen",
  capture: "Speichern",
  collections: "Sammlungen",
  shortcuts: "Aktionen",
  privacy: "Datenschutz",
  "personal-tools": "Werkzeuge",
};
const toolHints = {
  today: "Aufgaben, Chats & Fokus",
  search: "Alle Bereiche durchsuchen",
  capture: "Notiz, Link oder Datei",
  collections: "Notizen ordnen",
  shortcuts: "Eigene Abläufe starten",
  privacy: "Freigaben & Sicherung",
  "personal-tools": "Finanzen & Lernkarten",
};
export function AloWorkspace({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const launcher = useRef<HTMLElement | null>(null);
  const pendingTool = useRef<{ id: AloToolId; start?: string; epoch: number } | null>(null);
  const openNow = useRef(false);
  useEffect(() => {
    openNow.current = open;
  }, [open]);
  /** Where the focus goes back to. Pressing Ctrl+K again inside the open window keeps the first place. */
  const rememberLauncher = useCallback(() => {
    if (openNow.current) return;
    const focused = document.activeElement;
    launcher.current = focused instanceof HTMLElement ? focused : null;
  }, []);
  const [taskTarget, setTaskTarget] = useState<TaskOpenRequest | null>(null);
  const [tab, setTab] = useState<Tab>("menu");
  const [searchSeed, setSearchSeed] = useState({ query: "", id: 0, userId: "", epoch: 0 });
  useEffect(() => {
    if (!open || tab !== "search")
      setSearchSeed((current) =>
        current.query ? { ...current, query: "", id: current.id + 1 } : current,
      );
  }, [open, tab]);
  const [recentOwnerEpoch] = useState(getAloOwnerEpoch);
  useEffect(() => {
    if (open) rememberRecentTool(userId, recentOwnerEpoch, tab);
  }, [open, tab, userId, recentOwnerEpoch]);
  useEffect(() => {
    const request = (id: string) => {
      if (getAloOwner() !== userId) return;
      rememberLauncher();
      setTaskTarget({ id, userId, epoch: getAloOwnerEpoch() });
      setTab("today");
      setOpen(true);
    };
    const showTask = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.userId !== userId || typeof detail.id !== "string" || !detail.id) return;
      if (getAloOwner() !== userId) return;
      event.preventDefault();
      request(detail.id);
    };
    // Mira shows where something she saved is kept.
    const showTab = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.userId !== userId || getAloOwner() !== userId) return;
      const target = TABS.find((one) => one.id === detail.tab);
      if (!target) return;
      event.preventDefault();
      rememberLauncher();
      setTaskTarget(null);
      setTab(target.id);
      setOpen(true);
    };
    const fromLocation = () => {
      const id = parsePrivateTaskHash(window.location.pathname, window.location.hash);
      if (id) {
        if (getAloOwner() !== userId) return;
        // Remove the private reference from the address after consumption, never from copied links.
        try {
          window.history.replaceState(
            window.history.state,
            "",
            window.location.pathname + window.location.search + "#alo-aufgaben",
          );
        } catch {
          /* still validate locally */
        }
        request(id);
      } else if (isTaskNotificationLocation(window.location.pathname, window.location.hash)) {
        rememberLauncher();
        setTaskTarget(null);
        setTab("today");
        setOpen(true);
      }
    };
    fromLocation();
    window.addEventListener("alo-open-task", showTask);
    window.addEventListener("alo-open-workspace", showTab);
    window.addEventListener("hashchange", fromLocation);
    return () => {
      window.removeEventListener("alo-open-task", showTask);
      window.removeEventListener("alo-open-workspace", showTab);
      window.removeEventListener("hashchange", fromLocation);
    };
  }, [userId, rememberLauncher]);
  const [, refresh] = useState(0);
  const [error, setError] = useState("");
  // Routines run while Alo is open: at the start and when it comes back to the front.
  useEffect(() => {
    const run = () => {
      if (document.visibilityState !== "visible" || getAloOwner() !== userId) return;
      try {
        runDueRoutines(userId);
      } catch {
        // The list of routines itself says that it cannot be read.
      }
    };
    run();
    document.addEventListener("visibilitychange", run);
    return () => document.removeEventListener("visibilitychange", run);
  }, [userId]);
  useEffect(() => {
    if (open && tab !== "menu") writeLocal(WORKSPACE_LAST_TAB_KEY, tab);
  }, [open, tab]);
  // Alo 1.260 Fernbedienung: Dieses Gerät meldet sich bei den anderen und
  // führt empfangene „open“-Befehle aus, solange Alo im Vordergrund läuft.
  useEffect(() => {
    const deviceId = getRemoteDeviceId();
    if (!deviceId) return;
    let executing = false;
    // Ohne Netz entfällt eine Runde; nur echte Programmfehler gehören in die Fehlerberichte.
    const announce = () => {
      void registerRemoteDevice({ data: { deviceId, label: remoteDeviceDisplayName() } }).catch(
        () => undefined,
      );
    };
    const claim = async () => {
      if (executing || document.visibilityState !== "visible" || !navigator.onLine) return;
      const result = await claimRemoteCommands({ data: { deviceId } }).catch(() => null);
      if (!result?.available || result.routes.length === 0) return;
      executing = true;
      const next = result.routes[0];
      if (next) applyRemoteOpenCommand(next);
    };
    announce();
    const interval = window.setInterval(claim, REMOTE_COMMAND_POLL_MS);
    window.addEventListener("focus", claim);
    window.addEventListener("online", announce);
    document.addEventListener("visibilitychange", claim);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", claim);
      window.removeEventListener("online", announce);
      document.removeEventListener("visibilitychange", claim);
    };
  }, []);
  useEffect(() => {
    const update = () => refresh((n) => n + 1);
    const launch = (e: Event) => {
      rememberLauncher();
      const next = (e as CustomEvent<Tab>).detail;
      if (next === "menu" || TABS.some((t) => t.id === next)) {
        // Alo 1.233: Generisches Öffnen stellt den zuletzt genutzten Bereich
        // wieder her, damit der Kontext beim Wechsel zwischen Apps erhalten bleibt.
        const saved = next === "menu" ? readLocal<Tab | null>(WORKSPACE_LAST_TAB_KEY, null) : null;
        setTab(saved && saved !== "menu" && TABS.some((t) => t.id === saved) ? saved : next);
        if (next !== "menu") writeLocal(WORKSPACE_LAST_TAB_KEY, next);
      }
      setOpen(true);
    };
    const launchSpotlight = (event: Event) => {
      const detail = (event as CustomEvent<{ userId: string; epoch: number; query: string }>)
        .detail;
      if (
        detail?.userId !== userId ||
        getAloOwner() !== userId ||
        detail.epoch !== getAloOwnerEpoch() ||
        typeof detail.query !== "string"
      )
        return;
      rememberLauncher();
      setSearchSeed((current) => ({
        query: detail.query.slice(0, 120),
        id: current.id + 1,
        userId: detail.userId,
        epoch: detail.epoch,
      }));
      setTab("search");
      setOpen(true);
    };
    const storage = (e: StorageEvent) => {
      if (e.key?.startsWith("alo-") || e.key?.startsWith("np-chat-drafts")) {
        update();
        window.dispatchEvent(new Event(ALO_REMOTE_EVENT));
      }
    };
    const openLauncher = () => {
      rememberLauncher();
      setTab("search");
      setOpen(true);
    };
    const keydown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openLauncher();
        return;
      }
      // PC-Dashboard-Bedienung: "/" öffnet die Suche — nur außerhalb von Eingabefeldern.
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        !e.defaultPrevented
      ) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        openLauncher();
      }
    };
    window.addEventListener(ALO_EVENT, update);
    window.addEventListener(ALO_REMOTE_EVENT, update);
    window.addEventListener(SYNC_EVENT, update);
    window.addEventListener("alo-open", launch);
    window.addEventListener("alo-open-spotlight", launchSpotlight);
    window.addEventListener("storage", storage);
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener(ALO_EVENT, update);
      window.removeEventListener(ALO_REMOTE_EVENT, update);
      window.removeEventListener(SYNC_EVENT, update);
      window.removeEventListener("alo-open", launch);
      window.removeEventListener("alo-open-spotlight", launchSpotlight);
      window.removeEventListener("storage", storage);
      window.removeEventListener("keydown", keydown);
    };
  }, [rememberLauncher, userId]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const sync = () => {
      void syncAlo(userId);
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(sync, 900);
    };
    window.addEventListener(ALO_EVENT, schedule);
    window.addEventListener("online", sync);
    window.addEventListener("focus", sync);
    const interval = setInterval(sync, 30000);
    sync();
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener(ALO_EVENT, schedule);
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", sync);
    };
  }, [userId]);
  let rows: AloRecord[] = [];
  let taskConflicts: AloRecord[] = [];
  try {
    const records = readRecords(userId);
    rows = records.filter((r) => !r.deleted);
    taskConflicts = records.filter((r) => r.kind === "task" && r.conflict);
  } catch (e) {
    if (!error)
      queueMicrotask(() => setError(e instanceof Error ? e.message : "Alo-Speicher nicht lesbar."));
  }
  const sync = getSyncState();
  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (!value) setTaskTarget(null);
        }}
      >
        <DialogContent
          className="alo-dialog alo-workspace"
          data-view={tab}
          onOpenAutoFocus={(event) => {
            if (taskTarget?.userId === userId && taskTarget.epoch === getAloOwnerEpoch())
              event.preventDefault();
          }}
          onCloseAutoFocus={(e) => {
            if (launcher.current?.isConnected) {
              e.preventDefault();
              launcher.current.focus();
            }
            // Open the next dialog only after this one has returned focus.
            const next = pendingTool.current;
            pendingTool.current = null;
            if (next && getAloOwner() === userId && getAloOwnerEpoch() === next.epoch)
              openAloTool(next.id, next.start);
          }}
        >
          <header className="ws-header">
            {tab !== "menu" && (
              <button
                type="button"
                aria-label="Alle – zurück zum Plus-Menü"
                onClick={() => setTab("menu")}
              >
                <Layers size={19} />
                <span>Alle</span>
              </button>
            )}
            <DialogTitle>
              {tab === "menu" ? "Alo · Plus-Menü" : TABS.find((t) => t.id === tab)?.label}
            </DialogTitle>
            <DialogDescription>
              {cloudEnabled(userId)
                ? sync.message
                : "Nur auf diesem Gerät · Cloud-Synchronisierung aus"}
            </DialogDescription>
          </header>
          <div key={tab} className="alo-workspace-content">
            {error ? (
              <p role="alert">{error}</p>
            ) : (
              <>
                {tab === "menu" && (
                  <div className="alo-command-list">
                    {[TABS[2], TABS[1], TABS[0], ...TABS.slice(3)].map((t) => (
                      <button
                        data-tool={t.id}
                        key={t.id}
                        aria-label={t.label}
                        onClick={() => setTab(t.id)}
                      >
                        <t.icon size={20} aria-hidden="true" />
                        <span>
                          {MENU_LABELS[t.id]}
                          <small>{toolHints[t.id]}</small>
                        </span>
                        <span aria-hidden="true">→</span>
                      </button>
                    ))}
                  </div>
                )}
                {tab === "today" && (
                  <Today
                    key={userId + ":" + getAloOwnerEpoch()}
                    userId={userId}
                    rows={rows}
                    taskConflicts={taskConflicts}
                    openRequest={taskTarget}
                    onRequestHandled={(request) =>
                      setTaskTarget((current) => (current === request ? null : current))
                    }
                    onCapture={() => setTab("capture")}
                    onNavigate={() => setOpen(false)}
                  />
                )}
                {tab === "search" && (
                  <GlobalSearch
                    key={searchSeed.id}
                    initialQuery={
                      searchSeed.userId === userId && searchSeed.epoch === getAloOwnerEpoch()
                        ? searchSeed.query
                        : ""
                    }
                    userId={userId}
                    onNavigate={() => setOpen(false)}
                    onPrivacy={() => setTab("privacy")}
                    onOpenAlo={setTab}
                    onOpenTool={(id, start) => {
                      if (getAloOwner() !== userId) return;
                      pendingTool.current = { id, start, epoch: getAloOwnerEpoch() };
                      setOpen(false);
                    }}
                  />
                )}
                {tab === "capture" && <QuickCapture userId={userId} />}
                {tab === "collections" && (
                  <Collections
                    key={userId}
                    userId={userId}
                    rows={rows}
                    onNavigate={() => setOpen(false)}
                  />
                )}
                {tab === "shortcuts" && (
                  <Shortcuts
                    key={userId + ":" + getAloOwnerEpoch()}
                    userId={userId}
                    rows={rows}
                    onTab={setTab}
                    onNavigate={() => setOpen(false)}
                  />
                )}
                {tab === "privacy" && <AloPrivacy userId={userId} />}
                {tab === "personal-tools" && <PersonalTools userId={userId} />}
              </>
            )}
          </div>
          <UndoBar />
        </DialogContent>
      </Dialog>
    </>
  );
}
function Today({
  userId,
  rows,
  taskConflicts = rows.filter((row) => row.kind === "task" && row.conflict),
  openRequest = null,
  onRequestHandled,
  onCapture,
  onNavigate,
}: {
  userId: string;
  rows: AloRecord[];
  taskConflicts?: AloRecord[];
  openRequest?: TaskOpenRequest | null;
  onRequestHandled?: (request: TaskOpenRequest) => void;
  onCapture: () => void;
  onNavigate: () => void;
}) {
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [timeBudget, setTimeBudget] = useState<number | null>(null);
  const [completionFilter, setCompletionFilter] = useState<CompletionFilter>("all");
  const [taskOwnerEpoch] = useState(getAloOwnerEpoch);
  const [status, setStatus] = useState("");
  const [chatState, setChatState] = useState<"loading" | "ready" | "error">("loading");
  const [focusFiltered, setFocusFiltered] = useState(
    () =>
      getAloOwner() === userId &&
      shouldFilterFocusDistractions(
        normalizeFocusState(readLocal<FocusState>("focus", { endsAt: null })),
      ),
  );
  const [important, setImportant] = useState<
    Array<{
      room: LocalRoom;
      kind: "room";
      id: string;
      messages: Array<{ created_at: string; user_id: string; content: string }>;
      unread: number;
      text: string;
    }>
  >([]);
  const taskDetails = useRef<HTMLDetailsElement>(null);
  const [dependencyTarget, setDependencyTarget] = useState<string | null>(null);
  const [taskNavigationStatus, setTaskNavigationStatus] = useState("");
  useEffect(() => {
    if (!openRequest) return;
    if (
      openRequest.userId !== userId ||
      openRequest.epoch !== getAloOwnerEpoch() ||
      getAloOwner() !== userId
    ) {
      onRequestHandled?.(openRequest);
      return;
    }
    setTimeBudget(null);
    setCompletionFilter("all");
    setDependencyTarget(openRequest.id);
    onRequestHandled?.(openRequest);
  }, [openRequest, userId, onRequestHandled]);
  useEffect(() => {
    if (dependencyTarget === null) return;
    setTaskNavigationStatus("");
    try {
      if (
        getAloOwner() !== userId ||
        getAloOwnerEpoch() !== taskOwnerEpoch ||
        !resolveTaskDependency(listAlo("task", userId), dependencyTarget)
      )
        throw Error("Aufgabe nicht verfügbar.");
      const input = document.getElementById(`alo-task-${dependencyTarget}`);
      if (!input || !taskDetails.current?.contains(input)) throw Error("Aufgabe nicht verfügbar.");
      taskDetails.current.open = true;
      input.focus({ preventScroll: true });
      input.scrollIntoView({ block: "center", behavior: "instant" });
    } catch {
      setTaskNavigationStatus(
        "Aufgabe nicht verfügbar. Prüfe, ob sie in deinem Konto gespeichert ist.",
      );
      taskDetails.current?.querySelector("summary")?.focus();
    } finally {
      setDependencyTarget(null);
    }
  }, [dependencyTarget, userId, taskOwnerEpoch]);
  const [now, setNow] = useState(Date.now());
  const tasks = rows.filter((r) => r.kind === "task" && !r.conflict);
  const today = localDay(new Date(now));
  let reminderDeviceState: DeviceReminderState = "unavailable";
  try {
    reminderDeviceState = !taskNotificationsEnabled(window.localStorage, userId)
      ? "disabled"
      : !("Notification" in window)
        ? "unsupported"
        : Notification.permission === "granted"
          ? "enabled"
          : Notification.permission;
  } catch {
    // Preferences may not be readable. Do not promise delivery.
  }
  const waitingTasks = tasks
    .filter((task) => isTaskWaiting(task.body, today))
    .sort(compareTaskPriorities);
  const activeTasks = tasks.filter((task) => !isTaskWaiting(task.body, today));
  const visibleTasks = activeTasks.filter((task) => matchesTaskTime(task, timeBudget));
  const baseDisplayTasks = [
    ...visibleTasks.sort(
      (a, b) =>
        compareTaskGroups(a.body, b.body, today) ||
        compareTaskPriorities(a, b) ||
        (taskDay(a.body) ?? "9").localeCompare(taskDay(b.body) ?? "9"),
    ),
    ...(timeBudget === null ? waitingTasks : []),
  ].sort((a, b) => compareTaskGroups(a.body, b.body, today));
  const displayTasks =
    completionFilter === "all"
      ? baseDisplayTasks
      : tasks
          .filter((task) => matchesCompletionFilter(task, completionFilter, now))
          .sort((a, b) =>
            (taskCompletionAt(b.body) ?? "").localeCompare(taskCompletionAt(a.body) ?? ""),
          );
  const unknownCompletionCount = tasks.filter((task) =>
    matchesCompletionFilter(task, "unknown", now),
  ).length;
  useEffect(() => {
    const resetForTask = (event: Event) => {
      if ((event as CustomEvent).detail?.userId === userId) {
        setTimeBudget(null);
        setCompletionFilter("all");
      }
    };
    const resetForNotification = () => {
      if (isTaskNotificationLocation(window.location.pathname, window.location.hash)) {
        setTimeBudget(null);
        setCompletionFilter("all");
      }
    };
    window.addEventListener("alo-open-task", resetForTask);
    window.addEventListener("hashchange", resetForNotification);
    return () => {
      window.removeEventListener("alo-open-task", resetForTask);
      window.removeEventListener("hashchange", resetForNotification);
    };
  }, [userId]);
  const upcoming = tasks
    .filter((r) => !r.body.done && typeof r.body.due === "string")
    .sort((a, b) => String(a.body.due).localeCompare(String(b.body.due)));
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (focusFiltered) {
      setImportant([]);
      setChatState("loading");
      return;
    }
    let active = true;
    void (async () => {
      const prefs = loadChatPrefs(userId);
      const rooms = (await loadRoomsForUser(userId)).filter((r) =>
        prefs.favoriteRoomIds.includes(r.id),
      );
      if (!active || getAloOwner() !== userId || getAloOwnerEpoch() !== taskOwnerEpoch) return;
      const results = await Promise.all(
        rooms.map(async (room) => {
          const { messages, available } = await loadMessages(userId, { kind: "room", id: room.id });
          if (!available) throw new Error("Raum derzeit nicht verfügbar");
          return {
            room,
            kind: "room" as const,
            id: room.id,
            messages,
            text: messages.at(-1)?.content ?? "Noch keine Nachrichten",
          };
        }),
      );
      if (active && getAloOwner() === userId && getAloOwnerEpoch() === taskOwnerEpoch) {
        setImportant(aggregateUnread(prefs, results, userId).targets);
        setChatState("ready");
        setStatus(
          rooms.length
            ? "Favorisierte Räume geladen; ungelesene Angaben beziehen sich auf die letzten bis zu 200 Nachrichten."
            : "Markiere Nexus-Räume als Favoriten, um sie hier zu sehen.",
        );
      }
    })().catch(() => {
      if (active) {
        setChatState("error");
        setStatus("Wichtige Chats derzeit nicht erreichbar.");
      }
    });
    return () => {
      active = false;
    };
  }, [userId, focusFiltered, taskOwnerEpoch]);
  const nextTask = priorityTasks(
    rows.filter((row) => row.kind !== "task" || (!row.conflict && !isTaskWaiting(row.body, today))),
    1,
  )[0];
  const add = () => {
    if (!title.trim()) return;
    const parsed = due ? new Date(due) : null;
    if (parsed && !Number.isFinite(parsed.getTime())) {
      setStatus("Datum ungültig.");
      return;
    }
    try {
      putAlo(
        "task",
        {
          title: title.trim(),
          done: false,
          due: parsed?.toISOString() ?? "",
          source: "Tagesübersicht",
        },
        undefined,
        userId,
      );
      setTitle("");
      setDue("");
      setTimeBudget(null);
      setCompletionFilter("all");
      setStatus(
        "Aufgabe gespeichert. Erinnerungen erscheinen in Alo, solange die App geöffnet ist.",
      );
    } catch {
      setStatus("Nicht gespeichert. Gerätespeicher prüfen.");
    }
  };
  const complete = (t: AloRecord, done: boolean) => {
    try {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== taskOwnerEpoch)
        throw Error("Konto gewechselt.");
      const current = listAlo("task", userId).find((row) => row.id === t.id);
      if (!current || current.conflict || !!current.body.done !== !!t.body.done)
        throw Error("Aufgabe hat sich geändert.");
      const stamp = Date.now();
      const body = patchTaskCompletion(current.body, !!t.body.done, done, stamp);
      if (!body) throw Error("Aufgabe hat sich geändert.");
      putAlo("task", body, current.id, userId);
      setNow(stamp);
    } catch {
      setStatus("Änderung nicht gespeichert.");
    }
  };
  const remove = (t: AloRecord) => {
    try {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== taskOwnerEpoch)
        throw Error("Konto gewechselt.");
      const current = listAlo("task", userId).find((row) => row.id === t.id);
      if (
        !current ||
        current.conflict ||
        current.revision !== t.revision ||
        JSON.stringify(current.body) !== JSON.stringify(t.body)
      )
        throw Error("Aufgabe hat sich geändert.");
      removeAlo(t.id, userId);
      offerUndo(`${String(t.body.title)} gelöscht`, () => {
        putAlo("task", t.body, t.id, userId);
      });
    } catch {
      setStatus("Aufgabe nicht gelöscht. Bitte aktuelle Aufgabe prüfen.");
    }
  };
  return (
    <div className="ws-day space-y-4">
      <div className="ws-date">
        {tasks.length > 0 && (
          <span>
            {tasks.filter((t) => t.body.done).length} von {tasks.length} erledigt
          </span>
        )}
        <p className="text-xs text-primary">
          {new Date(now).toLocaleDateString("de-DE", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </p>
      </div>
      <TodayOverviewCard
        userId={userId}
        now={now}
        openTasks={activeTasks.filter((task) => !task.body.done).length}
        dueTasks={
          activeTasks.filter(
            (task) =>
              !task.body.done &&
              typeof task.body.due === "string" &&
              Number.isFinite(Date.parse(task.body.due)) &&
              Date.parse(task.body.due) <= now,
          ).length
        }
        onTasks={() => {
          if (taskDetails.current) {
            taskDetails.current.open = true;
            taskDetails.current.querySelector("summary")?.focus({ preventScroll: true });
            taskDetails.current.scrollIntoView({ block: "start", behavior: "instant" });
          }
        }}
        onNavigate={onNavigate}
      />
      <PersonalCalendar userId={userId} tasks={tasks} />
      <div
        className="alo-priority-cards"
        aria-label={focusFiltered ? "Deine wichtigsten Aufgaben" : "Deine zwei wichtigsten Karten"}
      >
        <article className="alo-card">
          <p className="text-xs text-primary">
            {upcoming.filter((t) => new Date(String(t.body.due)).getTime() <= now).length} fällig ·{" "}
            {activeTasks.filter((t) => !t.body.done).length} aktiv · {waitingTasks.length} wartend
          </p>
          <h3 className="font-semibold">
            {String(nextTask?.body.title ?? "Platz für deinen nächsten Schritt")}
          </h3>
          {nextTask && (
            <p className="text-xs text-muted-foreground">
              Priorität: {taskPriorityLabel(nextTask.body)}
            </p>
          )}
          {typeof nextTask?.body.roomId === "string" ? (
            <Link
              className="alo-text-action"
              to="/chat"
              onClick={() => {
                window.sessionStorage.setItem(
                  "alo-open-nexus",
                  JSON.stringify({ kind: "room", id: nextTask.body.roomId }),
                );
                onNavigate();
              }}
            >
              Zum Nexus-Ursprung →
            </Link>
          ) : (
            <button
              className="alo-text-action"
              onClick={() => {
                if (taskDetails.current) {
                  taskDetails.current.open = true;
                  taskDetails.current.scrollIntoView({ block: "start", behavior: scrollMotion() });
                }
              }}
            >
              Aufgaben & Erinnerungen öffnen →
            </button>
          )}
        </article>
        {!focusFiltered && (
          <article className="alo-card">
            <p className="text-xs text-primary">
              {chatState === "loading"
                ? "Wichtige Chats werden geladen"
                : chatState === "error"
                  ? "Chat-Status nicht verfügbar"
                  : important.length
                    ? `${important.reduce((sum, r) => sum + r.unread, 0)} ungelesen in Favoriten (lokal geladene Nachrichten)`
                    : "Noch keine Favoriten"}
            </p>
            <h3 className="font-semibold">
              {[...important].sort((a, b) => b.unread - a.unread)[0]?.room.name ??
                "Deine wichtigen Chats"}
            </h3>
            <p className="line-clamp-2 text-sm text-muted-foreground">
              {[...important].sort((a, b) => b.unread - a.unread)[0]?.text ??
                "Öffne Nexus und markiere einen Raum als Favoriten."}
            </p>
            {chatState === "ready" && important.length > 0 && (
              <ul
                aria-label="Ungelesene Nachrichten pro favorisiertem Nexus-Raum"
                className="space-y-1 text-sm"
              >
                {important.map(({ room, unread }) => (
                  <li key={room.id}>
                    {room.name}: {unread} ungelesen
                  </li>
                ))}
              </ul>
            )}
            <Link
              className="alo-text-action"
              to="/chat"
              onClick={() => {
                const room = [...important].sort((a, b) => b.unread - a.unread)[0]?.room;
                if (room)
                  window.sessionStorage.setItem(
                    "alo-open-nexus",
                    JSON.stringify({ kind: "room", id: room.id }),
                  );
                onNavigate();
              }}
            >
              In Nexus öffnen →
            </Link>
          </article>
        )}
      </div>
      <button className="alo-btn-primary w-full" onClick={onCapture}>
        Etwas festhalten
      </button>
      <FocusModeCard onFilterChange={setFocusFiltered} onNavigate={onNavigate} />
      {taskConflicts.length > 0 && (
        <section className="space-y-2 min-w-0" aria-label="Aufgabenkonflikte">
          <h3 className="font-semibold">
            {taskConflicts.length} Aufgaben{taskConflicts.length === 1 ? "konflikt" : "konflikte"}
          </h3>
          <p className="text-xs text-muted-foreground">
            Diese Aufgaben werden erst nach deiner Entscheidung wieder in den normalen Ansichten
            geführt.
          </p>
          {taskConflicts.map((record) => (
            <AloTaskConflict
              key={record.id}
              record={record}
              onResolve={(expected, choice) => {
                if (getAloOwner() !== userId || getAloOwnerEpoch() !== taskOwnerEpoch) return false;
                try {
                  const exact = unchangedTaskConflict(readRecords(userId), record.id, expected);
                  if (!exact) return false;
                  resolveConflict(exact.id, choice, userId);
                  if (choice === "remote") signalAlo(true);
                  return true;
                } catch {
                  return false;
                }
              }}
            />
          ))}
        </section>
      )}
      {taskNavigationStatus && (
        <p role="status" className="text-sm">
          {taskNavigationStatus}
        </p>
      )}
      <details className="alo-secondary-details">
        <summary>Automationen</summary>
        <AloRoutines key={userId} userId={userId} />
      </details>
      <SocialArea>
        <details className="alo-secondary-details">
          <summary>Geteilte Listen</summary>
          <SharedLists key={userId} userId={userId} />
        </details>
      </SocialArea>
      <details ref={taskDetails} className="alo-secondary-details" open>
        <summary>Aufgaben & Erinnerungen verwalten</summary>
        <section className="alo-card space-y-3">
          <h3 className="font-semibold">Aufgabe oder Erinnerung</h3>
          <LineField
            aria-label="Neue Aufgabe"
            placeholder="Was steht an?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
          />
          <label>
            Optional fällig am
            <input
              aria-label="Aufgabe fällig am"
              type="datetime-local"
              value={due}
              onChange={(e) => setDue(e.target.value)}
            />
          </label>
          <div className="alo-task-days" role="group" aria-label="Schnell fällig">
            {(
              [
                ["Heute", 0],
                ["Morgen", 1],
                ["In einer Woche", 7],
              ] as const
            ).map(([name, days]) => {
              const day = new Date();
              day.setDate(day.getDate() + days);
              const value = `${localDay(day)}T18:00`;
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={due === value}
                  onClick={() => setDue(due === value ? "" : value)}
                >
                  {name}
                </button>
              );
            })}
          </div>
          <button type="button" className="alo-btn-primary" disabled={!title.trim()} onClick={add}>
            Aufgabe speichern
          </button>
          <p className="text-xs text-muted-foreground">
            Zeitangaben in deiner Gerätezeitzone. Fälligkeit ist der Standard für Gerätehinweise;
            pro Aufgabe änderbar. Keine zugesicherte Push-Benachrichtigung bei geschlossener App.
          </p>
        </section>
        <section className="space-y-2">
          {tasks.length > 0 && (
            <AloTaskHistoryFilter
              filter={completionFilter}
              count={displayTasks.length}
              unknownCount={unknownCompletionCount}
              onChange={(value) => {
                setCompletionFilter(value);
                setTimeBudget(null);
              }}
            />
          )}
          {tasks.length > 0 && completionFilter === "all" && (
            <AloTaskTimeFilter
              budget={timeBudget}
              count={visibleTasks.length}
              onChange={setTimeBudget}
            />
          )}
          {timeBudget !== null && waitingTasks.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {waitingTasks.length === 1
                ? "Eine wartende Aufgabe ist"
                : `${waitingTasks.length} wartende Aufgaben sind`}{" "}
              ausgeblendet.
            </p>
          )}
          {timeBudget !== null && visibleTasks.length === 0 && tasks.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Keine passende Aufgabe. Wähle mehr Zeit oder alle Aufgaben.
            </p>
          )}
          {tasks.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Noch keine Aufgaben. Du kannst oben eine hinzufügen.
            </p>
          )}
          {completionFilter === "all" &&
            timeBudget === null &&
            activeTasks.length === 0 &&
            waitingTasks.length > 0 && (
              <p className="text-sm text-muted-foreground">
                Keine aktiven Aufgaben. Wartende Aufgaben findest du unten.
              </p>
            )}
          {displayTasks.map((t, index) => (
            <div key={t.id} className="space-y-2">
              {completionFilter === "all" &&
                (index === 0 ||
                  taskGroup(displayTasks[index - 1].body, today) !== taskGroup(t.body, today)) && (
                  <h3 className="alo-task-group" data-group={taskGroup(t.body, today)}>
                    {TASK_GROUPS[taskGroup(t.body, today)]}{" "}
                    <span>
                      {
                        displayTasks.filter(
                          (one) => taskGroup(one.body, today) === taskGroup(t.body, today),
                        ).length
                      }
                    </span>
                  </h3>
                )}
              <SwipeRow
                start={{
                  label: t.body.done ? "Wieder offen" : "Erledigt",
                  Icon: t.body.done ? Undo2 : Check,
                  tone: "good",
                  run: () => complete(t, !t.body.done),
                }}
                end={{ label: "Löschen", Icon: Trash2, tone: "bad", run: () => remove(t) }}
              >
                <article className="alo-card space-y-2">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="accent-primary"
                      aria-label={`${String(t.body.title)} erledigt`}
                      id={`alo-task-${t.id}`}
                      checked={!!t.body.done}
                      onChange={(e) => complete(t, e.target.checked)}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={t.body.done ? "line-through" : "font-medium"}>
                          {String(t.body.title)}
                        </p>
                        <AloTaskChecklistProgress body={t.body} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Priorität: {taskPriorityLabel(t.body)}
                      </p>
                      {!!t.body.done && (
                        <p className="text-xs text-muted-foreground">
                          {taskCompletionLabel(t.body)}
                        </p>
                      )}
                      {typeof t.body.roomId === "string" && (
                        <Link
                          className="alo-text-action block"
                          to="/chat"
                          onClick={() => {
                            window.sessionStorage.setItem(
                              "alo-open-nexus",
                              JSON.stringify({ kind: "room", id: t.body.roomId }),
                            );
                            onNavigate();
                          }}
                        >
                          Zum Nexus-Ursprung →
                        </Link>
                      )}
                      {!!t.body.due && (
                        <p
                          role={
                            new Date(String(t.body.due)).getTime() <= now && !t.body.done
                              ? "status"
                              : undefined
                          }
                          className="text-xs text-muted-foreground"
                        >
                          Fällig: {new Date(String(t.body.due)).toLocaleString("de-DE")}{" "}
                          {new Date(String(t.body.due)).getTime() <= now && !t.body.done
                            ? "· Jetzt fällig"
                            : ""}
                        </p>
                      )}
                    </div>
                  </div>
                  <AloTaskSummary
                    body={t.body}
                    rows={tasks}
                    today={today}
                    deviceState={reminderDeviceState}
                  />
                  <details className="min-w-0">
                    <summary className="min-h-11 cursor-pointer content-center rounded-lg text-sm text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
                      Details & Einstellungen
                    </summary>
                    <div className="space-y-2 min-w-0">
                      <AloTaskPriority
                        body={t.body}
                        onSave={(expected, value) => {
                          if (getAloOwner() !== userId || getAloOwnerEpoch() !== taskOwnerEpoch)
                            return false;
                          try {
                            const current = listAlo("task", userId).find((row) => row.id === t.id);
                            if (!current || current.conflict) return false;
                            const updated = patchTaskPriority(current.body, expected, value);
                            if (!updated) return false;
                            putAlo("task", updated, current.id, userId);
                            return true;
                          } catch {
                            return false;
                          }
                        }}
                      />
                      <AloTaskWaiting
                        body={t.body}
                        today={today}
                        onSave={(expected, next) => {
                          if (getAloOwner() !== userId || getAloOwnerEpoch() !== taskOwnerEpoch)
                            return false;
                          try {
                            const current = listAlo("task", userId).find((row) => row.id === t.id);
                            if (!current || current.conflict) return false;
                            const updated = patchTaskWait(current.body, expected, next, localDay());
                            if (!updated) return false;
                            putAlo("task", updated, current.id, userId);
                            setTimeBudget(null);
                            return true;
                          } catch {
                            return false;
                          }
                        }}
                      />
                      <AloTaskEstimate
                        body={t.body}
                        onSave={(expected, estimate) => {
                          if (getAloOwner() !== userId || getAloOwnerEpoch() !== taskOwnerEpoch)
                            return false;
                          try {
                            const current = listAlo("task", userId).find((row) => row.id === t.id);
                            if (!current || current.conflict) return false;
                            const updated = patchTaskEstimate(current.body, expected, estimate);
                            if (!updated) return false;
                            putAlo("task", updated, current.id, userId);
                            if (!matchesTaskTime({ ...current, body: updated }, timeBudget))
                              setTimeBudget(null);
                            return true;
                          } catch {
                            return false;
                          }
                        }}
                      />
                      <AloTaskReminder
                        body={t.body}
                        now={now}
                        deviceState={reminderDeviceState}
                        onSave={(expected, next) => {
                          if (getAloOwner() !== userId || getAloOwnerEpoch() !== taskOwnerEpoch)
                            return false;
                          try {
                            const current = listAlo("task", userId).find((row) => row.id === t.id);
                            if (!current || current.conflict) return false;
                            const updated = patchTaskReminder(
                              current.body,
                              expected,
                              next,
                              Date.now(),
                            );
                            if (!updated) return false;
                            putAlo("task", updated, current.id, userId);
                            return true;
                          } catch {
                            return false;
                          }
                        }}
                      />
                      <AloTaskDependency
                        task={t}
                        rows={tasks}
                        onOpen={(id) => {
                          if (getAloOwner() !== userId || getAloOwnerEpoch() !== taskOwnerEpoch)
                            return false;
                          try {
                            const currentRows = listAlo("task", userId);
                            const source = resolveTaskDependency(currentRows, t.id);
                            if (
                              !source ||
                              taskDependency(source.body) !== id ||
                              !resolveTaskDependency(currentRows, id)
                            )
                              return false;
                            setTimeBudget(null);
                            setCompletionFilter("all");
                            setDependencyTarget(id);
                            return true;
                          } catch {
                            return false;
                          }
                        }}
                        onSave={(expected, next) => {
                          if (getAloOwner() !== userId || getAloOwnerEpoch() !== taskOwnerEpoch)
                            return false;
                          try {
                            const updated = patchTaskDependency(
                              listAlo("task", userId),
                              t.id,
                              expected,
                              next,
                            );
                            if (!updated) return false;
                            putAlo("task", updated, t.id, userId);
                            return true;
                          } catch {
                            return false;
                          }
                        }}
                      />
                      <AloTaskChecklist
                        body={t.body}
                        onChange={(expected, action) => {
                          if (getAloOwner() !== userId || getAloOwnerEpoch() !== taskOwnerEpoch)
                            return false;
                          try {
                            const current = listAlo("task", userId).find((row) => row.id === t.id);
                            if (!current || current.conflict) return false;
                            const updated = patchTaskChecklist(current.body, expected, action);
                            if (!updated) return false;
                            putAlo("task", updated, current.id, userId);
                            return true;
                          } catch {
                            return false;
                          }
                        }}
                      />
                      <AloTaskLink
                        id={t.id}
                        canCopy={() => {
                          if (getAloOwner() !== userId || getAloOwnerEpoch() !== taskOwnerEpoch)
                            return false;
                          try {
                            return Boolean(resolveTaskDependency(listAlo("task", userId), t.id));
                          } catch {
                            return false;
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="alo-text-action min-h-11 text-xs text-muted-foreground"
                        onClick={() => remove(t)}
                      >
                        Aufgabe löschen
                      </button>
                      <button
                        type="button"
                        className="alo-text-action min-h-11 w-full text-left text-sm"
                        onClick={(event) => {
                          const details = event.currentTarget.closest("details");
                          const summary = details?.querySelector("summary");
                          if (!details || !summary) return;
                          details.open = false;
                          summary.focus({ preventScroll: true });
                          summary.scrollIntoView({ block: "nearest", behavior: "instant" });
                        }}
                      >
                        Zurück zur Aufgabenliste
                      </button>
                    </div>
                  </details>
                </article>
              </SwipeRow>
            </div>
          ))}
        </section>
      </details>
      <details className="alo-secondary-details">
        <summary>Weitere wichtige Chats</summary>
        <section className="space-y-2">
          <h3 className="font-semibold">Wichtige Chats · deine Favoriten</h3>
          {important.map((i) => (
            <Link
              key={i.room.id}
              className="alo-card block"
              to="/chat"
              onClick={() => {
                window.sessionStorage.setItem(
                  "alo-open-nexus",
                  JSON.stringify({ kind: "room", id: i.room.id }),
                );
                onNavigate();
              }}
            >
              <p className="font-medium">
                {i.room.name} · {i.unread} ungelesen
              </p>
              <p className="line-clamp-2 text-xs text-muted-foreground">{i.text}</p>
            </Link>
          ))}
        </section>
      </details>

      <p role="status" className="text-xs text-muted-foreground">
        {status}
      </p>
    </div>
  );
}
function AttachmentTextDetails({
  attachment,
}: {
  attachment: NonNullable<ReturnType<typeof readAttachment>>;
}) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const preview = previewOpen ? attachmentTextPreview(attachment) : null;
  return (
    <details className="mt-2" onToggle={(event) => setPreviewOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-xs text-muted-foreground">Textvorschau</summary>
      {previewOpen &&
        (preview ? (
          <>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-muted/40 p-3 text-xs">
              {preview.text || "Leere Datei"}
            </pre>
            {preview.truncated && (
              <p className="text-xs text-muted-foreground">
                Ausschnitt · vollständige Datei über Download.
              </p>
            )}
          </>
        ) : (
          <p className="text-xs text-muted-foreground">Textvorschau nicht verfügbar.</p>
        ))}
    </details>
  );
}

function NoteTextReader({ text }: { text: string }) {
  const [query, setQuery] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const [paragraphIndex, setParagraphIndex] = useState(0);
  const [copyState, setCopyState] = useState<{
    paragraph: string;
    state: "pending" | "success" | "error";
  } | null>(null);
  const request = useRef(0);
  const active = useRef<HTMLElement>(null);
  const searchResults = findNoteTextMatches(text, query, 501);
  const matches = searchResults.slice(0, 500);
  const current = Math.min(matchIndex, Math.max(0, matches.length - 1));
  const paragraphs = noteParagraphs(text);
  const paragraph = paragraphs[Math.min(paragraphIndex, Math.max(0, paragraphs.length - 1))] ?? "";
  const status = copyState?.paragraph === paragraph ? copyState.state : undefined;
  const validQuery = query.trim().length > 0 && Array.from(query.trim()).length <= 100;
  const move = (offset: number) => {
    if (!matches.length) return;
    const next = (current + offset + matches.length) % matches.length;
    setMatchIndex(next);
    requestAnimationFrame(() => active.current?.scrollIntoView({ block: "nearest" }));
  };
  async function copyParagraph() {
    const token = ++request.current;
    setCopyState({ paragraph, state: "pending" });
    try {
      if (!navigator.clipboard?.writeText) throw Error("Clipboard unavailable");
      await navigator.clipboard.writeText(paragraph);
      if (request.current === token) setCopyState({ paragraph, state: "success" });
    } catch {
      if (request.current === token) setCopyState({ paragraph, state: "error" });
    }
  }
  let cursor = 0;
  return (
    <div className="alo-notes-reader">
      {text.trim() && (
        <details
          className="alo-notes-reader-tools"
          onToggle={(event) => {
            if (!event.currentTarget.open) {
              setQuery("");
              setMatchIndex(0);
            }
          }}
        >
          <summary>In dieser Notiz suchen</summary>
          <input
            type="search"
            aria-label="Text in dieser Notiz suchen"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setMatchIndex(0);
            }}
            placeholder="Suchbegriff"
          />
          {query.trim() && (
            <div className="alo-notes-tags">
              <button
                type="button"
                className="alo-btn text-xs"
                disabled={!matches.length}
                onClick={() => move(-1)}
              >
                Vorheriger
              </button>
              <button
                type="button"
                className="alo-btn text-xs"
                disabled={!matches.length}
                onClick={() => move(1)}
              >
                Nächster
              </button>
              {matches.length > 0 && (
                <button
                  type="button"
                  className="alo-btn text-xs"
                  onClick={() => {
                    active.current?.focus();
                    active.current?.scrollIntoView({ block: "nearest" });
                  }}
                >
                  Treffer zeigen
                </button>
              )}
            </div>
          )}
          <p role="status" className="text-xs text-muted-foreground">
            {!query.trim()
              ? ""
              : !validQuery
                ? "Suchbegriff darf höchstens 100 Zeichen lang sein."
                : matches.length
                  ? `${current + 1} von ${matches.length}${searchResults.length > 500 ? "+" : ""} Treffern`
                  : "Keine Treffer in dieser Notiz."}
          </p>
        </details>
      )}
      <p className="whitespace-pre-wrap break-words text-sm text-foreground/90">
        {matches.map((match, index) => {
          const prefix = text.slice(cursor, match.start);
          cursor = match.end;
          return (
            <span key={match.start}>
              {prefix}
              <mark
                tabIndex={index === current ? -1 : undefined}
                ref={index === current ? active : undefined}
                aria-current={index === current ? "true" : undefined}
                className={index === current ? "alo-note-match-current" : "alo-note-match"}
              >
                {text.slice(match.start, match.end)}
              </mark>
            </span>
          );
        })}
        {text.slice(cursor)}
      </p>
      {paragraphs.length > 0 && (
        <details className="alo-notes-reader-tools">
          <summary>Absatz kopieren</summary>
          <div className="alo-notes-tags">
            <select
              aria-label="Absatz auswählen"
              value={Math.min(paragraphIndex, paragraphs.length - 1)}
              onChange={(event) => setParagraphIndex(Number(event.target.value))}
            >
              {paragraphs.map((_, index) => (
                <option value={index} key={index}>
                  Absatz {index + 1}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="alo-btn text-xs"
              disabled={status === "pending"}
              onClick={() => void copyParagraph()}
            >
              Kopieren
            </button>
          </div>
          <p role="status" className="text-xs text-muted-foreground">
            {status === "success"
              ? "Absatz kopiert."
              : status === "error"
                ? "Kopieren fehlgeschlagen. Markiere den Absatz manuell."
                : ""}
          </p>
        </details>
      )}
    </div>
  );
}

function NoteTagEditor({
  tags,
  onAdd,
  onRemove,
}: {
  tags: string[];
  onAdd: (tag: string) => boolean;
  onRemove: (tag: string) => void;
}) {
  const [draft, setDraft] = useState("");
  return (
    <details className="alo-notes-tags-editor">
      <summary>Schlagworte ({tags.length})</summary>
      <div className="alo-notes-tags">
        {tags.map((tag) => (
          <button
            type="button"
            className="alo-btn text-xs"
            key={noteTagKey(tag)}
            aria-label={`Schlagwort ${tag} entfernen`}
            onClick={() => onRemove(tag)}
          >
            {tag} <X size={14} aria-hidden="true" />
          </button>
        ))}
      </div>
      <form
        className="alo-notes-create"
        onSubmit={(event) => {
          event.preventDefault();
          if (onAdd(draft)) setDraft("");
        }}
      >
        <input
          aria-label="Neues Schlagwort"
          placeholder="z. B. Schule"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button className="alo-btn text-xs" disabled={!draft.trim()}>
          Hinzufügen
        </button>
      </form>
      <p className="text-xs text-muted-foreground">Bis zu 12 Schlagworte, je 40 Zeichen.</p>
    </details>
  );
}

function Collections({
  userId,
  rows,
  onNavigate,
}: {
  userId: string;
  rows: AloRecord[];
  onNavigate: () => void;
}) {
  const [name, setName] = useState("");
  const [selected, setSelected] = useState("");
  const [status, setStatus] = useState("");
  const [statusNoteId, setStatusNoteId] = useState<string | null>(null);
  const [knowledgeTarget, setKnowledgeTarget] = useState<string | null>(null);
  const knowledgeEpoch = useRef(getAloOwnerEpoch());
  useEffect(() => {
    if (
      !knowledgeTarget ||
      getAloOwner() !== userId ||
      getAloOwnerEpoch() !== knowledgeEpoch.current
    )
      return;
    const target = Array.from(
      document.querySelectorAll<HTMLDetailsElement>("[data-knowledge-id]"),
    ).find((el) => el.dataset.knowledgeId === knowledgeTarget);
    if (target) {
      target.open = true;
      target.querySelector("summary")?.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start", behavior: "instant" });
      setKnowledgeTarget(null);
    }
  }, [knowledgeTarget, userId, rows]);
  const collections = rows.filter((r) => r.kind === "collection");
  const captures = rows.filter((r) => r.kind === "capture");
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<"recent" | "title" | "largest" | "smallest">("recent");
  const [fileFilter, setFileFilter] = useState<AttachmentFilter>("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [untaggedOnly, setUntaggedOnly] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const resetFilters = () => {
    setFilter("");
    setFileFilter("all");
    setFavoritesOnly(false);
    setUntaggedOnly(false);
    setSelectedTags([]);
  };
  const activeCollection = collections.find((r) => r.id === selected);
  const items = activeCollection
    ? captures.filter((r) => r.body.collectionId === activeCollection.id)
    : captures;
  const query = filter.trim().toLocaleLowerCase("de");
  const availableTags = collectNoteTags(items);
  const filterTags = [
    ...availableTags,
    ...selectedTags.filter(
      (tag) => !availableTags.some((known) => noteTagKey(known) === noteTagKey(tag)),
    ),
  ];
  const filteredItems = items.filter((r) =>
    matchesNoteFilters(r.body, favoritesOnly, untaggedOnly, selectedTags),
  );
  const matchedItems = filterAttachmentRecords(
    query
      ? filteredItems.filter((r) =>
          [r.body.title, r.body.text, r.body.url, readAttachment(r.body.attachment)?.name].some(
            (value) =>
              String(value ?? "")
                .toLocaleLowerCase("de")
                .includes(query),
          ),
        )
      : filteredItems,
    fileFilter,
  );
  const visibleItems =
    sort === "largest" || sort === "smallest"
      ? sortAttachmentRecords(matchedItems, sort)
      : sortNoteRecords(matchedItems, sort);
  const updateNote = (
    id: string,
    update: (body: AloRecord["body"]) => AloRecord["body"] | string,
  ) => {
    if (getAloOwner() !== userId) return false;
    setStatusNoteId(id);
    try {
      const current = readRecords(userId).find(
        (row) => row.id === id && row.kind === "capture" && !row.deleted,
      );
      if (!current) {
        setStatus("Notiz nicht mehr vorhanden.");
        return false;
      }
      const next = update(current.body);
      if (typeof next === "string") {
        setStatus(next);
        return false;
      }
      putAlo("capture", next, current.id, userId);
      setStatus("Notiz gespeichert.");
      return true;
    } catch {
      setStatus("Notiz konnte nicht gespeichert werden.");
      return false;
    }
  };
  const remove = (r: AloRecord) => {
    if (getAloOwner() !== userId) return;
    setStatusNoteId(null);
    try {
      removeAlo(r.id, userId);
      if (r.id === selected) setSelected("");
      offerUndo(
        r.kind === "collection"
          ? "Sammlung entfernt. Die Notizen darin bleiben unter „Alle Notizen“."
          : `${String(r.body.title || "Notiz")} gelöscht`,
        () => {
          putAlo(r.kind, r.body, r.id, userId);
        },
      );
    } catch {
      setStatus("Löschen fehlgeschlagen.");
    }
  };
  return (
    <div className="alo-notes-view">
      <header className="alo-notes-header">
        <h2>{activeCollection ? String(activeCollection.body.title) : "Alle Notizen"}</h2>
        <p>
          {items.length} {items.length === 1 ? "Notiz" : "Notizen"}
        </p>
      </header>
      <div className="alo-notes-controls">
        <label>
          Sammlung
          <select
            aria-label="Notiz-Sammlung auswählen"
            value={activeCollection?.id ?? ""}
            onChange={(e) => {
              setSelected(e.target.value);
              resetFilters();
            }}
          >
            <option value="">Alle Notizen ({captures.length})</option>
            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                {String(c.body.title)} (
                {captures.filter((r) => r.body.collectionId === c.id).length})
              </option>
            ))}
          </select>
        </label>
        <label>
          Sortieren nach
          <select
            aria-label="Notizen sortieren"
            value={sort}
            onChange={(e) => {
              const value = e.target.value;
              setSort(
                value === "title" || value === "largest" || value === "smallest" ? value : "recent",
              );
            }}
          >
            <option value="recent">Zuletzt bearbeitet</option>
            <option value="title">Titel A–Z</option>
            <option value="largest">Anhang · größte zuerst</option>
            <option value="smallest">Anhang · kleinste zuerst</option>
          </select>
        </label>
      </div>
      <details className="alo-notes-manage">
        <summary>
          Sammlungen verwalten <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <form
          className="alo-notes-create"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || getAloOwner() !== userId) return;
            setStatusNoteId(null);
            try {
              const r = putAlo("collection", { title: name.trim() }, undefined, userId);
              setSelected(r.id);
              resetFilters();
              setName("");
            } catch {
              setStatus("Sammlung konnte nicht gespeichert werden.");
            }
          }}
        >
          <input
            aria-label="Neue Sammlung"
            placeholder="Neue Sammlung …"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
          />
          <button className="alo-btn text-xs" disabled={!name.trim()}>
            Anlegen
          </button>
        </form>
        {activeCollection && (
          <button
            className="text-xs text-destructive hover:underline"
            onClick={() => remove(activeCollection)}
          >
            Sammlung entfernen
          </button>
        )}
        <p className="text-xs text-muted-foreground">
          Persönliche Ablagen aus Alo, Mira, Nexus und Training. Keine automatische Freigabe an
          andere Personen.
        </p>
      </details>
      <div className="alo-notes-items">
        {items.length > 0 && (
          <input
            type="search"
            aria-label="Notizen filtern"
            placeholder="In diesen Notizen suchen …"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        )}
        {items.length > 0 && (
          <details className="alo-notes-manage">
            <summary>
              Filter & Schlagworte{" "}
              {favoritesOnly || untaggedOnly || selectedTags.length > 0 || fileFilter !== "all"
                ? "· aktiv"
                : ""}
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <label>
              Dateityp
              <select
                aria-label="Dateityp filtern"
                value={fileFilter}
                onChange={(e) => setFileFilter(e.target.value as AttachmentFilter)}
              >
                <option value="all">Alle Inhalte</option>
                <option value="document">Dokumente</option>
                <option value="image">Bilder</option>
                <option value="audio">Audio</option>
                <option value="unavailable">Nicht verfügbare Anhänge</option>
                <option value="none">Ohne Anhang</option>
              </select>
            </label>
            <div className="alo-notes-tags">
              <button
                type="button"
                className="alo-btn text-xs"
                aria-pressed={favoritesOnly}
                onClick={() => setFavoritesOnly(!favoritesOnly)}
              >
                Favoriten
              </button>
              <button
                type="button"
                className="alo-btn text-xs"
                aria-pressed={untaggedOnly}
                onClick={() => {
                  setUntaggedOnly(!untaggedOnly);
                  setSelectedTags([]);
                }}
              >
                Ohne Schlagworte
              </button>
              {filterTags.map((tag) => {
                const pressed = selectedTags.some(
                  (selected) => noteTagKey(selected) === noteTagKey(tag),
                );
                return (
                  <button
                    type="button"
                    className="alo-btn text-xs"
                    aria-pressed={pressed}
                    key={noteTagKey(tag)}
                    onClick={() => {
                      setUntaggedOnly(false);
                      setSelectedTags((old) =>
                        pressed
                          ? old.filter((selected) => noteTagKey(selected) !== noteTagKey(tag))
                          : [...old, tag],
                      );
                    }}
                  >
                    {tag}
                  </button>
                );
              })}
              <button type="button" className="alo-btn text-xs" onClick={resetFilters}>
                Alle Filter löschen
              </button>
            </div>
          </details>
        )}
        {items.length > 0 && (filter.trim() || fileFilter !== "all") && (
          <p role="status" className="text-xs text-muted-foreground">
            {visibleItems.length} von {items.length} Einträgen
          </p>
        )}
        {items.length > 0 && !visibleItems.length && (
          <button className="ws-reset" onClick={resetFilters}>
            Keine Treffer · Filter löschen
          </button>
        )}
        {!items.length && (
          <div className="alo-notes-empty">
            <NotebookPen size={34} aria-hidden="true" />
            <p className="font-semibold">Noch keine Inhalte.</p>
            <p className="text-xs text-muted-foreground">
              Nutze „Schnell speichern“ oder „Alo-Aktionen“ an einer Nachricht, Antwort oder einem
              Trainingsplan.
            </p>
          </div>
        )}
        {visibleItems.map((r) => {
          const a = readAttachment(r.body.attachment);
          const hasAttachment = r.body.attachment != null;
          const attachmentSize = a ? formatAttachmentSize(attachmentByteLength(a)) : "";
          const url = safeLink(r.body.url);
          const source = String(r.body.source ?? "Schnellablage");
          const area = AREA_LABELS[String(r.body.area)] ?? "Alo";
          const preview = notePreview(r.body.text);
          const tags = readNoteTags(r.body.tags);
          const favorite = r.body.favorite === true;
          return (
            <details className="alo-note-row" key={r.id} data-knowledge-id={r.id}>
              <summary>
                <span className="alo-note-heading">
                  <span className="alo-note-title">{String(r.body.title)}</span>
                  <span className="alo-note-meta">
                    {source === area ? source : `${source} · ${area}`}
                    {favorite && (
                      <span className="alo-note-attachment">
                        <Star size={13} aria-hidden="true" /> Favorit
                      </span>
                    )}
                    {hasAttachment && (
                      <span className="alo-note-attachment">
                        <Paperclip size={13} aria-hidden="true" />{" "}
                        {a ? attachmentSize : "Anhang nicht verfügbar"}
                      </span>
                    )}
                  </span>
                  {preview && <span className="alo-note-preview">{preview}</span>}
                  {tags.length > 0 && (
                    <span className="alo-note-meta">
                      {tags.slice(0, 2).join(" · ")}
                      {tags.length > 2 ? ` · +${tags.length - 2}` : ""}
                    </span>
                  )}
                </span>
                <ChevronDown size={18} aria-hidden="true" />
              </summary>
              <div className="alo-note-content">
                <p className="text-xs text-muted-foreground">
                  {!cloudEnabled(userId)
                    ? "Auf diesem Gerät"
                    : r.dirty
                      ? "Lokal / Abgleich offen"
                      : "Cloud + lokal"}
                </p>
                <NoteTextReader text={String(r.body.text ?? "")} />
                {url && (
                  <a
                    className="mt-2 inline-block text-sm text-primary underline"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={url}
                  >
                    Link öffnen
                  </a>
                )}
                {hasAttachment && !a && (
                  <p className="mt-2 text-xs text-muted-foreground" role="status">
                    Der Anhang fehlt oder hat ein nicht unterstütztes Format. Kein Download
                    verfügbar.
                  </p>
                )}
                {a && (
                  <>
                    <p className="mt-2 break-all text-sm font-medium">{a.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {attachmentSize} · {a.type.split(";")[0]} · Gespeicherte Kopie
                    </p>
                    {a.type === "text/plain" && <AttachmentTextDetails attachment={a} />}
                    {a.type.startsWith("image/") && (
                      <img
                        loading="lazy"
                        decoding="async"
                        src={a.data}
                        alt={a.name}
                        className="mt-2 max-h-60 rounded-lg"
                      />
                    )}
                    {a.type.startsWith("audio/") && (
                      <audio controls src={a.data} className="mt-2 w-full" />
                    )}
                    <a
                      className="alo-btn mt-2 inline-block text-xs"
                      href={a.data}
                      download={a.name}
                    >
                      Datei herunterladen
                    </a>
                  </>
                )}
                <button
                  type="button"
                  className="alo-btn text-xs"
                  aria-pressed={favorite}
                  onClick={() =>
                    updateNote(r.id, (body) => ({ ...body, favorite: body.favorite !== true }))
                  }
                >
                  <Star size={16} aria-hidden="true" />{" "}
                  {favorite ? "Favorit entfernen" : "Als Favorit markieren"}
                </button>
                <NoteTagEditor
                  tags={tags}
                  onAdd={(raw) =>
                    updateNote(r.id, (body) => {
                      const tag = normalizeNoteTag(raw);
                      if (!tag) return "Schlagwort darf höchstens 40 Zeichen lang sein.";
                      const current = readNoteTags(body.tags);
                      if (current.some((value) => noteTagKey(value) === noteTagKey(tag)))
                        return "Schlagwort bereits vorhanden.";
                      if (current.length >= MAX_NOTE_TAGS)
                        return "Maximal 12 Schlagworte je Notiz.";
                      return { ...body, tags: [...current, tag] };
                    })
                  }
                  onRemove={(tag) =>
                    void updateNote(r.id, (body) => ({
                      ...body,
                      tags: readNoteTags(body.tags).filter(
                        (value) => noteTagKey(value) !== noteTagKey(tag),
                      ),
                    }))
                  }
                />
                <KnowledgeLinks
                  userId={userId}
                  source={r}
                  rows={captures}
                  onJump={(id) => {
                    setSelected("");
                    resetFilters();
                    setKnowledgeTarget(id);
                  }}
                />
                {statusNoteId === r.id && status && (
                  <p role="status" className="text-xs text-muted-foreground">
                    {status}
                  </p>
                )}
                <div className="alo-note-actions">
                  <label className="text-xs text-muted-foreground">
                    Zuordnung
                    <select
                      aria-label={`Sammlung für ${String(r.body.title)}`}
                      value={
                        collections.some((c) => c.id === r.body.collectionId)
                          ? String(r.body.collectionId)
                          : ""
                      }
                      onChange={(e) => {
                        if (getAloOwner() !== userId) return;
                        setStatusNoteId(r.id);
                        setStatus("");
                        try {
                          const target = e.target.value;
                          const currentRows = readRecords(userId).filter((entry) => !entry.deleted);
                          const current = currentRows.find(
                            (entry) => entry.id === r.id && entry.kind === "capture",
                          );
                          if (
                            !current ||
                            (target &&
                              !currentRows.some(
                                (entry) => entry.kind === "collection" && entry.id === target,
                              ))
                          ) {
                            setStatus("Notiz oder Sammlung nicht mehr vorhanden.");
                            return;
                          }
                          putAlo(
                            "capture",
                            { ...current.body, collectionId: target },
                            current.id,
                            userId,
                          );
                        } catch {
                          setStatus("Zuordnung nicht gespeichert.");
                        }
                      }}
                    >
                      <option value="">Ohne Sammlung</option>
                      {collections.map((c) => (
                        <option key={c.id} value={c.id}>
                          {String(c.body.title)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <ContentActions
                    userId={userId}
                    text={String(r.body.text ?? "")}
                    title={String(r.body.title)}
                    source={String(r.body.source ?? "Alo")}
                    extra={a ? { attachment: a } : {}}
                    onMiraNavigate={onNavigate}
                  />
                  <button
                    className="text-xs text-destructive hover:underline"
                    onClick={() => remove(r)}
                  >
                    Ablage löschen
                  </button>
                </div>
              </div>
            </details>
          );
        })}
        {(!statusNoteId || !visibleItems.some((row) => row.id === statusNoteId)) && (
          <p role="status" className="text-xs">
            {status}
          </p>
        )}
      </div>
    </div>
  );
}
function Shortcuts({
  userId,
  rows,
  onTab,
  onNavigate,
}: {
  userId: string;
  rows: AloRecord[];
  onTab: (tab: Tab) => void;
  onNavigate: () => void;
}) {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("today");
  const [prompt, setPrompt] = useState("");
  const [status, setStatus] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AloRecord | null>(null);
  const [search, setSearch] = useState("");
  const draftOwnerEpoch = useRef(getAloOwnerEpoch());
  const [targetFilter, setTargetFilter] = useState("all");
  const shortcuts = rows.filter((r) => r.kind === "shortcut");
  const visible = shortcuts.filter(
    (r) =>
      matchesShortcutTitle(r.body.title, search) &&
      matchesShortcutTarget(r.body.target, targetFilter),
  );
  const resetForm = () => {
    setFormOpen(false);
    setEditing(null);
    setTitle("");
    setTarget("today");
    setPrompt("");
  };
  const openForm = (row: AloRecord | null) => {
    draftOwnerEpoch.current = getAloOwnerEpoch();
    setEditing(row);
    setTitle(row ? String(row.body.title ?? "") : "");
    setTarget(row ? String(row.body.target ?? "today") : "today");
    setPrompt(row ? String(row.body.prompt ?? "") : "");
    setStatus("");
    setFormOpen(true);
  };
  const duplicate = (row: AloRecord) => {
    if (getAloOwner() !== userId) return;
    const current = listAlo("shortcut", userId).find((entry) => entry.id === row.id);
    if (!current || !unchangedShortcut(row, current)) {
      setStatus("Die Schnellaktion wurde inzwischen geändert. Bitte öffne sie erneut.");
      return;
    }
    const draft = copyShortcutDraft(current);
    if (!draft) return;
    openForm(null);
    setTitle(String(draft.title));
    setTarget(String(draft.target));
    setPrompt(String(draft.prompt));
    setStatus("Kopie als Entwurf geöffnet. Noch nicht gespeichert.");
  };
  const execute = (r: AloRecord) => {
    if (getAloOwner() !== userId) return;
    const current = listAlo("shortcut", userId).find((entry) => entry.id === r.id);
    if (!unchangedShortcut(r, current)) {
      setStatus("Die Schnellaktion wurde inzwischen geändert. Bitte öffne sie erneut.");
      return;
    }
    if (r.body.target === "training") {
      onNavigate();
      void navigate({ to: "/programs" });
    } else if (TABS.some((t) => t.id === r.body.target)) onTab(r.body.target as Tab);
  };
  return (
    <div className="space-y-3">
      <h2 className="sr-only">Schnellaktionen</h2>
      <p className="text-xs text-muted-foreground">
        Deine häufigen Abläufe mit einem Tipp. Mira-Prompts werden als Entwurf geöffnet und nie
        automatisch gesendet.
      </p>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground" role="status">
          {search.trim() || targetFilter !== "all"
            ? `${visible.length} von ${shortcuts.length}`
            : shortcuts.length}{" "}
          Schnellaktionen
        </p>
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-1 rounded-full bg-muted px-3 text-sm font-medium"
          onClick={() => openForm(null)}
          disabled={formOpen}
          aria-expanded={formOpen}
        >
          <Plus size={16} aria-hidden="true" /> Neue Aktion
        </button>
      </div>
      {formOpen && (
        <form
          className="alo-card space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (getAloOwner() !== userId || draftOwnerEpoch.current !== getAloOwnerEpoch()) {
              setStatus("Konto gewechselt. Die Aktion wurde nicht geändert.");
              return;
            }
            const current = editing
              ? listAlo("shortcut", userId).find((row) => row.id === editing.id)
              : undefined;
            if (editing && !unchangedShortcut(editing, current)) {
              setStatus("Die Schnellaktion wurde inzwischen geändert. Bitte öffne sie erneut.");
              return;
            }
            const body = shortcutFormBody(current?.body, title, target, prompt);
            if (!body) return;
            try {
              putAlo("shortcut", body, editing?.id, userId);
              setStatus(editing ? "Änderung gespeichert." : "Schnellaktion gespeichert.");
              resetForm();
            } catch {
              setStatus("Nicht gespeichert.");
            }
          }}
        >
          <h3>{editing ? "Schnellaktion bearbeiten" : "Neue Schnellaktion"}</h3>
          <div className="ws-preview">
            <Zap size={18} />
            {title.trim() || "Dein Kurzbefehl"}{" "}
            <span>
              →{" "}
              {target === "mira"
                ? "Mira"
                : target === "training"
                  ? "Training"
                  : TABS.find((t) => t.id === target)?.label}
            </span>
          </div>
          <label>
            Name
            <input
              aria-label="Schnellaktion Name"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
            />
          </label>
          <label>
            Ablauf
            <select
              aria-label="Schnellaktion Ablauf"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              <option value="today">Tagesübersicht öffnen</option>
              <option value="capture">Schnell speichern</option>
              <option value="search">Überall suchen</option>
              <option value="collections">Sammlungen öffnen</option>
              <option value="training">Trainingsplan öffnen</option>
              <option value="mira">Mira-Frage vorbereiten</option>
            </select>
          </label>
          {target === "mira" && (
            <label>
              Deine Frage
              <textarea
                aria-label="Schnellaktion Mira-Frage"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                maxLength={10000}
              />
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              className="alo-btn-primary"
              disabled={!shortcutFormBody(editing?.body, title, target, prompt)}
            >
              {editing ? "Änderung speichern" : "Schnellaktion anlegen"}
            </button>
            <button
              type="button"
              className="min-h-11 rounded-full border border-border px-4 text-sm"
              onClick={() => {
                resetForm();
                setStatus("");
              }}
            >
              Abbrechen
            </button>
          </div>
        </form>
      )}
      {(shortcuts.length > 3 || !!search || targetFilter !== "all") && (
        <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <input
            type="search"
            aria-label="Schnellaktionen durchsuchen"
            placeholder="Schnellaktion finden"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            maxLength={100}
            className="min-h-11 min-w-0 w-full"
          />
          <select
            aria-label="Schnellaktionen nach Ablauf filtern"
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value)}
            className="min-h-11 min-w-0 w-full rounded-full"
          >
            <option value="all">Alle Abläufe</option>
            <option value="today">Tagesübersicht</option>
            <option value="capture">Schnell speichern</option>
            <option value="search">Suche</option>
            <option value="collections">Sammlungen</option>
            <option value="training">Training</option>
            <option value="mira">Mira-Entwürfe</option>
            <option value="unknown">Unbekannte Abläufe</option>
          </select>
          {(search || targetFilter !== "all") && (
            <button
              type="button"
              className="min-h-11 justify-self-start rounded-full bg-muted px-3 text-xs"
              onClick={() => {
                setSearch("");
                setTargetFilter("all");
              }}
            >
              Filter zurücksetzen
            </button>
          )}
        </div>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {visible.map((r) => (
          <div className="alo-card" key={r.id}>
            {r.conflict ? (
              <button type="button" className="w-full text-left font-semibold opacity-60" disabled>
                {String(r.body.title)} · Konflikt
              </button>
            ) : r.body.target === "mira" ? (
              <MiraHandoff
                userId={userId}
                text={String(r.body.prompt ?? "")}
                source="Schnellaktion"
                label={`${String(r.body.title)} →`}
                className="w-full text-left font-semibold"
                onNavigate={onNavigate}
              />
            ) : (
              <button className="w-full text-left font-semibold" onClick={() => execute(r)}>
                {String(r.body.title)} →
              </button>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {r.body.target === "mira"
                ? "Mira-Entwurf"
                : r.body.target === "training"
                  ? "Trainingsplan"
                  : (TABS.find((tab) => tab.id === r.body.target)?.label ?? "Unbekannter Ablauf")}
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <button
                type="button"
                className="min-h-11 text-xs font-medium text-muted-foreground"
                disabled={formOpen || !!r.conflict}
                onClick={() => openForm(r)}
                aria-label={`Schnellaktion ${String(r.body.title)} bearbeiten`}
              >
                Bearbeiten
              </button>
              <button
                type="button"
                className="min-h-11 text-xs text-muted-foreground"
                disabled={formOpen || !!r.conflict}
                onClick={() => duplicate(r)}
                aria-label={`Schnellaktion ${String(r.body.title)} duplizieren`}
              >
                Duplizieren
              </button>
              <button
                type="button"
                className="min-h-11 text-xs text-muted-foreground"
                disabled={formOpen || !!r.conflict}
                onClick={() => {
                  if (getAloOwner() !== userId) return;
                  const current = listAlo("shortcut", userId).find((row) => row.id === r.id);
                  if (!unchangedShortcut(r, current)) {
                    setStatus("Schnellaktion wurde inzwischen geändert. Nicht entfernt.");
                    return;
                  }
                  try {
                    removeAlo(r.id, userId);
                    setStatus("");
                    offerUndo(`${String(r.body.title)} entfernt`, () => {
                      putAlo("shortcut", r.body, r.id, userId);
                    });
                  } catch {
                    setStatus("Nicht entfernt.");
                  }
                }}
              >
                Entfernen
              </button>
            </div>
          </div>
        ))}
      </div>
      {!shortcuts.length && (
        <p className="text-sm text-muted-foreground">Noch keine persönlichen Schnellaktionen.</p>
      )}
      {shortcuts.length > 0 && !visible.length && (
        <p role="status" className="text-sm text-muted-foreground">
          Keine passende Schnellaktion.
        </p>
      )}
      <p role="status" className="text-xs">
        {status}
      </p>
    </div>
  );
}
