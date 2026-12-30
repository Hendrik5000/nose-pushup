import { FriendProfile } from "@/components/friends/FriendProfile";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Flame, MessageCircle, Phone, Swords, Trophy, UserMinus, Video } from "lucide-react";
import { toast } from "sonner";
import { PrivateFriendGroups } from "@/components/friends/PrivateFriendGroups";
import { filterConfirmedFriends, type FriendGroupFilter } from "@/lib/private-friend-groups";
import { FriendMinigamePanel } from "@/components/friends/FriendMinigamePanel";
import { FriendStatusPanel } from "@/components/friends/FriendStatusPanel";
import { FriendCodeCard } from "@/components/friends/FriendCodeCard";
import { PersonAvatar } from "@/components/compete/PersonAvatar";
import { useCalls } from "@/components/calls/CallProvider";
import { usePostfach } from "@/components/postfach/PostfachProvider";
import { loadFriendEntries, friendsClient, removeFriendship } from "@/lib/friends/supabase-friends";
import { openCloudDm } from "@/lib/nexus-cloud";
import type { FriendEntry, SentFriendRequest } from "@/lib/friends/friends-client";
import { BackendNotReadyError } from "@/lib/friends/rpc";
import "./friends/friend-row.css";

type Tab = "friends" | "code" | "sent";

