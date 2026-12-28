/** Build a compact context pack from Nose-Pushup + Nexus Chat for Super-AI. */

import { supabase } from "@/integrations/supabase/client";
import { loadMessages, loadRoomsForUser } from "@/lib/chat-backend";
import { getMiraGrants, type MiraGrants } from "@/lib/alo-store";
import { getTrainingWeekBounds, sumTrainingWeekReps } from "@/lib/training-dates";
import { liveStreak, STREAK_COLUMNS } from "@/lib/training-streak";

import type { AppContextPack } from "./mira-context-presentation";
export type { AppContextPack } from "./mira-context-presentation";
export { contextToSystemBlock } from "./mira-context-presentation";

async function buildTrainingContext(userId: string): Promise<AppContextPack> {
  const cutoff = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);

  const week = getTrainingWeekBounds();
  const [profileResult, statsResult, workoutsResult, healthResult, weeklyWorkouts] =
    await Promise.all([
      supabase
        .from("profiles")
        .select(
          `display_name, level, xp, longest_streak, best_count, birth_year, height_cm, weight_kg, sex, daily_goal, ${STREAK_COLUMNS}`,
        )
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("daily_stats")
        // Aggregates can drift when legacy database triggers execute twice.
        // Use this table only for entry coverage, never as a second rep total.
        .select("day")
        .eq("user_id", userId)
        .gte("day", cutoff)
        .order("day", { ascending: false })
        .limit(14),
      supabase
        .from("workouts")
        .select("exercise_id, count, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(12),
      supabase
        .from("health_entries")
        .select("day, steps, sleep_min, active_kcal")
        .eq("user_id", userId)
        .gte("day", cutoff)
        .order("day", { ascending: false })
        .limit(7),
      supabase
        .from("workouts")
        .select("count, created_at")
        .eq("user_id", userId)
        .eq("exercise_id", "pushup")
        .gte("created_at", week.startInclusive)
        .lt("created_at", week.endExclusive),
    ]);

  if (
    [profileResult, statsResult, workoutsResult, healthResult, weeklyWorkouts].some(
      (result) => result.error,
    )
  ) {
    throw new Error(
      "Freigegebene Trainings-/Gesundheitsdaten konnten nicht vollständig geladen werden. Es wurden keine App-Daten an Mira gesendet. Bitte erneut versuchen oder Freigabe widerrufen.",
    );
  }
  const profile = profileResult.data;
  const stats = statsResult.data;
  const workouts = workoutsResult.data;
  const health = healthResult.data;
  const days = (stats ?? []) as Array<{ day: string }>;
  const weekReps = weeklyWorkouts.error ? null : sumTrainingWeekReps(weeklyWorkouts.data ?? []);

  return {
    trainingIncluded: true,
    roomsIncluded: false,
    profile: profile ? { ...profile, current_streak: liveStreak(profile).days } : null,
    weekReps,
    weeklyWorkoutCount: weeklyWorkouts.error ? null : (weeklyWorkouts.data?.length ?? 0),
    dailyStatsDays: days.length,
    recentWorkouts: (workouts ?? []) as AppContextPack["recentWorkouts"],
    health: (health ?? []) as AppContextPack["health"],
    chatRooms: [],
    recentChat: [],
  };
}

/** No training or chat reads occur without the corresponding explicit grant. */
export async function buildAppContext(
  userId: string,
  grants: MiraGrants = getMiraGrants(userId),
): Promise<AppContextPack> {
  const context: AppContextPack = grants.training
    ? await buildTrainingContext(userId)
    : {
        trainingIncluded: false,
        roomsIncluded: false,
        profile: null,
        weekReps: null,
        weeklyWorkoutCount: null,
        dailyStatsDays: 0,
        recentWorkouts: [],
        health: [],
        chatRooms: [],
        recentChat: [],
      };
  if (grants.rooms.length) {
    const visible = (await loadRoomsForUser(userId)).filter((room) =>
      grants.rooms.includes(room.id),
    );
    context.roomsIncluded = true;
    context.chatRooms = visible.map((room) => ({ name: room.name }));
    for (const room of visible) {
      const { messages } = await loadMessages(
        userId,
        { kind: "room", id: room.id },
        { strict: true },
      );
      context.recentChat.push(
        ...messages
          .filter((m) => m.user_id !== "system")
          .slice(-20)
          .map((m) => ({
            room: room.name,
            content: m.content.slice(0, 1000),
            created_at: m.created_at,
          })),
      );
    }
    context.recentChat = context.recentChat
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 40);
  }
  return context;
}
