import { useEffect, useRef, useState, type FormEvent } from "react";
import type { NeonhainRoom, NeonhainRoomApi } from "../lib/neonhain-room-api";
import { linkNeonhainRoom } from "../lib/neonhain-room-link";

const control =
  "min-h-11 rounded-xl bg-white/10 px-4 py-2 text-sm font-medium hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-50";

export function NeonhainRoomPanel({
  api,
  getFrame,
  guest,
  shown,
}: {
  api: NeonhainRoomApi;
  getFrame: () => WindowProxy | null;
  guest: boolean;
  shown: boolean;
}) {
  const [room, setRoom] = useState<NeonhainRoom | null>(null);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState("");
  const [peerCount, setPeerCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [connection, setConnection] = useState<"connecting" | "online" | "retrying">("connecting");
  const alive = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  const currentRoom = useRef<NeonhainRoom | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stop.current?.();
      const last = currentRoom.current;
      currentRoom.current = null;
      if (last) void api.leave(last.id).catch(() => undefined);
    };
  }, [api]);

  useEffect(() => {
    if (!room || guest) return;
    const unlink = linkNeonhainRoom({
      api,
      room: room.id,
      frame: getFrame,
      onSnapshot: (snapshot) => {
        if (alive.current) setPeerCount(snapshot.peers.length);
      },
      onState: (state) => {
        if (!alive.current) return;
        if (state === "closed") {
          currentRoom.current = null;
          setRoom(null);
          setMessage("Dieser Raum wurde geschlossen oder ist abgelaufen.");
        } else setConnection(state);
      },
    });
    stop.current = unlink;
    return () => {
      unlink();
      if (stop.current === unlink) stop.current = null;
    };
  }, [api, getFrame, guest, room]);

  async function enter(action: "create" | "join") {
    if (busy || room || guest) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await (action === "create" ? api.create() : api.join(input));
      if (!alive.current) {
        void api.leave(result.id).catch(() => undefined);
        return;
      }
      currentRoom.current = result;
      setConnection("connecting");
      setPeerCount(0);
      setRoom(result);
    } catch (error) {
      if (alive.current) {
        const validation =
          error instanceof Error && error.message === "Gib den achtstelligen Raumcode ein.";
        setMessage(
          validation
            ? error.message
            : action === "join"
              ? "Beitritt nicht möglich. Prüfe den Raumcode oder lass dir einen neuen schicken."
              : "Der Raum konnte nicht erstellt werden. Versuch es noch einmal.",
        );
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  async function leave() {
    if (!room || busy) return;
    setBusy(true);
    setMessage("");
    try {
      await api.leave(room.id);
      if (!alive.current) return;
      stop.current?.();
      currentRoom.current = null;
      setRoom(null);
      setMessage(room.code ? "Du hast den Raum geschlossen." : "Du hast den Raum verlassen.");
    } catch {
      if (alive.current) setMessage("Verlassen hat nicht geklappt. Versuch es noch einmal.");
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void enter("join");
  }

  return (
    <section
      hidden={!shown}
      className="space-y-3 rounded-2xl bg-neutral-950 p-4 text-white"
      aria-label="Neonhain-Multiplayer"
    >
      <h2 className="text-base font-semibold">Multiplayer</h2>
      {guest ? (
        <p className="text-sm text-neutral-300">Melde dich bei Alo an, um mit anderen zu fahren.</p>
      ) : room ? (
        <div className="space-y-3">
          <p className="text-sm text-neutral-300" role="status">
            {connection === "retrying"
              ? "Verbindung unterbrochen. Neuer Versuch …"
              : connection === "connecting"
                ? "Verbindung wird aufgebaut …"
                : peerCount
                  ? `${peerCount} ${peerCount === 1 ? "andere Person fährt" : "andere Personen fahren"} gerade mit.`
                  : "Verbunden. Noch niemand fährt mit."}
          </p>
          {room.code && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <code className="text-lg tracking-wider">
                {room.code.slice(0, 4)}-{room.code.slice(4)}
              </code>
              <button
                className={control}
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(room.code!);
                    setMessage("Raumcode kopiert.");
                  } catch {
                    setMessage(
                      "Kopieren nicht möglich. Du kannst den angezeigten Code abschreiben.",
                    );
                  }
                }}
              >
                Code kopieren
              </button>
            </div>
          )}
          <button type="button" className={control} disabled={busy} onClick={() => void leave()}>
            {room.code ? "Raum schließen" : "Raum verlassen"}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-neutral-300">
            Fahrt privat zusammen. Nur wer den Raumcode hat, kann beitreten.
          </p>
          <button
            type="button"
            className={control}
            disabled={busy}
            onClick={() => void enter("create")}
          >
            Raum erstellen
          </button>
          <form className="flex flex-wrap items-end gap-2" onSubmit={submit}>
            <label className="min-w-32 flex-1 text-sm">
              Raumcode
              <input
                className="mt-1 min-h-11 w-full rounded-xl bg-neutral-900 px-3 font-mono uppercase"
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="characters"
                maxLength={9}
                placeholder="ABCD-EFGH"
                value={input}
                onChange={(event) => setInput(event.target.value)}
              />
            </label>
            <button type="submit" className={control} disabled={busy || input.trim().length < 8}>
              Beitreten
            </button>
          </form>
        </div>
      )}
      {message && (
        <p className="text-sm text-neutral-300" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