export function FriendsPanel({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const calls = useCalls();
  const postfach = usePostfach();
  const [tab, setTab] = useState<Tab>("friends");
  const [query, setQuery] = useState("");
  const [friendGroupFilter, setFriendGroupFilter] = useState<FriendGroupFilter>(null);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [friendsError, setFriendsError] = useState<string | null>(null);
  const [sent, setSent] = useState<SentFriendRequest[]>([]);
  const [sentError, setSentError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setFriends(await loadFriendEntries(userId));
      setFriendsError(null);
    } catch {
      setFriends([]);
      setFriendsError("Die Freundesliste konnte nicht geladen werden.");
    }
    try {
      setSent(await friendsClient.listSent());
      setSentError(null);
    } catch (error) {
      setSent([]);
      setSentError(
        error instanceof BackendNotReadyError
          ? "Einladungen per Code sind auf dem Server noch nicht eingerichtet."
          : "Einladungen konnten nicht geladen werden.",
      );
    }
    setLoading(false);
  }, [userId]);

  // A friend request that was just accepted or declined changes both lists.
  const postfachSignature = postfach.items
    .map((item) => `${item.id}:${item.resolvedAt ?? ""}`)
    .join("|");
  useEffect(() => {
    void load();
  }, [load, postfachSignature]);

  const withdraw = async (request: SentFriendRequest) => {
    setBusy(request.friendshipId);
    try {
      await friendsClient.withdraw(request.friendshipId);
    } catch {
      toast("Die Einladung konnte nicht zurückgezogen werden.");
    }
    setBusy(null);
    void load();
  };

  const remove = async (friend: FriendEntry) => {
    setBusy(friend.friendshipId);
    const ok = await removeFriendship(friend.friendshipId);
    if (!ok) toast("Der Freund konnte nicht entfernt werden.");
    setConfirmRemove(null);
    setBusy(null);
    void load();
  };

  const message = async (friend: FriendEntry) => {
    setBusy(friend.friendshipId);
    try {
      const id = await openCloudDm(friend.id);
      await navigate({ to: "/chat", search: { dm: id } });
    } catch (error) {
      toast(
        error instanceof BackendNotReadyError
          ? "Freunde-Chat ist auf dem Server noch nicht eingerichtet."
          : "Die Direktnachricht konnte nicht geöffnet werden.",
      );
    } finally {
      setBusy(null);
    }
  };

  const call = (friend: FriendEntry, kind: "audio" | "video") =>
    void calls.startCall(
      { id: friend.id, name: friend.displayName, avatarUrl: friend.avatarUrl },
      kind,
    );

  return (
    <div className="social-friends">
      <div
        role="tablist"
        aria-label="Freunde"
        className="flex overflow-x-auto rounded-full border border-border bg-background/60 p-0.5 text-xs"
      >
        <TabBtn active={tab === "friends"} onClick={() => setTab("friends")}>
          Freunde
        </TabBtn>
        <TabBtn active={tab === "code"} onClick={() => setTab("code")}>
          Code
        </TabBtn>
        <TabBtn active={tab === "sent"} onClick={() => setTab("sent")}>
          Gesendet {sent.length > 0 && `(${sent.length})`}
        </TabBtn>
      </div>

      {postfach.available && postfach.actionableCount > 0 && (
        <button
          type="button"
          onClick={() => void navigate({ to: "/postfach" })}
          className="mt-3 w-full rounded-2xl border border-primary/40 bg-primary/10 px-3 py-2.5 text-left text-xs font-semibold text-primary"
        >
          {postfach.actionableCount} offene Einladung{postfach.actionableCount === 1 ? "" : "en"} im
          Postfach
        </button>
      )}

      <div className="mt-4 space-y-2">
        {tab === "code" && <FriendCodeCard onSent={() => void load()} />}
        {tab === "friends" && !loading && !friendsError && (
          <PrivateFriendGroups userId={userId} friends={friends} onFilter={setFriendGroupFilter} />
        )}
        {tab === "friends" &&
          !loading &&
          !friendsError &&
          friends.length > 0 &&
          filterConfirmedFriends(friends, userId, friendGroupFilter).length === 0 && (
            <p className="text-xs text-muted-foreground">
              Keine bestätigten Freunde in dieser Gruppe.
            </p>
          )}
        {tab === "friends" && friends.length > 0 && (friends.length > 4 || query) && (
          <input
            className="social-search"
            type="search"
            aria-label="Freunde suchen"
            placeholder="Freunde suchen"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        )}{" "}
        {tab !== "code" && loading && (
          <p role="status" className="text-xs text-muted-foreground">
            Freunde werden geladen …
          </p>
        )}
        {!loading &&
          tab === "friends" &&
          (friendsError ? (
            <RetryMessage text={friendsError} onRetry={() => void load()} />
          ) : friends.length === 0 ? (
            <>
              {" "}
              <Empty text="Noch keine Freunde. Tausche im Tab Code deinen Freundescode mit einem Freund." />
              <button type="button" className="social-chip" onClick={() => setTab("code")}>
                Freundescode öffnen
              </button>
            </>
          ) : (
            filterConfirmedFriends(friends, userId, friendGroupFilter)
              .filter((friend) =>
                friend.displayName
                  .toLocaleLowerCase("de-DE")
                  .includes(query.trim().toLocaleLowerCase("de-DE")),
              )
              .map((friend) => (
                <FriendRow
                  key={friend.id}
                  friend={friend}
                  actions={
                    confirmRemove === friend.friendshipId ? (
                      <div className="social-contact-actions">
                        <p className="social-contact-question">Freund entfernen?</p>
                        <RowButton
                          label={`${friend.displayName} wirklich entfernen`}
                          tone="danger"
                          disabled={busy === friend.friendshipId}
                          onClick={() => void remove(friend)}
                        >
                          Entfernen
                        </RowButton>
                        <RowButton label="Abbrechen" onClick={() => setConfirmRemove(null)}>
                          Abbrechen
                        </RowButton>
                      </div>
                    ) : (
                      <div className="social-contact-actions">
                        <RowButton
                          label={`Nachricht an ${friend.displayName}`}
                          tone="primary"
                          icon={<MessageCircle size={18} aria-hidden="true" />}
                          disabled={busy === friend.friendshipId}
                          onClick={() => void message(friend)}
                        >
                          Nachricht
                        </RowButton>
                        <IconButton
                          label={`Battle mit ${friend.displayName}`}
                          onClick={() => void navigate({ to: "/battle" })}
                        >
                          <Swords size={18} aria-hidden="true" />
                        </IconButton>
                        {calls.supported && (
                          <>
                            <IconButton
                              label={`${friend.displayName} anrufen`}
                              disabled={calls.inCall}
                              onClick={() => call(friend, "audio")}
                            >
                              <Phone size={18} aria-hidden="true" />
                            </IconButton>
                            <IconButton
                              label={`Videoanruf mit ${friend.displayName}`}
                              disabled={calls.inCall}
                              onClick={() => call(friend, "video")}
                            >
                              <Video size={18} aria-hidden="true" />
                            </IconButton>
                          </>
                        )}
                        <IconButton
                          label={`${friend.displayName} entfernen`}
                          onClick={() => setConfirmRemove(friend.friendshipId)}
                        >
                          <UserMinus size={18} aria-hidden="true" />
                        </IconButton>
                      </div>
                    )
                  }
                />
              ))
          ))}
        {tab === "friends" && !loading && !friendsError && (
          <>
            <FriendStatusPanel key={userId} userId={userId} friends={friends} />
            <FriendMinigamePanel key={userId + "-minigames"} userId={userId} friends={friends} />
          </>
        )}
        {!loading &&
          tab === "sent" &&
          (sentError ? (
            <RetryMessage text={sentError} onRetry={() => void load()} />
          ) : sent.length === 0 ? (
            <Empty text="Keine offenen Einladungen. Dein Freund muss eine Einladung im Postfach annehmen." />
          ) : (
            sent.map((request) => (
              <FriendRow
                key={request.friendshipId}
                friend={{
                  id: request.toUserId,
                  friendshipId: request.friendshipId,
                  displayName: request.toName,
                  avatarUrl: request.toAvatarUrl,
                  level: 0,
                  xp: 0,
                  streak: 0,
                  battleWins: 0,
                }}
                hideStats
                actions={
                  <RowButton
                    label={`Einladung an ${request.toName} zurückziehen`}
                    disabled={busy === request.friendshipId}
                    onClick={() => void withdraw(request)}
                  >
                    Zurückziehen
                  </RowButton>
                }
              />
            ))
          ))}
      </div>
    </div>
  );
}

