/** A tiny, non-identifying summary of a real session, not a notification record
 * or a persisted guess that a call might exist.
 */
export type MinimizedAudioCall = Readonly<{
  startedAt: number | null;
  microphoneActive: boolean;
}>;
type Phase = "ringing" | "connecting" | "connected" | "ended" | "failed";
type Playback = "waiting" | "starting" | "playing" | "blocked" | "failed";

/** Keep video full-screen so the camera never continues invisibly. Also keep
 * diagnostics available until the browser has actually accepted playback.
 */
export function canMinimizeAudioCall(
  kind: "audio" | "video",
  phase: Phase,
  playback: Playback,
  hasRemote: boolean,
): boolean {
  return kind === "audio" && phase === "connected" && playback === "playing" && hasRemote;
}

export function minimizedAudioCallSummary(
  minimized: boolean,
  kind: "audio" | "video",
  state: {
    phase: Phase;
    startedAt: number | null;
    muted: boolean;
    localStream: unknown | null;
  } | null,
  now = Date.now(),
): MinimizedAudioCall | null {
  if (!minimized || kind !== "audio" || state?.phase !== "connected") return null;
  return {
    startedAt:
      typeof state.startedAt === "number" &&
      Number.isFinite(state.startedAt) &&
      state.startedAt > 0 &&
      state.startedAt <= now
        ? state.startedAt
        : null,
    microphoneActive: Boolean(state.localStream) && !state.muted,
  };
}

/** The island consumes only the verified non-identifying summary from its own call provider. */
export function minimizedCallItem(call: MinimizedAudioCall | null) {
  if (!call) return null;
  return {
    id: "nexus-active-call",
    kind: "call" as const,
    label: "Nexus-Anruf",
    detail: call.microphoneActive ? "Mikrofon aktiv" : "Mikrofon stumm",
    ...(call.startedAt !== null ? { clock: { at: call.startedAt, down: false } } : {}),
    go: { activeCall: true as const },
  };
}
