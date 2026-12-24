import { getAloOwner, getAloOwnerEpoch, setAloOwner } from "./alo-store";

type SessionUser = { id: string };
let observedSession: string | null | undefined;

/** Auth events invalidate old local work before any route/query refresh runs. */
export function observeAloAuthSession(event: string, userId: string | null) {
  observedSession = userId;
  setAloOwner(userId, event === "SIGNED_OUT");
}

/** Route loads can race sign-in/sign-out. Do not allow a stale read to restore
 * an old account. Retry once against the new session, then fail closed.
 * This only gates UI state; backend authorization remains independent. */
export async function resolveAloRouteSession<User extends SessionUser>(
  read: () => Promise<User | null>,
): Promise<{ user: User; ownerEpoch: number } | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const epoch = getAloOwnerEpoch();
    let user: User | null = null;
    try {
      user = await read();
    } catch {
      user = null;
    }
    if (getAloOwnerEpoch() !== epoch) continue;
    if (user && observedSession !== undefined && user.id !== observedSession) continue;
    if (!user?.id) {
      setAloOwner(null);
      return null;
    }
    setAloOwner(user.id);
    return { user, ownerEpoch: getAloOwnerEpoch() };
  }
  return null;
}

export function isAloRouteSessionCurrent(userId: string, epoch: number) {
  return getAloOwner() === userId && getAloOwnerEpoch() === epoch;
}
