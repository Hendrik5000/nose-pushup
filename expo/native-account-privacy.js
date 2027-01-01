// A captured account lease cannot be renewed by signing into the same user again.
export function currentOwner(account, uid) {
  return typeof uid === "string" && account?.owner === uid && account.current() === true;
}

async function currentSession(db, account, uid) {
  if (!currentOwner(account, uid)) return false;
  const { data, error } = await db.auth.getSession();
  return (
    !error &&
    data?.session?.user?.id === uid &&
    data.session.user.is_anonymous !== true &&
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
