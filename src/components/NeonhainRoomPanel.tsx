import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  createNeonhainRoomApi,
  NeonhainRoomUnavailable,
  type NeonhainRoom,
  type NeonhainRoomApi,
  type NeonhainRoomRequest,
} from "@/lib/neonhain-room-api";
import { linkNeonhainRoom } from "@/lib/neonhain-room-link";

type Props = {
  owner: string;
  guest: boolean;
  enabled: boolean;
  pilot?: boolean;
  availability?: (owner: string) => Promise<boolean>;
  target: HTMLElement | null;
  request: NeonhainRoomRequest;
  getFrame: () => WindowProxy | null;
  getFrameEpoch: () => number;
};

/** Stable room controller; the menu portal may disappear while the game continues. */
export function NeonhainRoomPanel(props: Props) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (!props.enabled || props.guest || getAloOwner() !== props.owner) return null;
  const key = props.owner + ":" + epoch;
  return props.pilot ? (
    <PilotRoomGate key={key} {...props} epoch={epoch} />
  ) : (
    <CurrentRoomPanel key={key} {...props} epoch={epoch} />
  );
}

/** Default off until the authenticated server AND private DB gate approve this owner. */
function PilotRoomGate(props: Props & { epoch: number }) {
  const { owner, epoch, availability, target } = props;
  const [allowed, setAllowed] = useState(false);
  const [requested, setRequested] = useState(false);
  const menuOpen = useRef(Boolean(target));
  menuOpen.current = Boolean(target);
  useEffect(() => {
    if (target) setRequested(true);
  }, [target]);
  useEffect(() => {
    if (!requested) return;
    let disposed = false;
    let timer: ReturnType<typeof window.setTimeout> | undefined;
    const current = () =>
      !disposed && getAloOwner() === owner && getAloOwnerEpoch() === epoch;
    async function check() {
      if (!current() || !availability) return;
      let approved = false;
      try {
        approved = (await availability(owner)) === true;
      } catch {
        // Fail closed on network/backend errors as well as a disabled pilot.
      }
      if (!current()) return;
      setAllowed(approved);
      if (approved || menuOpen.current) {
        timer = window.setTimeout(() => void check(), 15_000);
      } else {
        setRequested(false);
      }
    }
    void check();
    return () => {
      disposed = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [availability, owner, epoch, requested]);
  return allowed ? <CurrentRoomPanel {...props} /> : null;
}

const control =
  "min-h-11 rounded-xl border border-border bg-background px-4 py-2 text-sm font-medium hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50";

function CurrentRoomPanel({
  owner,
  epoch,
  request,
  target,
  pilot,
  getFrame,
  getFrameEpoch,
}: Props & { epoch: number }) {
  const current = useMemo(
    () => () => getAloOwner() === owner && getAloOwnerEpoch() === epoch,
    [owner, epoch],
  );
  const api: NeonhainRoomApi = useMemo(
    () => createNeonhainRoomApi(request, owner, current),
    [request, owner, current],
  );
  const [room, setRoom] = useState<NeonhainRoom | null>(null);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState("");
  const [peerCount, setPeerCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [connection, setConnection] = useState<"connecting" | "online" | "retrying">("connecting");
  const alive = useRef(false);
  const currentRoom = useRef<NeonhainRoom | null>(null);
  const unlink = useRef<(() => void) | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      unlink.current?.();
      const last = currentRoom.current;
      currentRoom.current = null;
      if (last && current()) void api.leave(last).catch(() => undefined);
    };
  }, [api, current]);

  useEffect(() => {
    if (!room || !current()) return;
    const stop = linkNeonhainRoom({
      api,
      room,
      current,
      frame: getFrame,
      frameEpoch: getFrameEpoch,
      onSnapshot(snapshot) {
        if (alive.current && current()) setPeerCount(snapshot.peers.length);
      },
      onState(state) {
        if (!alive.current || !current()) return;
        if (state === "closed") {
          currentRoom.current = null;
          setRoom(null);
          setMessage("Dieser Raum wurde geschlossen oder ist abgelaufen.");
        } else setConnection(state);
      },
    });
    unlink.current = stop;
    return () => {
      stop();
      if (unlink.current === stop) unlink.current = null;
    };
  }, [api, room, getFrame, getFrameEpoch, current]);

  const enter = async (action: "create" | "join") => {
    if (busy || room || !current()) return;
    setBusy(true);
    setMessage("");
    setPeerCount(0);
    setConnection("connecting");
    try {
      const next = await (action === "create" ? api.create() : api.join(input));
      if (!alive.current) {
        if (current()) void api.leave(next).catch(() => undefined);
        return;
      }
      if (!current()) return;
      currentRoom.current = next;
      setRoom(next);
      setInput("");
    } catch (error) {
      if (alive.current && current())
        setMessage(
          error instanceof NeonhainRoomUnavailable
            ? "Raum nicht verfügbar. Prüfe den Code oder verlasse zuerst deinen anderen Raum."
            : "Raum konnte nicht geöffnet werden. Prüfe den Code und die Verbindung.",
        );
    } finally {
      if (alive.current && current()) setBusy(false);
    }
  };

  const leave = async () => {
    if (!room || !current() || busy) return;
    // Leave locally before the request. A stale response must not reopen an old room.
    unlink.current?.();
    currentRoom.current = null;
    setRoom(null);
    setPeerCount(0);
    setBusy(true);
    try {
      await api.leave(room);
      if (alive.current && current()) setMessage("Raum verlassen.");
    } catch {
      if (alive.current && current())
        setMessage("Raum lokal verlassen. Der Server konnte das Verlassen nicht bestätigen.");
    } finally {
      if (alive.current && current()) setBusy(false);
    }
  };

  const join = (event: FormEvent) => {
    event.preventDefault();
    void enter("join");
  };

  if (!target) return null;
  return createPortal(
    <section className="space-y-3 rounded-xl border border-border p-3">
      <h3 className="font-semibold">
        Privater Mehrspielerraum · {pilot ? "begrenzter Pilot" : "Testvorschau"}
      </h3>
      <p className="text-sm text-muted-foreground">
        {pilot ? "Zwei freigegebene Konten, ein Raum für höchstens 15 Minuten." : "Bis zu vier Konten."}{" "}
        Nur Fahrzeug- und Figurenpositionen; keine gemeinsamen Spielstände, Missionen, Belohnungen
        oder Kollisionen.
      </p>
      {room ? (
        <div className="space-y-2">
          {room.code && (
            <p className="text-sm">
              Privater Raumcode: <strong className="select-all font-mono">{room.code}</strong>
            </p>
          )}
          <p role="status" className="text-sm">
            {connection === "online"
              ? `Server bestätigt · ${peerCount} andere Spieler mit aktueller Position`
              : connection === "connecting"
                ? "Raum wird verbunden …"
                : "Verbindung unterbrochen · erneuter Versuch …"}
          </p>
          <button type="button" className={control} disabled={busy} onClick={() => void leave()}>
            {room.code ? "Raum schließen" : "Raum verlassen"}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <button
            type="button"
            disabled={busy}
            className={control}
            onClick={() => void enter("create")}
          >
            Privaten Raum erstellen
          </button>
          <form onSubmit={join} className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor="neonhain-room-code">
              Raumcode
            </label>
            <input
              id="neonhain-room-code"
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-3"
              maxLength={9}
              placeholder="ABCD-2345"
              autoComplete="off"
              spellCheck={false}
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
            <button type="submit" className={control} disabled={busy || !input.trim()}>
              Beitreten
            </button>
          </form>
        </div>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </section>,
    target,
  );
}
