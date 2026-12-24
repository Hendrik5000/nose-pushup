export function isAnonymousCoachIdentity(identity: unknown): boolean {
  return (
    typeof identity === "object" &&
    identity !== null &&
    "is_anonymous" in identity &&
    (identity as { is_anonymous?: unknown }).is_anonymous === true
  );
}

export function isWithinCoachCooldown(
  createdAt: string,
  now = Date.now(),
  cooldownMs = 60 * 60 * 1000,
): boolean {
  const age = now - Date.parse(createdAt);
  return Number.isFinite(age) && age < cooldownMs;
}

/** A remounted/StrictMode effect must not reactivate a previous request. */
export function createCoachRequestGuard(
  isMounted: () => boolean,
  currentGeneration: () => number,
): () => boolean {
  const generation = currentGeneration();
  return () => isMounted() && generation === currentGeneration();
}

/** Paid model calls require verified account claims, not an anonymous Supabase session. */
export function isVerifiedCoachAccount(claims: unknown, userId: string): boolean {
  if (!claims || typeof claims !== "object" || !userId) return false;
  const identity = claims as { sub?: unknown; is_anonymous?: unknown };
  return identity.sub === userId && identity.is_anonymous === false;
}

/** Best-effort per-instance defense; not an account-wide or monetary quota. */
export function createCoachChatGate(now = () => Date.now()) {
  const active = new Set<string>();
  const entries = new Map<string, { day: string; count: number; minute: number[] }>();
  return {
    acquire(userId: string): () => void {
      const t = now();
      const day = new Date(t).toISOString().slice(0, 10);
      for (const [id, entry] of entries)
        if (entry.day !== day && !active.has(id)) entries.delete(id);
      const old = entries.get(userId);
      const entry = old?.day === day ? old : { day, count: 0, minute: [] };
      entry.minute = entry.minute.filter((stamp) => t - stamp < 60_000);
      if (
        active.has(userId) ||
        active.size >= 4 ||
        entry.minute.length >= 2 ||
        entry.count >= 10 ||
        (!entries.has(userId) && entries.size >= 2048)
      ) {
        throw new Error("Coach-Limit erreicht. Versuche es später erneut.");
      }
      active.add(userId);
      entry.count++;
      entry.minute.push(t);
      entries.set(userId, entry);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        active.delete(userId);
      };
    },
  };
}
