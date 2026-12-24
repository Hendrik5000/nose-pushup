import { buildIceServers, hasTurn, type IceEnv } from "./ice";

export type IceCandidateType = "host" | "srflx" | "prflx" | "relay";
export type IceDiagnostic = {
  status: "complete" | "timeout" | "failed" | "cancelled";
  turnConfigured: boolean;
  found: Record<IceCandidateType, boolean>;
};

export type IceDiagnosticPeer = {
  iceGatheringState: string;
  onicecandidate:
    ((event: { candidate: { type?: string | null; candidate: string } | null }) => void) | null;
  onicegatheringstatechange: (() => void) | null;
  createDataChannel(label: string): unknown;
  createOffer(): Promise<RTCSessionDescriptionInit>;
  setLocalDescription(description: RTCSessionDescriptionInit): Promise<void>;
  close(): void;
};

const types = ["host", "srflx", "prflx", "relay"] as const;

export function candidateType(candidate: {
  type?: string | null;
  candidate: string;
}): IceCandidateType | null {
  const match =
    candidate.type ||
    candidate.candidate.match(/(?:^|\s)typ\s+(host|srflx|prflx|relay)(?:\s|$)/)?.[1];
  return types.find((type) => type === match) ?? null;
}

/** One explicit, media-free ICE check, no remote peer, no raw candidate/IP persistence or display. */
export function checkIcePaths(
  env: IceEnv,
  createPeer: (servers: RTCIceServer[]) => IceDiagnosticPeer,
  signal?: AbortSignal,
  timeoutMs = 7000,
): Promise<IceDiagnostic> {
  const found = { host: false, srflx: false, prflx: false, relay: false };
  const turnConfigured = hasTurn(env);
  return new Promise((resolve) => {
    let peer: IceDiagnosticPeer | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let done = false;
    const finish = (status: IceDiagnostic["status"]) => {
      if (done) return;
      done = true;
      if (timer !== undefined) clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      if (peer) {
        peer.onicecandidate = null;
        peer.onicegatheringstatechange = null;
        try {
          peer.close();
        } catch {
          /* best-effort local cleanup */
        }
      }
      resolve({ status, turnConfigured, found: { ...found } });
    };
    const cancel = () => finish("cancelled");
    if (signal?.aborted) {
      cancel();
      return;
    }
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      peer = createPeer(buildIceServers(env));
      const current = peer;
      current.onicecandidate = (event) => {
        if (done) return;
        if (!event.candidate) {
          finish("complete");
          return;
        }
        const type = candidateType(event.candidate);
        if (type) found[type] = true;
      };
      current.onicegatheringstatechange = () => {
        if (current.iceGatheringState === "complete") finish("complete");
      };
      timer = setTimeout(() => finish("timeout"), timeoutMs);
      // A data channel is enough to start ICE gathering, without microphone or camera permissions.
      current.createDataChannel("alo-connectivity-check");
      void current
        .createOffer()
        .then((offer) => {
          if (!done) return current.setLocalDescription(offer);
        })
        .catch(() => finish("failed"));
    } catch {
      finish("failed");
    }
  });
}
