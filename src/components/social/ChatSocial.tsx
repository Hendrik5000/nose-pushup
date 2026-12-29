import { useCallback, useState } from "react";
import { callSocial, type GroupMember, type GroupRole } from "@/lib/social";
import {
  BUTTON,
  ConfirmButton,
  FIELD,
  FriendChecks,
  FriendPick,
  SocialState,
  useSocial,
} from "./parts";

export function BlockPerson({
  person,
  onBlocked,
}: {
  person: { id: string; name: string };
  onBlocked: () => void;
}) {
  const [status, setStatus] = useState("");
  return (
    <div className="space-y-2 p-4">
      <ConfirmButton
        label={`${person.name} blockieren`}
        question={`${person.name} blockieren? Die Freundschaft endet, und ihr könnt euch nicht mehr schreiben. ${person.name} wird nicht benachrichtigt.`}
        confirm="Ja, blockieren"
        onConfirm={() =>
          void callSocial("set_block", { p_user: person.id, p_block: true }).then(
            onBlocked,
            (error: Error) => setStatus(error.message),
          )
        }
      />
      <p role="status" className="text-sm">
        {status}
      </p>
    </div>
  );
}

const ROLE: Record<GroupRole, string> = {
  owner: "Besitzer",
  moderator: "Moderator",
  member: "Mitglied",
};

export function GroupTools({
  userId,
  groupId,
  onChanged,
  onLeft,
}: {
  userId: string;
  groupId: string;
  onChanged: () => void;
  onLeft: () => void;
}) {
  const load = useCallback(
    () => callSocial<GroupMember[]>("group_members", { p_group: groupId }),
    [groupId],
  );
  const { data, failed, status, busy, reload, act } = useSocial<GroupMember[]>(load);
  if (!data) return <SocialState failed={failed} onRetry={() => void reload()} />;
  const mine = data.find((person) => person.user_id === userId)?.role ?? "member";
  const change = async (person: string, action: string, done: string) => {
    const worked = await act(
      () => callSocial("group_change", { p_group: groupId, p_user: person, p_action: action }),
      done,
    );
    if (worked) onChanged();
    return worked;
  };
  return (
    <div className="space-y-3 p-4">
      <h3 className="text-sm font-semibold">Mitglieder</h3>
      <ul className="space-y-3">
        {data.map((person) => (
          <li key={person.user_id} className="space-y-2 text-sm">
            <span>
              <strong className="break-words">
                {person.user_id === userId ? "Du" : person.name}
              </strong>{" "}
              · {ROLE[person.role]}
            </span>
            {person.user_id !== userId && (
              <span className="flex flex-wrap gap-2">
                {mine === "owner" && (
                  <button
                    type="button"
                    className={BUTTON}
                    disabled={busy}
                    onClick={() =>
                      void change(
                        person.user_id,
                        person.role === "member" ? "moderator" : "member",
                        "Rolle geändert.",
                      )
                    }
                  >
                    {person.role === "member" ? "Zum Moderator machen" : "Moderation entziehen"}
                  </button>
                )}
                {(mine === "owner" || (mine === "moderator" && person.role === "member")) && (
                  <ConfirmButton
                    label="Entfernen"
                    question={`${person.name} aus der Gruppe entfernen?`}
                    confirm="Ja, entfernen"
                    disabled={busy}
                    onConfirm={() => void change(person.user_id, "remove", "Entfernt.")}
                  />
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
      {mine !== "member" && (
        <FriendPick
          userId={userId}
          label="Freund hinzufügen"
          action="Hinzufügen"
          without={data.map((person) => person.user_id)}
          disabled={busy}
          onPick={(id) => void change(id, "add", "Hinzugefügt.")}
        />
      )}
      <ConfirmButton
        label="Gruppe verlassen"
        question={
          data.length === 1
            ? "Du bist allein in der Gruppe. Beim Verlassen wird sie mit allen Nachrichten gelöscht."
            : mine === "owner"
              ? "Gruppe verlassen? Ein Moderator oder das älteste Mitglied wird Besitzer."
              : "Gruppe verlassen?"
        }
        confirm="Ja, verlassen"
        disabled={busy}
        onConfirm={() =>
          void callSocial("group_change", {
            p_group: groupId,
            p_user: userId,
            p_action: "leave",
          }).then(onLeft, () => void reload())
        }
      />
      <p role="status" className="text-sm">
        {status}
      </p>
    </div>
  );
}

export function NewGroup({ userId, onOpen }: { userId: string; onOpen: (id: string) => void }) {
  const [name, setName] = useState("");
  const [people, setPeople] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <details>
      <summary className="min-h-11 content-center font-medium">Private Gruppe mit Freunden</summary>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim() || !people.length || busy) return;
          setBusy(true);
          setStatus("");
          callSocial<string>("group_create", { p_name: name, p_members: people })
            .then(onOpen, (error: Error) => setStatus(error.message))
            .finally(() => setBusy(false));
        }}
      >
        <label className="block text-sm">
          Name der Gruppe
          <input
            className={FIELD}
            value={name}
            maxLength={60}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <FriendChecks userId={userId} legend="Mitglieder" chosen={people} onChange={setPeople} />
        <button type="submit" className={BUTTON} disabled={busy || !name.trim() || !people.length}>
          {busy ? "Wird erstellt …" : "Gruppe erstellen"}
        </button>
        <p role="status" className="text-sm">
          {status}
        </p>
      </form>
    </details>
  );
}
