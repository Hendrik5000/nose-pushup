// A captured account lease cannot be renewed by signing into the same user again.
export function currentOwner(account, uid) {
  return typeof uid === "string" && account?.owner === uid && account.current() === true;
}

async function currentSession(db, account, uid) {
  if (!currentOwner(account, uid)) return false;
  // Unlike getSession, getUser verifies the active identity at the auth server.
  const { data, error } = await db.auth.getUser();
  return (
    !error &&
    data?.user?.id === uid &&
    data.user.is_anonymous === false &&
    currentOwner(account, uid)
  );
}

// The confirmation is one-shot and tied to the lease that opened the dialog.
export function createActivityPrivacyConfirmation(db, account, uid, value) {
  let used = false;
  return async () => {
    if (used || !currentOwner(account, uid) || typeof value !== "boolean") return "stale";
    used = true;
    try {
      if (!(await currentSession(db, account, uid)) || !currentOwner(account, uid)) return "stale";
      const { data, error } = await db
        .from("profiles")
        .update({ share_activity: value })
        .eq("id", uid)
        .eq("share_activity", !value)
        .select("id")
        .single();
      if (!(await currentSession(db, account, uid))) return "stale";
      return !error && data?.id === uid ? "saved" : "failed";
    } catch {
      return currentOwner(account, uid) ? "failed" : "stale";
    }
  };
}

// Compare the value the editor opened with, including SQL NULL, before writing.
export async function saveDisplayName(db, account, uid, previous, input) {
  if (!currentOwner(account, uid)) return "stale";
  if (
    (previous !== null && typeof previous !== "string") ||
    typeof input !== "string" ||
    input.length > 60
  )
    return "invalid";
  const name = input.trim() || null;
  try {
    if (!(await currentSession(db, account, uid)) || !currentOwner(account, uid)) return "stale";
    if (name === (previous?.trim() || null)) return "unchanged";
    const update = db.from("profiles").update({ display_name: name }).eq("id", uid);
    const guarded =
      previous === null ? update.is("display_name", null) : update.eq("display_name", previous);
    const { data, error } = await guarded.select("id,display_name").maybeSingle();
    if (!(await currentSession(db, account, uid)) || !currentOwner(account, uid)) return "stale";
    if (error) return "failed";
    if (!data) return "conflict";
    return data.id === uid && data.display_name === name ? "saved" : "failed";
  } catch {
    return currentOwner(account, uid) ? "failed" : "stale";
  }
}
