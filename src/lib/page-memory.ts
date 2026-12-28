import { getAloOwnerEpoch } from "./alo-store";

/** After this long a page says that it is loading rather than show what may be long outdated. */
export const PAGE_MEMORY_MS = 10 * 60_000;

let shown = new Map<string, { data: unknown; at: number }>();
let epoch = getAloOwnerEpoch();

/** Nothing outlives the account it was read for, not even a sign-out and back in. */
function ofThisAccount() {
  if (epoch !== getAloOwnerEpoch()) {
    epoch = getAloOwnerEpoch();
    shown = new Map();
  }
  return shown;
}

/**
 * What a page showed last, or null. Kept in the memory of the open app only, never on the device.
 * It bridges the wait for the server; whoever shows it still has to read the page anew.
 */
export function recallPage<T>(slot: string, now = Date.now()): T | null {
  const last = ofThisAccount().get(slot);
  return last && now - last.at < PAGE_MEMORY_MS ? (last.data as T) : null;
}

/** `slot` names the page and the account. */
export function rememberPage(slot: string, data: unknown, now = Date.now()) {
  ofThisAccount().set(slot, { data, at: now });
}
