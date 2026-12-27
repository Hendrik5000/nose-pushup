import {
  sampleAudioPacketFlow,
  type AudioPacketCheck,
  type AudioStatsReport,
} from "./audio-packet-check";
import {
  describeEndReason,
  isFinalStatus,
  type CallKind,
  type CallSignal,
  type CallSignalType,
} from "./calls-client";

export type CallRole = "caller" | "callee";
export type CallPhase = "ringing" | "connecting" | "connected" | "ended" | "failed";

/** Minimal surface of RTCPeerConnection that the session needs (and that tests can fake). */
export interface PeerLike {
  localDescription: { type: string; sdp?: string } | null;
  remoteDescription: unknown;
  onicecandidate: ((event: { candidate: { toJSON(): unknown } | null }) => void) | null;
  ontrack: ((event: { streams: unknown[]; track: unknown }) => void) | null;
  onconnectionstatechange: (() => void) | null;
  connectionState: string;
  addTrack(track: unknown, stream: unknown): unknown;
  createOffer(): Promise<{ type: string; sdp?: string }>;
  createAnswer(): Promise<{ type: string; sdp?: string }>;
  setLocalDescription(description: { type: string; sdp?: string }): Promise<void>;
  setRemoteDescription(description: unknown): Promise<void>;
  addIceCandidate(candidate: unknown): Promise<void>;
  getStats?: () => Promise<AudioStatsReport>;
  close(): void;
}

export interface MediaLike {
  getTracks(): { kind: string; enabled: boolean; stop(): void }[];
}

export interface CallTransport {
  sendSignal(callId: string, type: CallSignalType, payload: unknown): Promise<boolean>;
  fetchSignals(callId: string, afterId: number): Promise<CallSignal[]>;
  fetchStatus(callId: string): Promise<string | null>;
  end(callId: string, failed: boolean): Promise<string>;
  /** Realtime hint: the session pulls immediately. Returns an unsubscribe function. */
  subscribe(callId: string, onChange: () => void): () => void;
}

export type CallState = {
  phase: CallPhase;
  muted: boolean;
  cameraOff: boolean;
  localStream: MediaLike | null;
  remoteStream: unknown | null;
  startedAt: number | null;
  message: string | null;
};

export type CallSessionOptions = {
  callId: string;
  role: CallRole;
  kind: CallKind;
  myUserId: string;
  transport: CallTransport;
  createPeer: () => PeerLike;
  getMedia: (kind: CallKind) => Promise<MediaLike>;
  preparePeer?: (peer: PeerLike) => Promise<void>;
  createRemoteStream?: (tracks: readonly unknown[]) => unknown;
  pollMs?: number;
  ringTimeoutMs?: number;
  disconnectGraceMs?: number;
  connectTimeoutMs?: number;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
};

export class CallSession {
  private state: CallState;
  private listeners = new Set<(state: CallState) => void>();
  private peer: PeerLike | null = null;
  private unsubscribe: (() => void) | null = null;
  private pollHandle: unknown = null;
  private ringHandle: unknown = null;
  private disconnectHandle: unknown = null;
  private connectionHandle: unknown = null;
  private localDescriptionSent = false;
  private localCandidates: unknown[] = [];
  private sendingCandidates = false;
  private started = false;
  private lastSignalId = 0;
  private pendingCandidates: unknown[] = [];
  private remoteTracks: unknown[] = [];
  private offerSent = false;
  private answerSent = false;
  private finished = false;
  private prepared = false;
  private pulling = false;
  private pullAgain = false;

  private readonly pollMs: number;
  private readonly ringTimeoutMs: number;
  private readonly disconnectGraceMs: number;
  private readonly connectTimeoutMs: number;
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;

  constructor(private readonly opts: CallSessionOptions) {
    this.pollMs = opts.pollMs ?? 2000;
    this.ringTimeoutMs = opts.ringTimeoutMs ?? 60_000;
    this.disconnectGraceMs = opts.disconnectGraceMs ?? 10_000;
    this.connectTimeoutMs = opts.connectTimeoutMs ?? 30_000;
    this.now = opts.now ?? (() => Date.now());
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer =
      opts.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
    this.state = {
      phase: opts.role === "caller" ? "ringing" : "connecting",
      muted: false,
      cameraOff: false,
      localStream: null,
      remoteStream: null,
      startedAt: null,
      message: null,
    };
  }

