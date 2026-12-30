import { Gamepad2 } from "lucide-react";
import { SettingsPlace } from "@/components/settings/SettingsPieces";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { FriendEntry } from "@/lib/friends/friends-client";

type Round = {
  id: string;
  friendship_id: string;
  host_id: string;
  guest_id: string;
  phase: "pending" | "active" | "finished" | "cancelled";
  revision: number;
  board: string;
  winner: "X" | "O" | "draw" | null;
};
type Result = PromiseLike<{ data: unknown; error: unknown }>;
type Table = {
  select(columns: string): {
    eq(column: string, value: string): Result;
    order(column: string, opts: { ascending: boolean }): { limit(n: number): Result };
  };
  insert(values: Record<string, unknown>): { select(columns: string): Result };
  update(values: Record<string, unknown>): {
    eq(
      column: string,
      value: unknown,
    ): { eq(column: string, value: unknown): { select(columns: string): Result } };
  };
};
const columns = "id,friendship_id,host_id,guest_id,phase,revision,board,winner";
const table = () =>
  (supabase as unknown as { from(name: string): Table }).from("friend_minigame_rounds");
function isRound(value: unknown): value is Round {
  if (!value || typeof value !== "object") return false;
  const r = value as Partial<Round>;
  return (
    typeof r.id === "string" &&
    typeof r.friendship_id === "string" &&
    typeof r.host_id === "string" &&
    typeof r.guest_id === "string" &&
    typeof r.board === "string" &&
    /^[.XO]{9}$/.test(r.board) &&
    typeof r.revision === "number" &&
    Number.isInteger(r.revision) &&
    ["pending", "active", "finished", "cancelled"].includes(r.phase ?? "") &&
    [null, "X", "O", "draw"].includes(r.winner ?? null)
  );
}
function myMark(round: Round, userId: string) {
  return round.host_id === userId ? "X" : "O";
}
function canMove(round: Round, userId: string) {
  return (
    round.phase === "active" &&
    myMark(round, userId) === (round.board.replaceAll(".", "").length % 2 === 0 ? "X" : "O")
  );
}
export function FriendMinigamePanel({
  userId,
  friends,
  invitations,
  onInvite,
}: {
  invitations?: Set<string>;
  onInvite?: (id: string) => void;
  userId: string;
  friends: FriendEntry[];
}) {
  const [open, setOpen] = useState(false);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [selectedFriend, setSelectedFriend] = useState("");
  const [selectedRound, setSelectedRound] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const generation = useRef(0);
  const friendIds = friends
    .map((f) => f.id)
    .sort()
    .join(",");
  const friendIdSet = new Set(friendIds.split(","));
  const friendshipIds = friends
    .map((f) => f.friendshipId)
    .sort()
    .join(",");
  const visible = (r: Round) =>
    new Set(friendshipIds.split(",")).has(r.friendship_id) &&
    ((r.host_id === userId && friendIdSet.has(r.guest_id)) ||
      (r.guest_id === userId && friendIdSet.has(r.host_id)));
  const requested = useRef("");
  const round = rounds.find((r) => r.id === selectedRound && visible(r));
  async function openInvitation(key: string) {
    if (!open || lock.current || !invitations?.has(key)) return;
    const ticket = generation.current;
    lock.current = true;
    setBusy(true);
    setSelectedRound("");
    requested.current = "";
    try {
      const auth = await supabase.auth.getUser();
      if (
        ticket !== generation.current ||
        auth.error ||
        auth.data.user?.id !== userId ||
        auth.data.user.is_anonymous
      )
        throw Error();
      const result = await table().select(columns).eq("id", key);
      if (ticket !== generation.current) return;
      const row = Array.isArray(result.data) && result.data.length === 1 ? result.data[0] : null;
      if (result.error || !isRound(row) || row.id !== key || !visible(row)) throw Error();
      setRounds((list) => [row, ...list.filter((r) => r.id !== key)]);
      requested.current = key;
      setSelectedRound(key);
      setMessage("");
    } catch {
      if (ticket === generation.current) setMessage("Einladung nicht mehr verfügbar.");
    } finally {
      if (ticket === generation.current) {
        lock.current = false;
        setBusy(false);
      }
    }
  }
  async function sync(
    action?: { round: Round; changes: Record<string, unknown> } | { guest: string },
  ) {
    if (!open || lock.current || document.visibilityState === "hidden") return;
    const token = generation.current;
    lock.current = true;
    setBusy(true);
    try {
      if (action) {
        const { data: session, error } = await supabase.auth.getUser();
        if (token !== generation.current) return;
        if (error || session.user?.id !== userId || session.user.is_anonymous) throw new Error();
        const result =
          "guest" in action
            ? await table()
                .insert({
                  host_id: userId,
                  guest_id: action.guest,
                  friendship_id: friends.find((f) => f.id === action.guest)?.friendshipId,
                })
                .select(columns)
            : await table()
                .update({ ...action.changes, revision: action.round.revision + 1 })
                .eq("id", action.round.id)
                .eq("revision", action.round.revision)
                .select(columns);
        if (token !== generation.current) return;
        if (
          result.error ||
          !Array.isArray(result.data) ||
          result.data.length !== 1 ||
          !isRound(result.data[0]) ||
          !visible(result.data[0])
        ) {
          setMessage(
            "Aktion nicht bestätigt. Bitte aktualisieren; möglicherweise hat sich die Runde geändert.",
          );
        } else {
          setSelectedRound(result.data[0].id);
          setMessage("");
        }
      }
      const result = await table()
        .select(columns)
        .order("updated_at", { ascending: false })
        .limit(50);
      if (token !== generation.current) return;
      if (result.error || !Array.isArray(result.data)) throw new Error();
      const next = result.data.filter(isRound).filter(visible);
      const key = requested.current;
      if (key && !next.some((r) => r.id === key)) {
        const exact = await table().select(columns).eq("id", key);
        if (token !== generation.current) return;
        const row = Array.isArray(exact.data) && exact.data.length === 1 ? exact.data[0] : null;
        if (!exact.error && isRound(row) && row.id === key && visible(row)) next.unshift(row);
        else requested.current = "";
      }
      setRounds(next);
      setLoaded(true);
      if (!action)
        setMessage((previous) =>
          previous.startsWith("Gemeinsame Spiele nicht verfügbar") ? "" : previous,
        );
    } catch {
      if (token !== generation.current) return;
      setMessage("Gemeinsame Spiele nicht verfügbar. Keine lokale Ersatzrunde gestartet.");
      requested.current = "";
      setRounds([]);
      setLoaded(false);
    } finally {
      if (token === generation.current) {
        lock.current = false;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    generation.current += 1;
    lock.current = false;
    requested.current = "";
    setRounds([]);
    setLoaded(false);
    setBusy(false);
    setMessage("");
    setSelectedRound("");
    setSelectedFriend(onInvite && friends.length === 1 ? friends[0].id : "");
    if (open) {
      void sync();
      const interval = window.setInterval(() => {
        void sync();
      }, 5000);
      const onVisible = () => {
        if (!document.hidden) void sync();
      };
      document.addEventListener("visibilitychange", onVisible);
      return () => {
        generation.current += 1;
        window.clearInterval(interval);
        document.removeEventListener("visibilitychange", onVisible);
      };
    }
    return () => {
      generation.current += 1;
    };
    // Only the account-scoped panel visibility and accepted friend IDs determine this reader.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, friendIds, friendshipIds, userId]);
  const name = (id: string) => friends.find((f) => f.id === id)?.displayName ?? "Freund";
  const update = (changes: Record<string, unknown>) => {
    if (round && !busy) void sync({ round, changes });
  };
  return (
    <section className="settings-fold space-y-3" data-open={open || undefined}>
      <button
        type="button"
        className="settings-place"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <SettingsPlace icon={Gamepad2} turn={170} title="Gemeinsam spielen">
          Drei gewinnt mit deinen Freunden
        </SettingsPlace>
      </button>
      {open && (
        <>
          <p className="text-xs text-muted-foreground">
            Drei gewinnt. Private Runden mit bestätigten Freunden, ohne XP oder Rangliste.
          </p>
          {invitations &&
            [...invitations]
              .reverse()
              .slice(0, 20)
              .map((key) => (
                <button
                  type="button"
                  key={key}
                  className="alo-btn"
                  disabled={busy}
                  onClick={() => void openInvitation(key)}
                >
                  Spieleabend öffnen · {key.slice(0, 8)}
                </button>
              ))}
          <button type="button" className="text-sm underline" onClick={() => void sync()}>
            Runden aktualisieren
          </button>
          {message && (
            <p role="status" className="text-xs text-muted-foreground">
              {message}
            </p>
          )}
          {loaded && (
            <>
              <label className="block text-xs">
                Freund auswählen
                <select
                  className="block w-full rounded-xl border border-border bg-background p-2 text-sm"
                  value={selectedFriend}
                  onChange={(e) => setSelectedFriend(e.target.value)}
                >
                  <option value="">Auswählen</option>
                  {friends.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.displayName}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={busy || !selectedFriend || !friendIdSet.has(selectedFriend)}
                className="rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50"
                onClick={() => void sync({ guest: selectedFriend })}
              >
                Einladung erstellen
              </button>
              {rounds.length === 0 && (
                <p className="text-xs text-muted-foreground">Noch keine Runden.</p>
              )}
              <ul className="space-y-1">
                {rounds.filter(visible).map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      aria-pressed={selectedRound === r.id}
                      onClick={() => {
                        requested.current = r.id;
                        setSelectedRound(r.id);
                      }}
                      className="w-full rounded-xl border border-border p-2 text-left text-sm"
                    >
                      {name(r.host_id === userId ? r.guest_id : r.host_id)} ·{" "}
                      {r.phase === "pending"
                        ? r.guest_id === userId
                          ? "Einladung erhalten"
                          : "Wartet auf Annahme"
                        : r.phase === "active"
                          ? "Läuft"
                          : r.phase === "finished"
                            ? "Beendet"
                            : "Abgebrochen"}
                    </button>
                  </li>
                ))}
              </ul>
              {round && (
                <>
                  {onInvite &&
                    round.host_id === userId &&
                    ["pending", "active"].includes(round.phase) &&
                    !invitations?.has(round.id) && (
                      <button
                        type="button"
                        className="alo-btn"
                        disabled={busy}
                        onClick={() => onInvite(round.id)}
                      >
                        Diese Runde im Chat teilen
                      </button>
                    )}
                  <p role="status" className="text-sm">
                    {round.phase === "finished"
                      ? round.winner === "draw"
                        ? "Unentschieden"
                        : round.winner === myMark(round, userId)
                          ? "Gewonnen!"
                          : "Dein Freund hat gewonnen."
                      : round.phase === "active"
                        ? canMove(round, userId)
                          ? "Du bist dran"
                          : "Dein Freund ist dran"
                        : round.phase === "pending"
                          ? "Einladung noch nicht angenommen"
                          : "Runde abgebrochen"}
                  </p>
                  {round.phase === "pending" && round.guest_id === userId && (
                    <button
                      type="button"
                      disabled={busy}
                      className="rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground"
                      onClick={() => update({ phase: "active" })}
                    >
                      Annehmen
                    </button>
                  )}
                  {(round.phase === "active" || round.phase === "finished") && (
                    <div
                      className="grid max-w-64 grid-cols-3 gap-2"
                      aria-label="Drei gewinnt Spielfeld"
                    >
                      {[...round.board].map((mark, i) => (
                        <button
                          key={i}
                          type="button"
                          aria-label={`Feld ${i + 1}: ${mark === "." ? "frei" : mark}`}
                          disabled={busy || mark !== "." || !canMove(round, userId)}
                          className="aspect-square rounded-xl border border-border text-2xl font-semibold disabled:opacity-60"
                          onClick={() =>
                            update({
                              board:
                                round.board.slice(0, i) +
                                myMark(round, userId) +
                                round.board.slice(i + 1),
                            })
                          }
                        >
                          {mark === "." ? "" : mark}
                        </button>
                      ))}
                    </div>
                  )}
                  {(round.phase === "pending" || round.phase === "active") && (
                    <button
                      type="button"
                      disabled={busy}
                      className="text-sm underline"
                      onClick={() => update({ phase: "cancelled" })}
                    >
                      Runde abbrechen
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
