import { supabase } from "@/integrations/supabase/client";
import { getAloOwner, getAloOwnerEpoch, readRecords } from "./alo-store";
import { readAloList, type AloListName } from "./alo-lists";
import { gameOfDay, type ArcadeRow } from "./arcade";
import { readFlashcards } from "./alo-personal-tools";
import { loadFriendEntries } from "./friends/supabase-friends";
import { emptyHabitStore } from "./habits";
import { readKupferkernProgress } from "./kupferkern-progress";
import { listMiraPersonalApps } from "./mira-personal-apps";
import { validLifeCount, type LifeFacts } from "./life-rpg";
import { readLocal } from "./local-store";
import { readEngagement } from "./private-engagement";
import { readTasks } from "./tasks";
import { combineDashboardTasks } from "./dashboard-workspace-tasks";

/** A damaged source is unavailable, rather than a false zero. */
function local(read: () => number): number | null {
  try {
    return validLifeCount(read());
  } catch {
    return null;
  }
}
const sum = (values: readonly number[]) =>
  values.reduce((all, value) => {
    const count = validLifeCount(value);
    if (count === null) throw Error("Ungültiger Fortschrittswert.");
    return all + count;
  }, 0);

function completedTasks(userId: string) {
  // The combined counter is only current when both task sources are readable.
  const legacy = readTasks(window.localStorage, userId);
  const records = readRecords(userId);
  return combineDashboardTasks(legacy, records).filter((task) => task.done).length;
}

/** Everything Alo already knows about what was done. Only read, never written. */
export async function loadLifeFacts(userId: string): Promise<LifeFacts> {
  if (getAloOwner() !== userId) throw new Error("Konto gewechselt. Bitte neu öffnen.");
  const epoch = getAloOwnerEpoch();
  const count = (name: AloListName) => local(() => readAloList(name, userId).length);
  const played = (fits: (row: ArcadeRow) => boolean) =>
    local(() => readAloList("arcade", userId).filter((row) => !row.who && fits(row)).length);
  const rounds = (() => {
    try {
      return readEngagement("game-extras", userId).sessionCounts;
    } catch {
      return null;
    }
  })();
  const here = {
    bosses: local(() => readAloList("boss", userId).filter((row) => row.beaten).length),
    cardReviews: local(() =>
      sum(readFlashcards(userId, getAloOwnerEpoch()).map((card) => card.reviews)),
    ),
    quizzes: played((row) => row.kind === "duel" || gameOfDay(row.day) === "quiz"),
    arcadeGames: played(() => true),
    grades: count("grade"),
    chessRounds: rounds ? validLifeCount(rounds.chess ?? 0) : null,
    puzzleStars: local(() => sum(Object.values(readKupferkernProgress(userId)))),
    gameRounds: rounds
      ? local(() =>
          sum(
            Object.entries(rounds)
              .filter(([game]) => game !== "chess")
              .map(([, times]) => times),
          ),
        )
      : null,
    ownApps: local(() => listMiraPersonalApps(userId).length),
    diaryDays: count("diary"),
    capsules: count("capsule"),
    tasksDone: local(() => completedTasks(userId)),
    habitDays: local(() =>
      sum(Object.values(readLocal("habits", emptyHabitStore()).checks).map((days) => days.length)),
    ),
  };
  const [trainings, profile, friends] = await Promise.all([
    Promise.resolve(
      supabase.from("workouts").select("id", { count: "exact", head: true }).eq("user_id", userId),
    ).catch(() => null),
    Promise.resolve(
      supabase
        .from("profiles")
        .select("battle_wins, battle_losses, longest_streak")
        .eq("id", userId)
        .maybeSingle(),
    ).catch(() => null),
    loadFriendEntries(userId).catch(() => null),
  ]);
  if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt. Bitte neu öffnen.");
  return {
    ...here,
    workouts: !trainings || trainings.error ? null : validLifeCount(trainings.count),
    battles:
      !profile ||
      profile.error ||
      !profile.data ||
      validLifeCount(profile.data.battle_wins) === null ||
      validLifeCount(profile.data.battle_losses) === null
        ? null
        : validLifeCount((profile.data.battle_wins ?? 0) + (profile.data.battle_losses ?? 0)),
    longestStreak: !profile || profile.error ? null : validLifeCount(profile.data?.longest_streak),
    friends: validLifeCount(friends?.length),
  };
}
