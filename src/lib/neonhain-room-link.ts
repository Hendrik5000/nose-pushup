import {
  NeonhainRoomRetry,
  NeonhainRoomUnavailable,
  type NeonhainRoomApi,
  type NeonhainRoom,
  type NeonhainSnapshot,
} from "./neonhain-room-api";
import { NEONHAIN_UPDATE_MS, readFramePose, type NeonhainPose } from "./neonhain-room-protocol";

const EMPTY: NeonhainSnapshot = { peers: [], version: 0 };

export function linkNeonhainRoom({
  room,
  api,
  frame,
  frameEpoch,
  onSnapshot,
  onState,
  host = window,
  current,
}: {
  room: NeonhainRoom;
  api: NeonhainRoomApi;
  frame: () => WindowProxy | null;
  frameEpoch: () => number;
  onSnapshot: (snapshot: NeonhainSnapshot) => void;
  onState: (state: "online" | "retrying" | "closed") => void;
  current: () => boolean;
  host?: Pick<Window, "addEventListener" | "removeEventListener" | "setTimeout" | "clearTimeout">;
}) {
  let stopped = false;
  let timeout: ReturnType<Window["setTimeout"]> | undefined;
  let pose: NeonhainPose | undefined;
  let poseSource: WindowProxy | null = null;
  let poseEpoch = -1;
  let frameChannel = "";
  let lastChannel = "";
  const bindFrame = (target: WindowProxy | null, epoch: number) => {
    if (poseSource === target && poseEpoch === epoch) return;
    poseSource = target;
    poseEpoch = epoch;
    frameChannel = crypto.randomUUID();
    frameSequence = -1;
    pose = undefined;
  };
  let lastTarget: WindowProxy | null = null;
  let frameSequence = -1;
  let lastSent = -1;
  let version = -1;
  let failures = 0;
  let disconnected = false;
  const onMessage = (event: MessageEvent) => {
    const source = frame();
    if (stopped || !current() || poseSource !== source || poseEpoch !== frameEpoch()) return;
    const next = readFramePose(event, source, frameChannel);
    if (!next) return;
    if (next.sequence > frameSequence) {
      frameSequence = next.sequence;
      pose = next;
    }
  };
  host.addEventListener("message", onMessage);

  const emit = (
    snapshot: NeonhainSnapshot,
    target = frame(),
    active = true,
    channel = frameChannel,
  ) => {
    onSnapshot(snapshot);
    // srcDoc intentionally has opaque origin: target the exact frame window,
    // and only pass visible peer poses. No room IDs, codes, identity or auth.
    if (target && channel) {
      lastTarget = target;
      lastChannel = channel;
      try {
        target.postMessage({ type: "neonhain:peers:v1", channel, active, snapshot }, "*");
      } catch {
        // A removed/reloading frame is not a room connection failure.
      }
    }
  };

  function stop() {
    if (stopped) return;
    stopped = true;
    if (timeout !== undefined) host.clearTimeout(timeout);
    host.removeEventListener("message", onMessage);
    emit(EMPTY, lastTarget, false, lastChannel);
  }

  async function tick() {
    if (!current()) {
      stop();
      onState("closed");
      return;
    }
    const target = frame();
    const epoch = frameEpoch();
    bindFrame(target, epoch);
    const queued = poseSource === target && poseEpoch === epoch ? pose : undefined;
    // The parent owns wire sequence across frame reloads.
    const outbound = queued ? { ...queued, sequence: lastSent + 1 } : undefined;
    let delay = NEONHAIN_UPDATE_MS as number;
    try {
      const snapshot = await api.sync(room, outbound);
      if (stopped) return;
      if (!current()) {
        stop();
        onState("closed");
        return;
      }
      if (outbound) lastSent = outbound.sequence;
      if (pose === queued) pose = undefined;
      failures = 0;
      if (disconnected || snapshot.version >= version) {
        disconnected = false;
        version = snapshot.version;
        emit(snapshot, target === frame() && epoch === frameEpoch() ? target : null);
      }
      onState("online");
    } catch (error) {
      if (stopped) return;
      if (!current() || error instanceof NeonhainRoomUnavailable) {
        stop();
        onState("closed");
        return;
      }
      if (error instanceof NeonhainRoomRetry) {
        onState("retrying");
        delay = error.retryAfterMs;
        return;
      }
      failures += 1;
      if (!disconnected) {
        disconnected = true;
        emit(EMPTY, lastTarget, false, lastChannel);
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
