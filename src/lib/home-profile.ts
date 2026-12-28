import { supabase } from "@/integrations/supabase/client";
import { STREAK_COLUMNS, type StreakColumns } from "@/lib/training-streak";

export type HomeProfile = Readonly<
  StreakColumns & {
    display_name: string | null;
    avatar_url: string | null;
    daily_goal: number | null;
  }
>;

export const EMPTY_HOME_PROFILE: HomeProfile = {
  display_name: null,
  avatar_url: null,
  daily_goal: null,
};

const COLUMNS = `display_name, avatar_url, daily_goal, ${STREAK_COLUMNS}`;

/**
 * Everything that shares the cache key `alo-home-profile:` has to load through this function, or
 * one reader would find the other one's shape. Creates the row when `fallbackName` is given.
 */
export async function loadHomeProfile(
  userId: string,
  fallbackName: string | null = null,
): Promise<HomeProfile> {
  const { data, error } = await supabase
    .from("profiles")
    .select(COLUMNS)
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  if (data || fallbackName === null) {
    return (data as unknown as HomeProfile | null) ?? EMPTY_HOME_PROFILE;
  }
  const { data: created } = await supabase
    .from("profiles")
    .insert({ id: userId, display_name: fallbackName })
    .select(COLUMNS)
    .maybeSingle();
  return (created as unknown as HomeProfile | null) ?? EMPTY_HOME_PROFILE;
}
