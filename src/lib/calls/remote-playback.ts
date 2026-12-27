export type RemotePlaybackState = "waiting" | "starting" | "playing" | "blocked" | "failed";

type MediaOutput = {
  srcObject: MediaProvider | null;
  muted: boolean;
  play(): Promise<void>;
  pause(): void;
};

/**
 * Playback is separate from negotiation. Do not display successful audio before the
 * browser accepts playback. Generation guards keep a late rejection from showing
 * an old call or stream after a new track, retry or hangup.
 */
export function createRemotePlaybackController(report: (state: RemotePlaybackState) => void) {
  let element: MediaOutput | null = null;
  let generation = 0;
  let stream: MediaProvider | null = null;

  function retry(): void {
    const target = element;
    const source = stream;
    if (!target || !source) return;
    const ticket = ++generation;
    report("starting");
    const current = () =>
      ticket === generation &&
      element === target &&
      stream === source &&
      target.srcObject === source;
    const fail = (error: unknown) => {
      if (!current()) return;
      const name = error && typeof error === "object" && "name" in error ? error.name : undefined;
      report(name === "NotAllowedError" ? "blocked" : "failed");
    };
    try {
      // Called synchronously from retry button so transient user activation is retained.
      target.muted = false;
      void Promise.resolve(target.play()).then(() => {
        if (current()) report("playing");
      }, fail);
    } catch (error) {
      fail(error);
    }
  }

  function disconnect() {
    generation++;
    const previous = element;
    element = null;
    stream = null;
    if (previous) {
      previous.pause();
      previous.srcObject = null;
    }
  }

  function connect(target: MediaOutput | null, source: MediaProvider | null) {
    disconnect();
    if (!target || !source) {
      report("waiting");
      return;
    }
    element = target;
    stream = source;
    target.srcObject = source;
    retry();
  }

  return { connect, retry, disconnect };
}
