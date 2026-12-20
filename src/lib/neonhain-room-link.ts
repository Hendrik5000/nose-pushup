import {
  NeonhainRoomUnavailable,
  type NeonhainRoomApi,
  type NeonhainSnapshot,
} from "./neonhain-room-api";
import { NEONHAIN_UPDATE_MS, readFramePose, type NeonhainPose } from "./neonhain-room-protocol";

const EMPTY: NeonhainSnapshot = { peers: [], version: 0 };

export function linkNeonhainRoom({
  room,
  api,
  frame,
  onSnapshot,
  onState,
  host = window,
}: {
  room: string;
  api: NeonhainRoomApi;
  frame: () => WindowProxy | null;
  onSnapshot: (snapshot: NeonhainSnapshot) => void;
  onState: (state: "online" | "retrying" | "closed") => void;
  host?: Pick<Window, "addEventListener" | "removeEventListener" | "setTimeout" | "clearTimeout">;
}) {
  let stopped = false;
  let timeout: ReturnType<Window["setTimeout"]> | undefined;
  let pose: NeonhainPose | undefined;
  let poseSource: WindowProxy | null = null;
  let frameSequence = -1;
  let lastSent = -1;
  let version = -1;
  let failures = 0;
  let disconnected = false;
  const onMessage = (event: MessageEvent) => {
    const source = frame();
    const next = readFramePose(event, source);
    if (!next || stopped) return;
    if (poseSource !== source) {
      poseSource = source;
      frameSequence = -1;
      pose = undefined;
    }
    if (next.sequence > frameSequence) {
      frameSequence = next.sequence;
      pose = next;
    }
  };
  host.addEventListener("message", onMessage);

  const emit = (snapshot: NeonhainSnapshot, target = frame(), active = true) => {
    onSnapshot(snapshot);
    // srcDoc intentionally has opaque origin: target the exact frame window,
    // and only pass visible peer poses. No room IDs, codes, identity or auth.
    target?.postMessage({ type: "neonhain:peers:v1", active, snapshot }, "*");
  };

  function stop() {
    if (stopped) return;
    stopped = true;
    if (timeout !== undefined) host.clearTimeout(timeout);
    host.removeEventListener("message", onMessage);
    emit(EMPTY, frame(), false);
  }

  async function tick() {
    const target = frame();
    const queued = poseSource === target ? pose : undefined;
    // The parent owns wire sequence across frame reloads.
    const outbound = queued ? { ...queued, sequence: lastSent + 1 } : undefined;
    let delay = NEONHAIN_UPDATE_MS as number;
    try {
      const snapshot = await api.sync(room, outbound);
      if (stopped) return;
      if (outbound) lastSent = outbound.sequence;
      if (pose === queued) pose = undefined;
      failures = 0;
      if (disconnected || snapshot.version >= version) {
        disconnected = false;
        version = snapshot.version;
        emit(snapshot, target === frame() ? target : null);
      }
      onState("online");
    } catch (error) {
      if (stopped) return;
      if (error instanceof NeonhainRoomUnavailable) {
        stop();
        onState("closed");
        return;
      }
      failures += 1;
      if (!disconnected) {
        disconnected = true;
        emit(EMPTY, frame(), false);
      }
      onState("retrying");
      delay = Math.min(8000, NEONHAIN_UPDATE_MS * 2 ** failures);
    } finally {
      if (!stopped) timeout = host.setTimeout(() => void tick(), delay);
    }
  }

  void tick();
  return stop;
}
