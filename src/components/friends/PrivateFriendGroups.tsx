import { UsersRound } from "lucide-react";
import { SettingsPlace } from "@/components/settings/SettingsPieces";
import { useEffect, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  FRIEND_GROUPS_CHANGED,
  readFriendGroups,
  saveFriendGroup,
  removeFriendGroup,
  type PrivateFriendGroup,
  type FriendGroupFilter,
} from "@/lib/private-friend-groups";
type Props = {
  userId: string;
  friends: readonly { id: string; displayName: string | null }[];
  onFilter: (filter: FriendGroupFilter) => void;
};
export function PrivateFriendGroups(props: Props) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (!props.userId || getAloOwner() !== props.userId) return null;
  return <GroupBody key={props.userId + ":" + epoch} {...props} epoch={epoch} />;
}
function GroupBody({ userId, friends, onFilter, epoch }: Props & { epoch: number }) {
  const [rows, setRows] = useState<PrivateFriendGroup[]>([]);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<PrivateFriendGroup | undefined>();
  const [name, setName] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [remove, setRemove] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const refresh = () => {
      try {
        setRows(readFriendGroups(userId, epoch));
        setReady(true);
      } catch (e) {
        setReady(false);
        setRows([]);
        setMessage(e instanceof Error ? e.message : "Gruppen nicht verfügbar.");
      }
    };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener(FRIEND_GROUPS_CHANGED, refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener(FRIEND_GROUPS_CHANGED, refresh);
    };
  }, [userId, epoch]);
  const group = ready ? rows.find((g) => g.id === selected) : undefined;
  useEffect(() => {
    onFilter(group ? { owner: userId, epoch, ids: group.friendIds } : null);
  }, [onFilter, group, userId, epoch]);
  const reset = () => {
    setEditing(undefined);
    setName("");
    setMembers([]);
    setRemove(null);
  };
  const act = (fn: () => PrivateFriendGroup[], success: string) => {
    try {
      const next = fn();
      setRows(next);
      setMessage(success);
      return next;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Nicht gespeichert.");
      return null;
    }
  };
  return (
    <details className="settings-fold">
      <summary className="settings-place">
        <SettingsPlace icon={UsersRound} turn={-70} title="Meine Freundesgruppen">
          {rows.length || "Noch keine"}
        </SettingsPlace>
      </summary>
      <div className="settings-fold-body">
        <p className="text-xs text-muted-foreground">
          Private Sortierung auf diesem Gerät. Andere Freunde sehen deine Gruppen nicht; es werden
          keine neuen Chats angelegt.
        </p>
        <div role="group" aria-label="Freundesgruppe filtern" className="flex flex-wrap gap-2">
          <button
            type="button"
            className="min-h-10 rounded-full border px-3 text-xs"
            aria-pressed={!group}
            onClick={() => setSelected(null)}
          >
            Alle Freunde
          </button>
          {rows.map((g) => (
            <button
              type="button"
              className="min-h-10 rounded-full border px-3 text-xs"
              key={g.id}
              aria-pressed={g.id === group?.id}
              onClick={() => setSelected(g.id)}
            >
              {g.name} · {friends.filter((f) => g.friendIds.includes(f.id)).length}
            </button>
          ))}
        </div>
        {group && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-11 rounded-xl border px-3 text-xs"
              disabled={!ready}
              onClick={() => {
                setEditing(group);
                setName(group.name);
                setMembers(group.friendIds.filter((id) => friends.some((f) => f.id === id)));
                setRemove(null);
              }}
            >
              Gruppe bearbeiten
            </button>
            {remove === group.id ? (
              <>
                <button
                  type="button"
                  className="min-h-11 rounded-xl border px-3 text-xs"
                  disabled={!ready}
                  onClick={() => {
                    if (
                      act(
                        () => removeFriendGroup(userId, epoch, group),
                        "Gruppe entfernt. Freundschaften bleiben erhalten.",
                      )
                    ) {
                      setSelected(null);
                      reset();
                    }
                  }}
                >
                  Entfernen bestätigen
                </button>
                <button
                  type="button"
                  className="min-h-11 rounded-xl border px-3 text-xs"
                  onClick={() => setRemove(null)}
                >
                  Abbrechen
                </button>
              </>
            ) : (
              <button
                type="button"
                className="min-h-11 rounded-xl border px-3 text-xs"
                disabled={!ready}
                onClick={() => setRemove(group.id)}
              >
                Gruppe entfernen …
              </button>
            )}
          </div>
        )}
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            const next = act(
              () =>
                saveFriendGroup(
                  userId,
                  epoch,
                  name,
                  members.filter((id) => friends.some((f) => f.id === id)),
                  friends.map((f) => f.id),
                  editing,
                ),
              editing ? "Gruppe geändert." : "Gruppe erstellt.",
            );
            if (next) {
              const saved = next.find((g) => g.name === name.trim());
              setSelected(saved?.id ?? null);
              reset();
            }
          }}
        >
          <label className="block text-xs">
            {editing ? "Gruppenname bearbeiten" : "Neue Gruppe"}
            <input
              required
              maxLength={48}
              value={name}
              disabled={!ready}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 text-sm"
            />
          </label>
          {name.trim() && (
            <fieldset className="max-h-52 overflow-auto rounded-xl border p-2">
              <legend className="text-xs">Bestätigte Freunde</legend>
              {friends.length === 0 && (
                <p className="text-xs text-muted-foreground">Noch keine bestätigten Freunde.</p>
              )}
              {friends.map((friend) => (
                <label key={friend.id} className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={members.includes(friend.id)}
                    disabled={!ready}
                    onChange={(event) =>
                      setMembers((prev) =>
                        event.target.checked
                          ? [...new Set([...prev, friend.id])]
                          : prev.filter((id) => id !== friend.id),
                      )
                    }
                  />
                  <span className="min-w-0 break-words">
                    {friend.displayName?.trim() || "Freund"}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="min-h-11 rounded-xl bg-primary px-4 text-xs text-primary-foreground"
              disabled={!ready || !name.trim()}
            >
              {editing ? "Änderungen speichern" : "Gruppe anlegen"}
            </button>
            {editing && (
              <button
                type="button"
                className="min-h-11 rounded-xl border px-3 text-xs"
                onClick={reset}
              >
                Abbrechen
              </button>
            )}
          </div>
        </form>
        {message && (
          <p role="status" className="text-xs">
            {message}
          </p>
        )}
      </div>
    </details>
  );
}
