import { useEffect } from "react";
import { toast } from "sonner";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { goalMoment } from "@/lib/alo-milestones";
import { getAloOwner } from "@/lib/alo-store";
import { celebrate as throwSparks } from "@/lib/alo-alive";
import { feedbackGoal } from "@/lib/feedback";
import { localDateKey } from "@/lib/training-dates";

/** Says once a day, per account and goal, that the goal is reached. `null` = not known yet. */
export function useGoalMoment(name: string, reached: boolean | null, text: string) {
  useEffect(() => {
    const owner = getAloOwner();
    if (reached === null || !owner) return;
    try {
      const key = scopedStorageKey(`alo-goal:${name}`, owner);
      const { celebrate, store } = goalMoment(
        localStorage.getItem(key),
        localDateKey(new Date()),
        reached,
      );
      if (store) localStorage.setItem(key, store);
      if (!celebrate) return;
      toast.success(text, { id: `alo-goal:${name}` });
      feedbackGoal();
      throwSparks();
    } catch {
      // Without storage it could not stay a single moment, so it stays quiet.
    }
  }, [name, reached, text]);
}