  getState(): CallState {
    return this.state;
  }

  onChange(listener: (state: CallState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private update(patch: Partial<CallState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }

  async start(): Promise<void> {
    if (this.finished || this.started) return;
    this.started = true;
    if (this.opts.role === "caller") {
      this.ringHandle = this.setTimer(() => void this.hangup(), this.ringTimeoutMs);
    } else {
      this.startConnectionTimeout();
    }
    let media: MediaLike;
    try {
      media = await this.opts.getMedia(this.opts.kind);
    } catch {
      await this.finish(
        "failed",
        this.opts.kind === "video"
          ? "Kamera oder Mikrofon sind nicht verfügbar. Prüfe die Berechtigungen."
          : "Das Mikrofon ist nicht verfügbar. Prüfe die Berechtigungen.",
        true,
      );
      return;
    }
    if (this.finished) {
      for (const track of media.getTracks()) track.stop();
      return;
    }
    for (const track of media.getTracks()) {
      if (track.kind === "audio") track.enabled = !this.state.muted;
      if (track.kind === "video") track.enabled = !this.state.cameraOff;
    }
    this.update({ localStream: media });

    try {
      const peer = this.opts.createPeer();
      this.peer = peer;
      for (const track of media.getTracks()) peer.addTrack(track, media);
      peer.onicecandidate = (event) => {
        if (event.candidate && !this.finished) {
          this.localCandidates.push(event.candidate.toJSON());
          void this.drainLocalCandidates();
        }
      };
      peer.ontrack = (event) => {
        if (this.finished) return;
        // A track may arrive with no associated stream. Aggregate all remote tracks,
        // including separate audio/video streams, without dropping previously received audio.
        if (this.opts.createRemoteStream && event.track) {
          if (this.remoteTracks.includes(event.track)) return;
          this.remoteTracks.push(event.track);
          this.update({ remoteStream: this.opts.createRemoteStream([...this.remoteTracks]) });
        } else {
          const stream = event.streams[0];
          if (stream) this.update({ remoteStream: stream });
        }
      };
      peer.onconnectionstatechange = () => this.onConnectionState(peer.connectionState);
      this.unsubscribe = this.opts.transport.subscribe(this.opts.callId, () => void this.pull());
      this.schedulePoll();
      await this.pull();
    } catch {
      await this.finish("failed", "Die Anrufverbindung konnte nicht vorbereitet werden.", true);
    }
  }

  private schedulePoll(): void {
    if (this.finished) return;
    this.pollHandle = this.setTimer(async () => {
      await this.pull();
      this.schedulePoll();
    }, this.pollMs);
  }

  /** Reads call status and new signals. Serialised so signals are applied in order. */
  async pull(): Promise<void> {
    if (this.finished) return;
    if (this.pulling) {
      this.pullAgain = true;
      return;
    }
    this.pulling = true;
    try {
      do {
        this.pullAgain = false;
        const status = await this.opts.transport.fetchStatus(this.opts.callId).catch(() => null);
        if (this.finished) return;
        if (status && isFinalStatus(status)) {
          // Drain remaining signals is pointless once the call is closed.
          await this.finish(
            status === "failed" ? "failed" : "ended",
            describeEndReason(status, this.opts.role),
            false,
          );
          return;
        }
        if (status === "accepted" && this.opts.role === "caller") await this.sendOfferOnce();
        if (this.finished) return;
        const signals = await this.opts.transport
          .fetchSignals(this.opts.callId, this.lastSignalId)
          .catch(() => [] as CallSignal[]);
        for (const signal of signals) {
          if (this.finished) return;
          // Only a valid remote signal may advance the read cursor. Database IDs
          // can be reserved before commit: seeing our own newer row must not hide
          // the peer's earlier still-committing offer, answer or candidate.
          if (
            signal.callId !== this.opts.callId ||
            signal.senderId === this.opts.myUserId ||
            !Number.isSafeInteger(signal.id) ||
            signal.id <= this.lastSignalId
          )
            continue;
          this.lastSignalId = signal.id;
          await this.applySignal(signal);
        }
      } while (this.pullAgain && !this.finished);
    } finally {
      this.pulling = false;
    }
  }

  private async sendOfferOnce(): Promise<void> {
    const peer = this.peer;
    if (!peer || this.offerSent || this.finished) return;
    this.offerSent = true;
    this.clearRing();
    this.startConnectionTimeout();
    this.update({ phase: "connecting" });
    try {
      await this.preparePeerOnce(peer);
      if (this.finished) return;
      const offer = await peer.createOffer();
      if (this.finished) return;
      await peer.setLocalDescription(offer);
      if (this.finished) return;
      await this.sendDescription("offer", peer.localDescription ?? offer);
    } catch {
      await this.finish("failed", "Die Verbindung konnte nicht aufgebaut werden.", true);
    }
  }

  private async applySignal(signal: CallSignal): Promise<void> {
    const peer = this.peer;
    if (!peer || this.finished || signal.callId !== this.opts.callId) return;
    try {
      if (signal.type === "offer" && this.opts.role === "callee" && !this.answerSent) {
        this.answerSent = true;
        await this.preparePeerOnce(peer);
        if (this.finished) return;
        await peer.setRemoteDescription(signal.payload);
        if (this.finished) return;
        await this.flushCandidates();
        if (this.finished) return;
        const answer = await peer.createAnswer();
        if (this.finished) return;
        await peer.setLocalDescription(answer);
        if (this.finished) return;
        await this.sendDescription("answer", peer.localDescription ?? answer);
      } else if (
        signal.type === "answer" &&
        this.opts.role === "caller" &&
        !peer.remoteDescription
      ) {
        await peer.setRemoteDescription(signal.payload);
        await this.flushCandidates();
      } else if (signal.type === "candidate") {
        if (peer.remoteDescription)
          await peer.addIceCandidate(signal.payload).catch(() => undefined);
        else this.pendingCandidates.push(signal.payload);
      }
    } catch {
      await this.finish("failed", "Die Verbindung konnte nicht aufgebaut werden.", true);
    }
  }

  private async preparePeerOnce(peer: PeerLike): Promise<void> {
    if (this.prepared) return;
    this.prepared = true;
    await this.opts.preparePeer?.(peer).catch(() => undefined);
  }

  private async flushCandidates(): Promise<void> {
    const peer = this.peer;
    if (!peer) return;
    const queued = this.pendingCandidates;
    this.pendingCandidates = [];
    for (const candidate of queued) {
      if (this.finished) return;
      await peer.addIceCandidate(candidate).catch(() => undefined);
    }
  }

  /** Send SDP first, then serialize candidates. Concurrent inserts may otherwise commit out of order. */
  private async sendDescription(
    kind: "offer" | "answer",
    description: { type: string; sdp?: string },
  ): Promise<void> {
    const ok = await this.opts.transport.sendSignal(this.opts.callId, kind, {
      type: description.type,
      sdp: description.sdp,
    });
    if (this.finished) return;
    if (!ok) {
      await this.finish("failed", "Die Verbindung konnte nicht aufgebaut werden.", true);
      return;
    }
    this.localDescriptionSent = true;
    void this.drainLocalCandidates();
  }

  private async drainLocalCandidates(): Promise<void> {
    if (this.finished || !this.localDescriptionSent || this.sendingCandidates) return;
    this.sendingCandidates = true;
    try {
      while (!this.finished && this.localCandidates.length > 0) {
        const candidate = this.localCandidates.shift();
        try {
          await this.opts.transport.sendSignal(this.opts.callId, "candidate", candidate);
        } catch {
          // A single unavailable candidate should not discard every other viable ICE path.
        }
      }
    } finally {
      this.sendingCandidates = false;
    }
  }

  private startConnectionTimeout(): void {
    if (this.finished || this.connectionHandle !== null) return;
    this.connectionHandle = this.setTimer(() => {
      this.connectionHandle = null;
      if (this.state.phase !== "connected") {
        void this.finish(
          "failed",
          "Die Verbindung konnte nicht aufgebaut werden. Prüfe das Netzwerk und versuche es erneut.",
          true,
        );
      }
    }, this.connectTimeoutMs);
  }

  private onConnectionState(connection: string): void {
    if (this.finished) return;
    if (connection === "connected") {
      if (this.disconnectHandle) this.clearTimer(this.disconnectHandle);
      this.disconnectHandle = null;
      this.clearRing();
      if (this.connectionHandle !== null) this.clearTimer(this.connectionHandle);
      this.connectionHandle = null;
      if (this.state.phase !== "connected" || this.state.message)
        this.update({
          phase: "connected",
          startedAt: this.state.startedAt ?? this.now(),
          message: null,
        });
    } else if (connection === "failed") {
      void this.finish(
        "failed",
        "Die Verbindung wurde unterbrochen. Möglicherweise blockiert dein Netzwerk direkte Anrufe.",
        true,
      );
    } else if (connection === "disconnected" && !this.disconnectHandle) {
      if (this.state.phase === "connected")
        this.update({ phase: "connecting", message: "Verbindung wird wiederhergestellt …" });
      this.disconnectHandle = this.setTimer(() => {
        this.disconnectHandle = null;
        if (this.peer?.connectionState !== "connected") {
          void this.finish("failed", "Die Verbindung wurde unterbrochen.", true);
        }
      }, this.disconnectGraceMs);
    }
  }

  private clearRing(): void {
    if (this.ringHandle) this.clearTimer(this.ringHandle);
    this.ringHandle = null;
  }

  setMuted(muted: boolean): void {
    for (const track of this.state.localStream?.getTracks() ?? []) {
      if (track.kind === "audio") track.enabled = !muted;
    }
    this.update({ muted });
  }

  setCameraOff(cameraOff: boolean): void {
    for (const track of this.state.localStream?.getTracks() ?? []) {
      if (track.kind === "video") track.enabled = !cameraOff;
    }
    this.update({ cameraOff });
  }

  /** Local, manual media check. No audio capture, backend call or stored result. */
  async checkAudioPackets(): Promise<AudioPacketCheck> {
    const peer = this.peer;
    if (!peer?.getStats || this.finished || this.state.phase !== "connected")
      return { inbound: "unknown", outbound: "unknown" };
    return sampleAudioPacketFlow(
      () => peer.getStats!(),
      () => !this.finished && this.peer === peer && this.state.phase === "connected",
    );
  }

  /** User ends the call (or the ring timeout fires). */
  async hangup(): Promise<void> {
    if (this.finished) return;
    const message =
      this.state.phase === "ringing"
        ? "Der Anruf wurde abgebrochen."
        : "Anruf auf diesem Gerät beendet.";
    // Stop microphone and camera immediately, even when the network is stalled.
    await this.finish("ended", message, false);
    await this.opts.transport.end(this.opts.callId, false).catch(() => undefined);
  }

  /** Local-only cleanup when the owning account or provider disappears. */
  dispose(): void {
    void this.finish("ended", "Anruf auf diesem Gerät beendet.", false);
  }

  private async finish(
    phase: "ended" | "failed",
    message: string,
    reportFailure: boolean,
  ): Promise<void> {
    if (this.finished) return;
    this.finished = true;
    if (this.pollHandle) this.clearTimer(this.pollHandle);
    if (this.disconnectHandle) this.clearTimer(this.disconnectHandle);
    if (this.connectionHandle !== null) this.clearTimer(this.connectionHandle);
    this.clearRing();
    this.pollHandle = this.disconnectHandle = this.connectionHandle = null;
    this.localCandidates = [];
    this.pendingCandidates = [];
    this.remoteTracks = [];
    this.unsubscribe?.();
    this.unsubscribe = null;
    for (const track of this.state.localStream?.getTracks() ?? []) track.stop();
    if (this.peer) {
      this.peer.onicecandidate = null;
      this.peer.ontrack = null;
      this.peer.onconnectionstatechange = null;
      this.peer.close();
    }
    this.update({ phase, message, localStream: null, remoteStream: null });
    if (reportFailure) await this.opts.transport.end(this.opts.callId, true).catch(() => undefined);
  }
}
