import { LoadPlace } from "@/components/alo/LoadProblem";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePageRefresh } from "@/lib/page-refresh";
import { Clock3, RefreshCw, Search, Settings2, Users, X } from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { FriendCodeCard } from "@/components/friends/FriendCodeCard";
import { useCalls } from "@/components/calls/CallProvider";
import { usePostfach } from "./PostfachProvider";
import { isActionable, isUnread, type PostfachItem } from "@/lib/friends/postfach";
import { openCloudDm } from "@/lib/nexus-cloud";
import {
  ALO_EVENT,
  ALO_REMOTE_EVENT,
  aloKey,
  getAloOwner,
  getAloOwnerEpoch,
  listAlo,
  subscribeAloOwner,
} from "@/lib/alo-store";
import {
  filterAloNotifications,
  selectAloTaskReminders,
  type AloNotificationFilter,
  type AloTaskReminder,
} from "@/lib/alo-notification-center";

import {
  formatPostfachWhen,
  groupPostfachByDate,
  millisecondsUntilNextLocalDay,
} from "@/lib/postfach-date";
import { countOtherPostfachMatches, searchPostfachItems } from "@/lib/postfach-search";
import { formatPostfachCopy } from "@/lib/postfach-copy";
import { PostfachItemCard } from "./PostfachItemCard";
import { PostfachEmpty, PostfachFilterBar } from "./PostfachFilterBar";
import "./postfach.css";

