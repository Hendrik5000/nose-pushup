import { callSocial } from "@/lib/social";
import { useState } from "react";
import { FriendPick } from "./parts";

/** Only for the owner: a private club has no public code and no place in the league. */
export function ClubPrivacy({
  userId,
  clubId,
  isPrivate,
  members,
  onChanged,
}: {
  userId: string;
  clubId: string;
  isPrivate: boolean;
  members: string[];
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const run = async (name: string, args: Record<string, unknown>, done: string) => {
    setBusy(true);
    setStatus("");
    try {
      await callSocial(name, { p_club: clubId, ...args });
      setStatus(done);
      onChanged();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Nicht gespeichert.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          className="size-5 shrink-0"
          checked={isPrivate}
          disabled={busy}
          onChange={(event) =>
            void run(
              "set_club_private",
              { p_private: event.target.checked },
              event.target.checked ? "Der Club ist jetzt privat." : "Der Code gilt wieder.",
            )
          }
        />
        <span>
          Privater Club
          <small className="block">
            Beitritt nur mit persönlicher Einladung. Kein Code, keine Liga.
          </small>
        </span>
      </label>
      <FriendPick
        userId={userId}
        label="Freund einladen"
        action="Einladen"
        without={members}
        disabled={busy}
        onPick={(id) =>
          void run("invite_to_club", { p_friend: id }, "Eingeladen. Gültig für 14 Tage.")
        }
      />
      <p role="status">{status}</p>
    </div>
  );
}
