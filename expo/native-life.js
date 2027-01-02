import { reconcileLifeFacts, validLifeCount } from "./life-rpg.ts";

const uuid = (id) =>
  typeof id === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const result = (status) => ({ status, facts: null });
const read = async (fn) => {
  try {
    const value = await fn();
    return value?.error ? null : value;
  } catch {
    return null;
  }
};

/** Current account-only, exact aggregate sources shared with Web. No guesses,
 * local device progress import, health permissions, reward writes or provider calls. */
export async function readNativeLifeFacts(db, uid, current) {
  if (!uuid(uid) || !current()) return result("stale");
  async function verify() {
    if (!current()) return "stale";
    const value = await read(() => db.auth.getUser());
    if (!current() || (value?.data?.user && value.data.user.id !== uid)) return "stale";
    if (!value?.data?.user) return "unavailable";
    return value.data.user.is_anonymous === false ? "ready" : "guest";
  }
  const before = await verify();
  if (before !== "ready") return result(before);
  const [workouts, profile, friends] = await Promise.all([
    read(() => db.from("workouts").select("id", { count: "exact", head: true }).eq("user_id", uid)),
    read(() =>
      db
        .from("profiles")
        .select("id,battle_wins,battle_losses,longest_streak")
        .eq("id", uid)
        .maybeSingle(),
    ),
    read(() =>
      db
        .from("friendships")
        .select("requester_id,addressee_id,status")
        .or("requester_id.eq." + uid + ",addressee_id.eq." + uid)
        .eq("status", "accepted")
        .limit(301),
    ),
  ]);
  if (!current()) return result("stale");
  const after = await verify();
  if (after !== "ready") return result(after);
  const row = profile?.data?.id === uid ? profile.data : null;
  const wins = validLifeCount(row?.battle_wins),
    losses = validLifeCount(row?.battle_losses);
  const rows = friends?.data;
  const friendCount =
    Array.isArray(rows) &&
    rows.length <= 300 &&
    rows.every(
      (r) =>
        r.status === "accepted" &&
        uuid(r.requester_id) &&
        uuid(r.addressee_id) &&
        (r.requester_id === uid || r.addressee_id === uid),
    )
      ? new Set(
          rows
            .map((r) => (r.requester_id === uid ? r.addressee_id : r.requester_id))
            .filter((id) => id !== uid),
        ).size
      : null;
  const { facts } = reconcileLifeFacts({
    workouts: validLifeCount(workouts?.count),
    battles: wins === null || losses === null ? null : validLifeCount(wins + losses),
    longestStreak: validLifeCount(row?.longest_streak),
    friends: validLifeCount(friendCount),
  });
  return {
    status: Object.values(facts).some((value) => value !== null) ? "ready" : "unavailable",
    facts,
  };
}
