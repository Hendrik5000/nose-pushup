import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { cachedRead, HOME_DATA_CACHE_TTL_MS, onForgottenReads } from "@/lib/cached-read";
import { loadHomeProfile } from "@/lib/home-profile";
import { petMood, petStage, type PetMood } from "@/lib/pet-life";
import { liveStreak } from "@/lib/training-streak";

export type PetLife = {
  workouts: number;
  mood: PetMood;
  stage: ReturnType<typeof petStage>;
};

async function loadPetLife(userId: string): Promise<PetLife> {
  const [trainings, profile] = await Promise.all([
    cachedRead(`alo-home-trainings:${userId}`, HOME_DATA_CACHE_TTL_MS, async () => {
      const { count, error } = await supabase
        .from("workouts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);
      if (error) throw error;
      return count ?? 0;
    }),
    cachedRead(`alo-home-profile:${userId}`, HOME_DATA_CACHE_TTL_MS, () =>
      loadHomeProfile(userId, null),
    ),
  ]);
  return {
    workouts: trainings,
    mood: petMood(liveStreak(profile), trainings > 0),
    stage: petStage(trainings),
  };
}

/** How the pet of an account is doing. Null while it loads, "failed" when nobody can say. */
export function usePetLife(userId: string): PetLife | "failed" | null {
  const [life, setLife] = useState<{ userId: string; value: PetLife | "failed" } | null>(null);
  const [saved, setSaved] = useState(0);
  useEffect(() => onForgottenReads(() => setSaved((count) => count + 1)), []);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadPetLife(userId).then(
      (value) => active && setLife({ userId, value }),
      () => active && setLife({ userId, value: "failed" }),
    );
    return () => {
      active = false;
    };
  }, [userId, saved]);
  return life?.userId === userId ? life.value : null;
}