function FriendRow({
  friend,
  actions,
  hideStats,
}: {
  friend: FriendEntry;
  actions: React.ReactNode;
  hideStats?: boolean;
}) {
  return (
    <div className="social-contact rounded-2xl border border-border bg-card/40 px-3 py-2.5">
      <div className={`friend-line ${hideStats ? "" : "pr-20"}`}>
        <PersonAvatar id={friend.id} name={friend.displayName} picture={friend.avatarUrl} />
        <div className="min-w-0 flex-1">
          <div title={friend.displayName} className="text-sm font-semibold">
            {friend.displayName}
          </div>
          {!hideStats && (
            <ul className="friend-values">
              <li>Level {friend.level}</li>
              {friend.streak > 0 && (
                <li data-tone="streak">
                  <Flame aria-hidden="true" />
                  <span className="sr-only">Serie </span>
                  {friend.streak} {friend.streak === 1 ? "Tag" : "Tage"}
                </li>
              )}
              {friend.battleWins > 0 && (
                <li data-tone="wins">
                  <Trophy aria-hidden="true" />
                  {friend.battleWins} {friend.battleWins === 1 ? "Sieg" : "Siege"}
                </li>
              )}
            </ul>
          )}
        </div>
      </div>
      {!hideStats && <FriendProfile friend={friend} />}
      <div className="social-contact-row mt-2">{actions}</div>
    </div>
  );
}

function RowButton({
  children,
  onClick,
  label,
  icon,
  disabled,
  tone,
}: {
  children: React.ReactNode;
  onClick: () => void;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  tone?: "primary" | "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      data-tone={tone}
      className="social-contact-button transition disabled:opacity-50"
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}

function IconButton({
  children,
  onClick,
  label,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="social-contact-button transition disabled:opacity-50"
      data-icon=""
    >
      {children}
    </button>
  );
}

function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`flex-1 whitespace-nowrap rounded-full px-3 py-1.5 transition ${
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="rounded-2xl border border-border bg-card/40 p-4 text-center text-xs text-muted-foreground">
      {text}
    </p>
  );
}

function RetryMessage({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-border bg-card/40 p-4 text-center text-xs text-muted-foreground"
    >
      <p>{text}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 min-h-11 rounded-full border border-primary/40 px-4 py-2 font-semibold text-primary hover:bg-primary/10"
      >
        Erneut versuchen
      </button>
    </div>
  );
}
