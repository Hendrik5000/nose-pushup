import type { AdminAccessStatus } from "./admin-access-status";

type Access = { userId: string; status: AdminAccessStatus };

/** A single mounted account's read-only check, invalidated on hide, retry or unmount. */
export function createMiraHomeAccessCheck(
  userId: string,
  fetchStatus: () => Promise<unknown>,
  publish: (result: Access | null) => void,
) {
  let generation = 0;
  let active = true;
  const invalidate = () => {
    generation++;
    if (active) publish(null);
  };
  const check = async () => {
    if (!active) return;
    invalidate();
    if (!userId) return;
    const request = generation;
    let status: AdminAccessStatus;
    try {
      const result = await fetchStatus();
      status = result === "granted" || result === "denied" ? result : "unavailable";
    } catch {
      status = "unavailable";
    }
    if (active && request === generation) publish({ userId, status });
  };
  const dispose = () => {
    active = false;
    generation++;
  };
  return { check, invalidate, dispose };
}
