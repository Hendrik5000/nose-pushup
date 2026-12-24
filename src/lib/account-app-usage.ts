import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import {
  emptyUsageStore,
  normalizeUsageStore,
  trackAppOpen,
  trackedAppForPath,
} from "./alo-preferences";
import { readLocal, writeLocal, type StorageLike } from "./local-store";

/** Count an app entry only for the authenticated route's current account.
 * Re-renders, StrictMode and nested routes of the same app do not add visits.
 */
export function recordAccountAppVisit(
  previous: string | null,
  expectedOwner: string,
  pathname: string,
  storage?: StorageLike | null,
): string | null {
  if (!expectedOwner || getAloOwner() !== expectedOwner) return null;
  const app = trackedAppForPath(pathname);
  if (!app) return null;
  const visit = `${getAloOwnerEpoch()}:${app}`;
  if (previous === visit) return visit;
  const current = normalizeUsageStore(readLocal("usage", emptyUsageStore(), storage));
  writeLocal("usage", trackAppOpen(current, app), storage);
  return visit;
}
