import { supabase } from "@/integrations/supabase/client";
import { getAloOwner, getAloOwnerEpoch, listAlo } from "./alo-store";
import { readAloList, type AloListName } from "./alo-lists";
import { gameOfDay, type ArcadeRow } from "./arcade";
import { readFlashcards } from "./alo-personal-tools";
import { loadFriendEntries } from "./friends/supabase-friends";
import { emptyHabitStore } from "./habits";
import { readKupferkernProgress } from "./kupferkern-progress";
import { listMiraPersonalApps } from "./mira-personal-apps";
import type { LifeFacts } from "./life-rpg";
import { readLocal } from "./local-store";
import { readEngagement } from "./private-engagement";
import { readTasks } from "./tasks";

/** A part that is damaged or missing counts nothing and takes none of the others away. */
function local(read: () => number): number {
  try {
    return read();
  } catch {
    return 0;
  }
}
const sum = (values: readonly number[]) => values.reduce((all, value) => all + value, 0);

/** Everything Alo already knows about what was done. Only read, never written. */
export async function loadLifeFacts(userId: string): Promise<LifeFacts> {
  if (getAloOwner() !== userId) throw new Error("Konto gewechselt. Bitte neu öffnen.");
  const count = (name: AloListName) => local(() => readAloList(name, userId).length);
  const played = (fits: (row: ArcadeRow) => boolean) =>
    local(() => readAloList("arcade", userId).filter((row) => !row.who && fits(row)).length);
  const rounds = readEngagement("game-extras", userId).sessionCounts;
  const here = {
    bosses: local(() => readAloList("boss", userId).filter((row) => row.beaten).length),
    cardReviews: local(() =>
      sum(readFlashcards(userId, getAloOwnerEpoch()).map((card) => card.reviews)),
    ),
    quizzes: played((row) => row.kind === "duel" || gameOfDay(row.day) === "quiz"),
    arcadeGames: played(() => true),
    grades: count("grade"),
    chessRounds: rounds.chess ?? 0,
    puzzleStars: local(() => sum(Object.values(readKupferkernProgress(userId)))),
    gameRounds: sum(
      Object.entries(rounds)
        .filter(([game]) => game !== "chess")
        .map(([, times]) => times),
    ),
    ownApps: local(() => listMiraPersonalApps(userId).length),
    diaryDays: count("diary"),
    capsules: count("capsule"),
    tasksDone:
      local(() => readTasks(window.localStorage, userId).filter((task) => task.done).length) +
      local(() => listAlo("task", userId).filter((task) => task.body.done).length),
    habitDays: local(() =>
      sum(Object.values(readLocal("habits", emptyHabitStore()).checks).map((days) => days.length)),
    ),
  };
  const [trainings, profile, friends] = await Promise.all([
    supabase.from("workouts").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase
      .from("profiles")
      .select("battle_wins, battle_losses, longest_streak")
      .eq("id", userId)
      .maybeSingle(),
    loadFriendEntries(userId).catch(() => null),
  ]);
  return {
    ...here,
    workouts: trainings.error ? null : (trainings.count ?? 0),
    battles: profile.error
      ? null
      : (profile.data?.battle_wins ?? 0) + (profile.data?.battle_losses ?? 0),
    longestStreak: profile.error ? null : (profile.data?.longest_streak ?? 0),
    friends: friends?.length ?? null,
  };
}
