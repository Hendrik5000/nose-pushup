import { useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "./alo-store";

let latest: { owner: string; epoch: number; message: string } | null = null;
const listeners = new Set<() => void>();
export function publishHomeAppSyncStatus(owner: string, epoch: number, message: string) {
  if (getAloOwner() !== owner || getAloOwnerEpoch() !== epoch) return;
  if (latest?.owner === owner && latest.epoch === epoch && latest.message === message) return;
  latest = { owner, epoch, message };
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const unsubscribeOwner = subscribeAloOwner(listener);
  return () => {
    listeners.delete(listener);
    unsubscribeOwner();
  };
}
export function useHomeAppSyncStatus(owner: string): string {
  return useSyncExternalStore(
    subscribe,
    () =>
      latest?.owner === owner && getAloOwner() === owner && latest.epoch === getAloOwnerEpoch()
        ? latest.message
        : "",
    () => "",
  );
}
