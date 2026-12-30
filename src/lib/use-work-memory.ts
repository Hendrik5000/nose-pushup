import { useSyncExternalStore } from "react";
import { subscribeWorkMemory, workMemory, type WorkMode } from "./work-memory";

export function useWorkMemory(userId: string, mode: WorkMode) {
  const read = () => workMemory(userId, mode);
  return useSyncExternalStore(subscribeWorkMemory, read, read);
}
