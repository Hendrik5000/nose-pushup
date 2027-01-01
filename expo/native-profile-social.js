import { currentOwner } from "./native-account-privacy.js";

// Small read-only subset of the existing Web profile destinations. Never grants
// achievements, marks them seen, changes XP, or sends a friendship action.
const uuid = (id) =>
  typeof id === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const smallText = (value, limit) => typeof value === "string" && value.length <= limit;
const failure = (status) => ({ status, rows: [] });
export async function readNativeProfileSocial(db, account, uid, mode) {
  const active = () => currentOwner(account, uid);
  if (!active() || !uuid(uid) || !["friends", "trophies"].includes(mode)) return failure("stale");
  const verify = async () => {
    if (!active()) return "stale";
    const { data, error } = await db.auth.getUser();
    if (!active() || (data?.user && data.user.id !== uid)) return "stale";
    if (error || !data?.user) return "unavailable";
    return data.user.is_anonymous === false ? "ready" : "guest";
  };
  async function get(query) {
    const before = await verify();
    if (before !== "ready") return failure(before);
    const result = await query();
    if (!active()) return failure("stale");
    const after = await verify();
    if (after !== "ready") return failure(after);
    if (result.error || !Array.isArray(result.data)) return failure("unavailable");
    return { status: "ready", rows: result.data };
  }
  try {
    if (mode === "trophies") {
      const owned = await get(() =>
        db.from("user_achievements").select("user_id,achievement_id").eq("user_id", uid).limit(501),
      );
      if (owned.status !== "ready") return owned;
      if (
        owned.rows.length > 500 ||
        !owned.rows.every((row) => row.user_id === uid && smallText(row.achievement_id, 120))
      )
        return failure("unavailable");
      const catalog = await get(() =>
        db
          .from("achievements")
          .select("id,title,category,icon,hidden")
          .order("sort_order", { ascending: true })
          .limit(501),
      );
      if (catalog.status !== "ready") return catalog;
      if (
        catalog.rows.length > 500 ||
        !catalog.rows.every(
          (row) =>
            smallText(row.id, 120) &&
            row.id.length > 0 &&
            smallText(row.title, 180) &&
            smallText(row.category, 60) &&
            smallText(row.icon, 30) &&
            typeof row.hidden === "boolean",
        )
      )
        return failure("unavailable");
      const earned = new Set(owned.rows.map((row) => row.achievement_id));
      return {
        status: "ready",
        rows: catalog.rows.map((row) => ({
          id: row.id,
          title: row.hidden && !earned.has(row.id) ? "Verborgener Erfolg" : row.title,
          icon: row.hidden && !earned.has(row.id) ? null : row.icon,
          category: row.hidden && !earned.has(row.id) ? null : row.category,
          unlocked: earned.has(row.id),
        })),
      };
    }
    const accepted = await get(() =>
      db
        .from("friendships")
        .select("requester_id,addressee_id,status")
        .or("requester_id.eq." + uid + ",addressee_id.eq." + uid)
        .eq("status", "accepted")
        .limit(301),
    );
    if (accepted.status !== "ready") return accepted;
    if (
      accepted.rows.length > 300 ||
      !accepted.rows.every(
        (row) =>
          row.status === "accepted" &&
          uuid(row.requester_id) &&
          uuid(row.addressee_id) &&
          (row.requester_id === uid || row.addressee_id === uid),
      )
    )
      return failure("unavailable");
    const ids = [
      ...new Set(
        accepted.rows.map((row) =>
          row.requester_id === uid ? row.addressee_id : row.requester_id,
        ),
      ),
    ].filter((id) => id !== uid);
    const rows = [];
    for (let at = 0; at < ids.length; at += 100) {
      const batch = ids.slice(at, at + 100);
      const profiles = await get(() =>
        db.from("public_profiles").select("id,display_name").in("id", batch),
      );
      if (profiles.status !== "ready") return profiles;
      if (
        !profiles.rows.every(
          (row) =>
            batch.includes(row.id) &&
            (row.display_name === null || smallText(row.display_name, 180)),
        )
      )
        return failure("unavailable");
      rows.push(...profiles.rows.map((row) => ({ id: row.id, name: row.display_name || "Alo" })));
    }
    if (!active()) return failure("stale");
    return {
      status: "ready",
      rows: [...new Map(rows.map((row) => [row.id, row])).values()].sort((a, b) =>
        a.name.localeCompare(b.name, "de"),
      ),
    };
  } catch {
    return failure(active() ? "unavailable" : "stale");
  }
}
