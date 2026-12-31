import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { loadLifeFacts } from "@/lib/life-facts";
import { lifeSkills, reconcileLifeFacts, type LifeFacts, type LifeSkill } from "@/lib/life-rpg";
import {
  ALO_EVENT,
  ALO_REMOTE_EVENT,
  getAloOwner,
  getAloOwnerEpoch,
  subscribeAloOwner,
} from "@/lib/alo-store";
import { ALO_LISTS_EVENT } from "@/lib/alo-lists";
import { createLifeRefresh, lifeSnapshotFor, type LifeSnapshot } from "@/lib/life-refresh";

type SkillsState = LifeSkill[] | "failed" | null;
const relevantLists = new Set(["boss", "arcade", "grade", "diary", "capsule"]);

/** The six abilities as they stand now. Refresh on real changes, never poll or grant points. */
export function useLife(userId: string) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const lastFacts = useRef<LifeSnapshot<LifeFacts> | null>(null);
  const [snapshot, setSnapshot] = useState<LifeSnapshot<SkillsState> | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const current = () => getAloOwner() === userId && getAloOwnerEpoch() === epoch;
    if (!current()) return;
    const publish = (value: SkillsState) => {
      if (current()) setSnapshot({ owner: userId, epoch, value });
    };
    const previous = () => lifeSnapshotFor(lastFacts.current, userId, epoch);
    if (!previous()) {
      lastFacts.current = null;
      publish(null);
    }
    const reconcile = (facts: LifeFacts | null) => {
      if (!current()) return;
      const prior = previous();
      if (!facts && !prior) {
        publish("failed");
        return;
      }
      const result = reconcileLifeFacts(facts, prior);
      lastFacts.current = { owner: userId, epoch, value: result.facts };
      publish(lifeSkills(result.facts, result.stale));
    };
    const refresh = createLifeRefresh({
      current,
      load: () => loadLifeFacts(userId),
      onValue: reconcile,
      onError: () => reconcile(null),
    });
    const onList = (event: Event) => {
      if (relevantLists.has((event as CustomEvent<string>).detail)) refresh.request();
    };
    const storageOwner = ":" + encodeURIComponent(userId);
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key.endsWith(storageOwner) ||
        event.key.includes(storageOwner + ":")
      )
        refresh.request();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh.request();
    };
    window.addEventListener(ALO_EVENT, refresh.request);
    window.addEventListener(ALO_REMOTE_EVENT, refresh.request);
    window.addEventListener(ALO_LISTS_EVENT, onList);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh.request);
    window.addEventListener("online", refresh.request);
    document.addEventListener("visibilitychange", onVisible);
    refresh.start();
    return () => {
      refresh.stop();
      window.removeEventListener(ALO_EVENT, refresh.request);
      window.removeEventListener(ALO_REMOTE_EVENT, refresh.request);
      window.removeEventListener(ALO_LISTS_EVENT, onList);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh.request);
      window.removeEventListener("online", refresh.request);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId, epoch, turn]);
  return {
    skills: getAloOwner() === userId ? lifeSnapshotFor(snapshot, userId, epoch) : null,
    retry: useCallback(() => setTurn((before) => before + 1), []),
  };
}