export function PostfachPage() {
  const postfach = usePostfach();
  usePageRefresh(postfach.refresh);
  const [filter, setFilter] = useState<AloNotificationFilter>("all");
  const [reminderState, setReminderState] = useState<{
    owner: string | null;
    epoch: number;
    reminders: AloTaskReminder[];
    error: boolean;
  }>({ owner: null, epoch: -1, reminders: [], error: false });
  const owner = postfach.userId;
  const ownerEpoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [search, setSearch] = useState<{ owner: string; epoch: number; query: string } | null>(
    null,
  );
  const searchInput = useRef<HTMLInputElement>(null);
  const searchQuery =
    search && search.owner === owner && owner === getAloOwner() && search.epoch === ownerEpoch
      ? search.query
      : "";
  const searchActive = searchQuery.trim().length > 0;
  const changeSearch = (query: string) => {
    if (!owner || owner !== getAloOwner() || postfach.isGuest) return;
    setSearch({ owner, epoch: getAloOwnerEpoch(), query });
  };
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: number;
    const refreshDay = () => {
      const current = new Date();
      setNow(current);
      window.clearTimeout(timer);
      timer = window.setTimeout(refreshDay, millisecondsUntilNextLocalDay(current));
    };
    refreshDay();
    document.addEventListener("visibilitychange", refreshDay);
    window.addEventListener("focus", refreshDay);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshDay);
      window.removeEventListener("focus", refreshDay);
    };
  }, []);
  useEffect(() => {
    const refresh = () => {
      if (
        !owner ||
        owner !== getAloOwner() ||
        getAloOwnerEpoch() !== ownerEpoch ||
        postfach.isGuest
      ) {
        setReminderState({ owner: null, epoch: -1, reminders: [], error: false });
        return;
      }
      try {
        setReminderState({
          owner,
          epoch: ownerEpoch,
          reminders: selectAloTaskReminders(listAlo("task", owner)),
          error: false,
        });
      } catch {
        setReminderState({ owner, epoch: ownerEpoch, reminders: [], error: true });
      }
    };
    refresh();
    const onStorage = (event: StorageEvent) => {
      if (owner && (event.key === aloKey(owner) || event.key === null)) refresh();
    };
    window.addEventListener(ALO_EVENT, refresh);
    window.addEventListener(ALO_REMOTE_EVENT, refresh);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      window.removeEventListener(ALO_EVENT, refresh);
      window.removeEventListener(ALO_REMOTE_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [owner, ownerEpoch, postfach.isGuest]);
  const reminderCurrent =
    owner &&
    owner === getAloOwner() &&
    reminderState.owner === owner &&
    reminderState.epoch === ownerEpoch;
  const reminders = reminderCurrent ? reminderState.reminders : [];
  const reminderError = reminderCurrent && reminderState.error;
  const openReminder = (id: string) => {
    if (!owner || owner !== getAloOwner() || getAloOwnerEpoch() !== ownerEpoch || !reminderCurrent)
      return;
    try {
      if (!listAlo("task", owner).some((item) => item.id === id && !item.body.done))
        throw Error("Aufgabe nicht mehr offen");
      if (
        window.dispatchEvent(
          new CustomEvent("alo-open-task", {
            cancelable: true,
            detail: { userId: owner, id },
          }),
        )
      )
        throw Error("Tagesübersicht nicht verfügbar");
    } catch {
      toast("Diese Aufgabe konnte nicht geöffnet werden.");
    }
  };
  const calls = useCalls();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const actionLock = useRef<object | null>(null);
  const [clearIntent, setClearIntent] = useState<{
    owner: string;
    epoch: number;
    ids: string[];
  } | null>(null);
  const clearingRef = useRef(false);
  const [clearing, setClearing] = useState(false);
  const clearTrigger = useRef<HTMLButtonElement>(null);
  const clearCancel = useRef<HTMLButtonElement>(null);

  const visible = searchPostfachItems(
    filterAloNotifications(owner === getAloOwner() ? postfach.items : [], filter),
    searchQuery,
  );
  const otherMatches =
    searchActive &&
    filter !== "all" &&
    filter !== "tasks" &&
    owner &&
    owner === getAloOwner() &&
    !postfach.isGuest &&
    postfach.available &&
    !postfach.loading
      ? countOtherPostfachMatches(postfach.items, visible, searchQuery)
      : 0;
  const open = visible.filter((item) => isActionable(item));
  const rest = visible.filter((item) => !isActionable(item));
  const unreadHistory = rest.filter((item) => isUnread(item)).map((item) => item.id);
  // Badges describe the confirmed loaded items of this account, not unseen cloud history.
  const confirmedItems =
    owner &&
    owner === getAloOwner() &&
    !postfach.isGuest &&
    postfach.available &&
    !postfach.loading &&
    !postfach.syncStatus.failed &&
    postfach.syncStatus.lastConfirmed
      ? filterAloNotifications(postfach.items, "unread")
      : [];
  const badgeCounts = {
    invites: filterAloNotifications(confirmedItems, "invites").length,
    calls: filterAloNotifications(confirmedItems, "calls").length,
    updates: filterAloNotifications(confirmedItems, "updates").length,
    tasks: reminderCurrent && !reminderError ? reminders.length : 0,
  };
  const showInbox = filter !== "tasks";
  const showReminders = filter === "tasks" || (filter === "all" && !searchActive);

  const copyLock = useRef<object | null>(null);
  const [copyBusy, setCopyBusy] = useState(false);
  const copyItem = async (item: PostfachItem) => {
    if (
      copyLock.current ||
      !owner ||
      postfach.isGuest ||
      getAloOwner() !== owner ||
      !rest.some((entry) => entry === item)
    )
      return;
    const token = {};
    const epoch = getAloOwnerEpoch();
    const current = () => getAloOwner() === owner && getAloOwnerEpoch() === epoch;
    copyLock.current = token;
    setCopyBusy(true);
    try {
      if (!navigator.clipboard?.writeText) throw Error("Zwischenablage nicht verfügbar");
      await navigator.clipboard.writeText(formatPostfachCopy(item));
      if (current()) toast("Meldung kopiert.");
    } catch {
      if (current()) toast("Meldung konnte nicht kopiert werden.");
    } finally {
      if (copyLock.current === token) {
        copyLock.current = null;
        setCopyBusy(false);
      }
    }
  };

  const clearMatches =
    clearIntent !== null &&
    owner === clearIntent.owner &&
    owner === getAloOwner() &&
    clearIntent.epoch === getAloOwnerEpoch() &&
    filter === "all" &&
    !searchActive &&
    postfach.available &&
    !postfach.loading &&
    !postfach.syncStatus?.failed &&
    !postfach.syncStatus?.checking &&
    !postfach.mutationPending &&
    !postfach.isGuest &&
    clearIntent.ids.length === rest.length &&
    clearIntent.ids.every((id) => rest.some((item) => item.id === id));

  useEffect(() => {
    setClearIntent(null);
  }, [owner, filter, searchQuery, ownerEpoch]);

  useEffect(() => {
    if (clearIntent) clearCancel.current?.focus();
  }, [clearIntent]);

  const dismissClear = () => {
    setClearIntent(null);
    clearTrigger.current?.focus();
  };

  const confirmClear = async () => {
    if (
      !clearMatches ||
      !clearIntent ||
      clearingRef.current ||
      getAloOwner() !== clearIntent.owner ||
      getAloOwnerEpoch() !== clearIntent.epoch
    )
      return;
    clearingRef.current = true;
    setClearing(true);
    try {
      await postfach.remove(clearIntent.ids);
    } catch {
      if (getAloOwner() === clearIntent.owner && getAloOwnerEpoch() === clearIntent.epoch)
        toast("Der Verlauf konnte nicht aktualisiert werden. Bitte prüfe die Einträge.");
    } finally {
      clearingRef.current = false;
      setClearing(false);
      dismissClear();
    }
  };

  const run = async (item: PostfachItem, action: () => Promise<string>) => {
    if (actionLock.current || !owner || getAloOwner() !== owner) return;
    const epoch = getAloOwnerEpoch();
    const token = {};
    actionLock.current = token;
    setBusy(item.id);
    const isCurrent = () => getAloOwner() === owner && getAloOwnerEpoch() === epoch;
    try {
      const message = await action();
      if (message && isCurrent()) toast(message);
    } catch {
      if (isCurrent()) toast("Aktion nicht bestätigt. Bitte prüfe den aktuellen Status.");
    } finally {
      if (actionLock.current === token) {
        actionLock.current = null;
        setBusy(null);
      }
    }
  };

  const chatLock = useRef(false);
  const [chatBusy, setChatBusy] = useState(false);
  const chat = async (item: PostfachItem) => {
    if (
      chatLock.current ||
      !owner ||
      owner !== getAloOwner() ||
      !item.fromUserId ||
      (item.kind !== "friend_accepted" && item.kind !== "missed_call")
    )
      return;
    const epoch = getAloOwnerEpoch();
    const valid = () => owner === getAloOwner() && epoch === getAloOwnerEpoch();
    chatLock.current = true;
    setChatBusy(true);
    try {
      const id = await openCloudDm(item.fromUserId);
      if (!valid()) return;
      await navigate({ to: "/chat", search: { dm: id } });
    } catch {
      if (valid()) toast("Die Direktnachricht konnte nicht geöffnet werden.");
    } finally {
      chatLock.current = false;
      setChatBusy(false);
    }
  };

  const header = (
    <AppPageHeader
      title="Postfach"
      subtitle="Einladungen, verpasste Anrufe, Updates und Aufgaben"
      actions={
        <Link
          to="/settings/$category"
          params={{ category: "community" }}
          className="alo-page-header-button"
          aria-label="Freunde öffnen"
          title="Freunde"
        >
          <Users size={18} aria-hidden="true" />
        </Link>
      }
    />
  );

  if (postfach.isGuest) {
    return (
      <main className="alo-postfach-page mx-auto w-full max-w-2xl px-4 pb-28 pt-6">
        {header}
        <PostfachGuestOverview />
      </main>
    );
  }

  return (
    <main className="alo-postfach-page mx-auto w-full max-w-2xl px-4 pb-28 pt-6">
      {header}

      <PostfachFilterBar
        filter={filter}
        unreadCount={confirmedItems.length}
        counts={badgeCounts}
        onChange={setFilter}
      />
      {showInbox && (
        <div className="alo-postfach-bar">
          <div data-postfach-compact-search="" data-alo-field className="alo-postfach-search">
            <Search size={18} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <input
              ref={searchInput}
              type="text"
              inputMode="search"
              aria-label="Meldungen suchen"
              placeholder="Suchen"
              value={searchQuery}
              maxLength={150}
              onChange={(event) => changeSearch(event.target.value)}
              className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Suche löschen"
                onClick={() => {
                  changeSearch("");
                  searchInput.current?.focus();
                }}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-full"
              >
                <X size={17} aria-hidden="true" />
              </button>
            )}
          </div>
          {postfach.syncStatus && (
            <section
              aria-label="Postfach-Aktualisierung"
              data-postfach-sync=""
              data-failed={postfach.syncStatus.failed || undefined}
            >
              <button
                type="button"
                disabled={postfach.syncStatus.checking || postfach.mutationPending}
                onClick={() => void postfach.refresh()}
                aria-label={
                  postfach.mutationPending
                    ? "Änderung läuft…"
                    : postfach.syncStatus.checking
                      ? "Wird aktualisiert…"
                      : "Aktualisieren"
                }
                title="Aktualisieren"
                className="alo-postfach-tool"
              >
                <RefreshCw
                  size={17}
                  aria-hidden="true"
                  className={postfach.syncStatus.checking ? "motion-safe:animate-spin" : undefined}
                />
              </button>
              <Link
                to="/settings/$category"
                params={{ category: "notifications" }}
                aria-label="Benachrichtigungseinstellungen öffnen"
                title="Benachrichtigungseinstellungen"
                className="alo-postfach-tool"
              >
                <Settings2 size={18} aria-hidden="true" />
              </Link>
              <div role="status" className="alo-postfach-stand">
                {postfach.syncStatus.failed && (
                  <p>
                    Aktualisierung nicht bestätigt. Bereits geladene Meldungen können veraltet sein.
                  </p>
                )}
                {postfach.syncStatus.lastConfirmed ? (
                  <p>
                    Stand:{" "}
                    <time dateTime={postfach.syncStatus.lastConfirmed}>
                      {formatPostfachWhen(postfach.syncStatus.lastConfirmed, now)?.display}
                    </time>
                  </p>
                ) : (
                  <p>Noch kein bestätigter Abruf.</p>
                )}
              </div>
            </section>
          )}
          {searchActive && (
            <div className="alo-postfach-found">
              <p role="status" className="text-xs text-muted-foreground">
                {postfach.loading
                  ? "Meldungen werden geladen…"
                  : `${postfach.syncStatus?.failed ? "Bereits geladene Treffer" : "Treffer in dieser Auswahl"}: ${visible.length}`}
              </p>
              {otherMatches > 0 && (
                <button
                  type="button"
                  className="min-h-11 rounded-full px-3 text-xs font-medium text-foreground hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => {
                    if (owner !== getAloOwner() || ownerEpoch !== getAloOwnerEpoch()) return;
                    setFilter("all");
                    searchInput.current?.focus();
                  }}
                >
                  Alle durchsuchen · +{otherMatches} geladene Treffer
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {showInbox && !postfach.available && !postfach.loading && (
        <p role="status" className="alo-postfach-note">
          Das Postfach ist für dieses Konto noch nicht verfügbar. Es braucht ein registriertes Konto
          und die Server-Einrichtung der Freunde-Funktion.
        </p>
      )}

      <div className="alo-postfach-parts">
        {showInbox && (filter === "all" || filter === "unread" || filter === "invites") && (
          <section
            aria-labelledby="postfach-open"
            data-postfach-empty={
              postfach.available &&
              !postfach.loading &&
              !postfach.syncStatus?.failed &&
              !open.length
                ? "true"
                : undefined
            }
          >
            <div className="alo-postfach-head">
              <h2 id="postfach-open" tabIndex={-1}>
                Offen {open.length > 0 && <span className="alo-postfach-count">{open.length}</span>}
              </h2>
              {open.some((item) => !item.readAt) && (
                <button
                  type="button"
                  disabled={postfach.mutationPending || postfach.syncStatus?.checking}
                  onClick={() =>
                    void postfach.markRead(
                      open.filter((item) => !item.readAt).map((item) => item.id),
                    )
                  }
                  className="alo-postfach-quiet"
                >
                  {searchActive
                    ? "Gefundene Anfragen als gelesen markieren"
                    : "Alle als gelesen markieren"}
                </button>
              )}
            </div>
            <div className="alo-postfach-asks">
              {postfach.loading && <p className="text-xs text-muted-foreground">Lade…</p>}
              {postfach.available &&
                !postfach.loading &&
                !postfach.syncStatus?.failed &&
                open.length === 0 && (
                  <PostfachEmpty
                    kind="inbox"
                    text={
                      searchActive
                        ? "Keine passenden offenen Einladungen."
                        : "Keine offenen Einladungen."
                    }
                  />
                )}
              {open.map((item) => (
                <PostfachItemCard
                  key={`${ownerEpoch}:${item.id}`}
                  item={item}
                  now={now}
                  busy={busy === item.id}
                >
                  <div className="alo-postfach-answer">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() =>
                        void run(item, () =>
                          item.kind === "friend_request"
                            ? postfach.respondFriend(item, true)
                            : postfach.respondBattle(item, true),
                        )
                      }
                      data-primary=""
                    >
                      Annehmen
                    </button>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() =>
                        void run(item, () =>
                          item.kind === "friend_request"
                            ? postfach.respondFriend(item, false)
                            : postfach.respondBattle(item, false),
                        )
                      }
                    >
                      Ablehnen
                    </button>
                  </div>
                </PostfachItemCard>
              ))}
            </div>
          </section>
        )}

        {showReminders && (
          <section
            aria-labelledby="postfach-reminders"
            data-postfach-empty={
              reminderCurrent && !reminderError && !reminders.length ? "true" : undefined
            }
          >
            <h2 id="postfach-reminders" tabIndex={-1}>
              Aufgaben-Erinnerungen{" "}
              {reminders.length > 0 && (
                <span className="alo-postfach-count">{reminders.length}</span>
              )}
            </h2>
            {reminders.length > 0 && (
              <p className="alo-postfach-hint">Fällig oder innerhalb der nächsten 24 Stunden.</p>
            )}
            {!reminderCurrent ? (
              <LoadPlace count={2}>Aufgaben werden geladen…</LoadPlace>
            ) : reminderError ? (
              <p role="status" className="mt-3 text-sm text-muted-foreground">
                Aufgaben konnten nicht geladen werden.
              </p>
            ) : !reminders.length ? (
              <PostfachEmpty kind="tasks" text="Nichts fällig in den nächsten 24 Stunden." />
            ) : (
              <div data-rise className="alo-postfach-tasks">
                {reminders.slice(0, filter === "all" ? 3 : 10).map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => openReminder(item.id)}
                    className="alo-postfach-task"
                    data-overdue={item.overdue || undefined}
                  >
                    <span className="alo-postfach-clock">
                      <Clock3 size={20} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-medium">{item.title}</span>
                      <time
                        className="block text-xs text-muted-foreground"
                        dateTime={new Date(item.due).toISOString()}
                      >
                        {formatPostfachWhen(new Date(item.due).toISOString(), now)?.display}
                      </time>
                    </span>
                    <span className="alo-postfach-due">{item.overdue ? "Fällig" : "Bald"}</span>
                  </button>
                ))}
                {reminders.length > (filter === "all" ? 3 : 10) && (
                  <button
                    type="button"
                    className="alo-postfach-quiet"
                    onClick={() => {
                      if (filter === "all") {
                        setFilter("tasks");
                        return;
                      }
                      window.dispatchEvent(new CustomEvent("alo-open", { detail: "today" }));
                    }}
                  >
                    {filter === "all" ? "Alle Erinnerungen anzeigen" : "Alle Aufgaben öffnen"}
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {showInbox && (
          <section
            aria-labelledby="postfach-history"
            data-postfach-empty={
              postfach.available &&
              !postfach.loading &&
              !postfach.syncStatus?.failed &&
              !rest.length
                ? "true"
                : undefined
            }
          >
            <div className="alo-postfach-head">
              <h2 id="postfach-history" tabIndex={-1}>
                Verlauf
              </h2>
              {unreadHistory.length > 0 && (
                <button
                  type="button"
                  className="alo-postfach-quiet"
                  disabled={postfach.mutationPending || postfach.syncStatus?.checking}
                  onClick={() => void postfach.markRead(unreadHistory)}
                >
                  Angezeigte als gelesen markieren
                </button>
              )}
            </div>
            <div className="alo-postfach-list">
              {postfach.loading && <LoadPlace>Meldungen werden geladen…</LoadPlace>}
              {postfach.available &&
                !postfach.loading &&
                !postfach.syncStatus?.failed &&
                rest.length === 0 && (
                  <PostfachEmpty
                    kind="history"
                    text={
                      searchActive
                        ? "Keine passenden Meldungen."
                        : "Keine Meldungen in dieser Auswahl."
                    }
                  />
                )}
              {groupPostfachByDate(rest, now).map(({ key, label, entries }) => (
                <section key={key} aria-label={label} data-rise>
                  <h3>{label}</h3>
                  {entries.map((item) => (
                    <PostfachItemCard
                      key={`${ownerEpoch}:${item.id}`}
                      item={item}
                      now={now}
                      busy={busy === item.id}
                      more={{
                        copyBusy,
                        canRemove:
                          !postfach.mutationPending &&
                          !postfach.syncStatus?.checking &&
                          !postfach.syncStatus?.failed,
                        onCopy: () => void copyItem(item),
                        onRemove: () => void postfach.remove([item.id]),
                      }}
                    >
                      <div className="alo-postfach-acts">
                        {item.kind === "battle_accepted" && !item.resolvedAt && item.battleId && (
                          <SmallButton
                            disabled={busy !== null}
                            onClick={() => void run(item, () => postfach.openBattle(item))}
                          >
                            Warteraum öffnen
                          </SmallButton>
                        )}
                        {item.kind === "missed_call" && item.fromUserId && calls.supported && (
                          <SmallButton
                            disabled={calls.inCall}
                            onClick={() =>
                              void calls.startCall(
                                {
                                  id: item.fromUserId!,
                                  name: item.fromName,
                                  avatarUrl: item.fromAvatarUrl,
                                },
                                item.callKind ?? "audio",
                              )
                            }
                          >
                            Zurückrufen
                          </SmallButton>
                        )}
                        {(item.kind === "friend_accepted" || item.kind === "missed_call") &&
                          item.fromUserId && (
                            <SmallButton disabled={chatBusy} onClick={() => void chat(item)}>
                              Schreiben
                            </SmallButton>
                          )}
                      </div>
                    </PostfachItemCard>
                  ))}
                </section>
              ))}
            </div>
            {filter === "all" && !searchActive && rest.length > 0 && (
              <button
                type="button"
                ref={clearTrigger}
                disabled={
                  !owner ||
                  clearing ||
                  !postfach.available ||
                  postfach.loading ||
                  postfach.syncStatus?.failed ||
                  postfach.syncStatus?.checking ||
                  postfach.mutationPending
                }
                onClick={() => {
                  if (!owner || owner !== getAloOwner()) return;
                  setClearIntent({
                    owner,
                    epoch: getAloOwnerEpoch(),
                    ids: rest.map((item) => item.id),
                  });
                }}
                className="alo-postfach-quiet"
                data-danger=""
              >
                Verlauf leeren
              </button>
            )}
            {clearIntent && clearIntent.owner === owner && filter === "all" && !searchActive && (
              <section aria-label="Verlauf leeren bestätigen" className="alo-postfach-confirm">
                <p className="font-medium">Verlauf leeren?</p>
                <p className="mt-1 text-muted-foreground">
                  {clearIntent.ids.length} {clearIntent.ids.length === 1 ? "Eintrag" : "Einträge"}{" "}
                  werden entfernt. Offene Einladungen und Aufgaben bleiben erhalten.
                </p>
                {!clearMatches && !clearing && (
                  <p role="status" className="mt-2 text-muted-foreground">
                    Der Verlauf hat sich geändert. Bitte öffne die Bestätigung erneut.
                  </p>
                )}
                <div className="alo-postfach-answer">
                  <button
                    ref={clearCancel}
                    type="button"
                    disabled={clearing}
                    onClick={dismissClear}
                  >
                    Abbrechen
                  </button>
                  <button
                    type="button"
                    disabled={!clearMatches || clearing}
                    onClick={() => void confirmClear()}
                    data-danger=""
                  >
                    {clearing ? "Wird entfernt…" : "Entfernen"}
                  </button>
                </div>
              </section>
            )}
          </section>
        )}

        {filter === "all" && (
          <section aria-labelledby="postfach-add" data-postfach-plain="">
            <h2 id="postfach-add" tabIndex={-1}>
              Freunde hinzufügen
            </h2>
            <div>
              <FriendCodeCard />
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

function PostfachGuestOverview() {
  const guestSections = [
    {
      id: "postfach-open",
      label: "Offen",
      description: "Freundschafts- und Battle-Einladungen",
    },
    {
      id: "postfach-history",
      label: "Verlauf",
      description: "Verpasste Anrufe und frühere Einladungen",
    },
    {
      id: "postfach-add",
      label: "Freunde",
      description: "Freundescodes teilen und Einladungen senden",
    },
  ];
  return (
    <div data-postfach-guest className="mx-auto mt-6 w-full max-w-xl">
      <div className="rounded-2xl border border-border bg-card px-4 py-4 sm:px-5">
        <h2 className="text-base font-semibold">Postfach für dein Alo-Konto</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Im Gastmodus kannst du das Postfach ansehen. Zum Empfangen und Senden von Einladungen
          brauchst du ein registriertes Konto.
        </p>
        <Link
          to="/settings/$category"
          params={{ category: "profile" }}
          className="mt-3 inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Zum Konto
        </Link>
      </div>
      <ul className="mt-5 divide-y divide-border" aria-label="Funktionen mit Konto">
        {guestSections.map(({ id, label, description }) => (
          <li id={id} tabIndex={-1} key={id} className="scroll-mt-5 px-2 py-3">
            <h2 className="text-sm font-semibold">{label}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SmallButton({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="min-h-11 rounded-full border border-primary/40 px-4 text-sm font-semibold text-[var(--accent-text)] hover:bg-primary/10 disabled:opacity-50"
    >
      {children}
    </button>
  );
}
