type WriteGate = { current: "ready" | "saving" | "saved" };

/** A single card may write once. Local activity is optional and cannot undo a write. */
export function confirmMiraAction(
  gate: WriteGate,
  write: () => void,
  logActivity: () => void,
): "ignored" | "error" | "saved" {
  if (gate.current !== "ready") return "ignored";
  gate.current = "saving";
  try {
    write();
  } catch {
    gate.current = "ready";
    return "error";
  }

  gate.current = "saved";
  try {
    logActivity();
  } catch {
    // The entry is already saved. Do not retry its write when the log is unavailable.
  }
  return "saved";
}

/** A validated payload and its owner scope the transient state of this visible card. */
export function miraActionCardKey(userId: string, validatedAction: object): string {
  return JSON.stringify([userId, validatedAction]);
}
