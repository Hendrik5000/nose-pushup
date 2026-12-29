/** Separate consent from feed visibility; nothing is inferred from old profile settings. */
export type ActivityConsentScope = {
  ownerId: string;
  epoch: number;
  workoutId: string;
};
type Session = { id: string; is_anonymous?: boolean } | null;
export type ActivityConsentGateway = {
  currentOwner: () => { id: string | null; epoch: number };
  authenticatedUser: () => Promise<Session>;
  rpc: (name: string, args: Record<string, unknown>) => Promise<unknown>;
};

async function assertAccount(
  api: ActivityConsentGateway,
  scope: Omit<ActivityConsentScope, "workoutId">,
) {
  const localMatches = () => {
    const current = api.currentOwner();
    return current.id === scope.ownerId && current.epoch === scope.epoch;
  };
  if (!localMatches()) throw Error("Konto gewechselt.");
  const user = await api.authenticatedUser();
  if (!localMatches() || user?.id !== scope.ownerId || user.is_anonymous)
    throw Error("Konto gewechselt oder kein registriertes Konto.");
}

/** Authenticate before and after a feed operation; never render a late previous-account result. */
export async function runScopedActivity<T>(
  api: ActivityConsentGateway,
  scope: Omit<ActivityConsentScope, "workoutId">,
  operation: () => Promise<T>,
): Promise<T> {
  await assertAccount(api, scope);
  const result = await operation();
  await assertAccount(api, scope);
  return result;
}

/** Only a deployed, authenticated capability may expose the extra controls. */
export async function readActivityVersion(
  api: ActivityConsentGateway,
  scope: Omit<ActivityConsentScope, "workoutId">,
): Promise<0 | 1 | 2> {
  try {
    const version = await runScopedActivity(api, scope, () =>
      api.rpc("friend_activity_summary_ready", {}),
    );
    return version === 1 || version === 2 ? version : 0;
  } catch {
    return 0;
  }
}
export async function readActivityReadiness(
  api: ActivityConsentGateway,
  scope: Omit<ActivityConsentScope, "workoutId">,
) {
  return (await readActivityVersion(api, scope)) > 0;
}

export const disciplines = {
  pushup: "Liegestütze",
  squat: "Kniebeugen",
  situp: "Sit-ups",
  plank: "Plank",
  burpee: "Burpees",
} as const;
export type Discipline = keyof typeof disciplines;
export async function readActivityConsent(
  api: ActivityConsentGateway,
  scope: ActivityConsentScope,
): Promise<boolean | null> {
  await assertAccount(api, scope);
  const choice = await api.rpc("get_activity_summary_choice", { p_workout: scope.workoutId });
  await assertAccount(api, scope);
  if (choice !== null && typeof choice !== "boolean") throw Error("Freigabe nicht lesbar.");
  return choice;
}

/** An explicit user choice only; a matching setter response alone is not confirmation. */
export async function writeActivityConsent(
  api: ActivityConsentGateway,
  scope: ActivityConsentScope,
  include: boolean,
): Promise<boolean> {
  const previous = await readActivityConsent(api, scope);
  if (previous === null) throw Error("Dieses Training ist nicht für Freunde freigegeben.");
  await assertAccount(api, scope);
  const saved = await api.rpc("set_activity_summary_share", {
    p_workout: scope.workoutId,
    p_include: include,
  });
  await assertAccount(api, scope);
  if (saved !== include || (await readActivityConsent(api, scope)) !== include)
    throw Error("Freigabe nicht bestätigt. Bitte erneut prüfen.");
  return include;
}

export type ActivitySummaryRow = { userId: string; sessions: number };
export type ActivitySummaryPeriod = 1 | 7 | 30;

/** RPC returns only positive training-session counts; no mixed units or competition points. */
export function parseActivitySummary(value: unknown): ActivitySummaryRow[] {
  if (!Array.isArray(value) || value.length > 201) throw Error("Trainingsübersicht nicht lesbar.");
  if (value.length > 200) throw Error("Zu viele Ergebnisse. Die Übersicht wäre unvollständig.");
  const seen = new Set<string>();
  return value.map((row: unknown) => {
    if (!row || typeof row !== "object") throw Error("Trainingsübersicht nicht lesbar.");
    const { user_id, sessions } = row as Record<string, unknown>;
    const count =
      typeof sessions === "number"
        ? sessions
        : typeof sessions === "string" && /^\d+$/.test(sessions)
          ? Number(sessions)
          : NaN;
    if (
      typeof user_id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user_id) ||
      !Number.isSafeInteger(count) ||
      count <= 0 ||
      seen.has(user_id)
    )
      throw Error("Trainingsübersicht nicht lesbar.");
    seen.add(user_id);
    return { userId: user_id, sessions: count };
  });
}
export async function readActivitySummary(
  api: ActivityConsentGateway,
  scope: Omit<ActivityConsentScope, "workoutId">,
  days: ActivitySummaryPeriod,
  friendId: string,
): Promise<ActivitySummaryRow | null> {
  await assertAccount(api, scope);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(friendId))
    throw Error("Ungültiger Kontakt.");
  if (![1, 7, 30].includes(days)) throw Error("Ungültiger Zeitraum.");
  const rows = parseActivitySummary(
    await api.rpc("friend_activity_summary", { p_days: days, p_friend: friendId }),
  );
  await assertAccount(api, scope);
  if (rows.length > 1 || rows.some((row) => row.userId !== friendId))
    throw Error("Trainingsübersicht nicht lesbar.");
  return rows[0] ?? null;
}

export async function readActivityComparison(
  api: ActivityConsentGateway,
  scope: Omit<ActivityConsentScope, "workoutId">,
  days: ActivitySummaryPeriod,
  knownFriends: readonly { id: string; displayName: string }[],
  discipline?: Discipline,
): Promise<{ userId: string; sessions: number; displayName: string }[]> {
  await assertAccount(api, scope);
  if (![1, 7, 30].includes(days)) throw Error("Ungültiger Zeitraum.");
  if (
    discipline !== undefined &&
    (!Object.hasOwn(disciplines, discipline) || (await readActivityVersion(api, scope)) !== 2)
  )
    throw Error("Disziplin nicht freigegeben.");
  const raw =
    discipline === undefined
      ? await api.rpc("friend_activity_summary", { p_days: days, p_friend: null })
      : await api.rpc("friend_activity_by_exercise", { p_days: days, p_exercise: discipline });
  if (
    discipline !== undefined &&
    (!Array.isArray(raw) || raw.some((row) => row?.exercise_id !== discipline))
  )
    throw Error("Disziplin nicht bestätigt.");
  const rows = parseActivitySummary(raw);
  await assertAccount(api, scope);
  const names = new Map(knownFriends.map((friend) => [friend.id, friend.displayName]));
  names.set(scope.ownerId, "Du");
  // Unknown or stale identity: don't display a guessed name or rank partial results.
  if (rows.some((row) => !names.has(row.userId))) throw Error("Freundesliste nicht bestätigt.");
  return rows
    .map((row) => ({ ...row, displayName: names.get(row.userId)! }))
    .sort((a, b) => b.sessions - a.sessions || a.displayName.localeCompare(b.displayName, "de"));
}
