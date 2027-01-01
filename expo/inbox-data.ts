// friends/rpc.ts
/** Minimal, structurally typed RPC access so the friend/Postfach/call clients stay unit-testable. */
export type RpcError = { message?: string; code?: string; details?: string; hint?: string };
export type RpcResult = { data: unknown; error: RpcError | null };
export type RpcGateway = {
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<RpcResult>;
};

/** The migrations are not applied yet (PostgREST: function/table/column unknown). */
export class BackendNotReadyError extends Error {
  constructor(message = "Diese Funktion ist auf dem Server noch nicht eingerichtet.") {
    super(message);
    this.name = "BackendNotReadyError";
  }
}

export class RegisteredAccountRequiredError extends Error {
  constructor(message = "Dafür brauchst du ein registriertes Konto (kein Gastzugang).") {
    super(message);
    this.name = "RegisteredAccountRequiredError";
  }
}

export class FriendFeatureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FriendFeatureError";
  }
}

export function isBackendMissing(error: RpcError | null | undefined): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const text = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
  return (
    code === "PGRST202" ||
    code === "PGRST205" ||
    code === "42883" ||
    code === "42P01" ||
    code === "42703" ||
    text.includes("could not find the function") ||
    text.includes("could not find the table") ||
    text.includes("schema cache")
  );
}

/** Throws a typed error for a failed RPC result; returns the data otherwise. */
export function unwrapRpc(result: RpcResult, fallbackMessage: string): unknown {
  const { error } = result;
  if (!error) return result.data;
  if (isBackendMissing(error)) throw new BackendNotReadyError();
  if ((error.message ?? "").includes("registered_account_required")) {
    throw new RegisteredAccountRequiredError();
  }
  throw new FriendFeatureError(fallbackMessage);
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

// friends/friend-code.ts
/**
 * Friend codes: 8 characters from an alphabet without I, L, O, 0 and 1, shown as XXXX-XXXX.
 * The server is authoritative; this module only normalises user input and formats codes.
 */
export const FRIEND_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const FRIEND_CODE_LENGTH = 8;

const FRIEND_CODE_PATTERN = /^[A-HJ-KM-NP-Z2-9]{8}$/;

/** Upper-case, drop spaces/dashes and map look-alike characters (O->0 is impossible, so I/L/O are rejected). */
export function normalizeFriendCode(input: string): string {
  return (typeof input === "string" ? input : "").replace(/[\s\-_.]/g, "").toUpperCase();
}

export function isValidFriendCode(input: string): boolean {
  return FRIEND_CODE_PATTERN.test(normalizeFriendCode(input));
}

/** "ABCD2345" -> "ABCD-2345". Invalid input is returned normalised but unformatted. */
export function formatFriendCode(input: string): string {
  const code = normalizeFriendCode(input);
  if (!FRIEND_CODE_PATTERN.test(code)) return code;
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** Live formatting while typing: keeps at most 8 characters and inserts the dash after four. */
export function formatFriendCodeInput(input: string): string {
  const code = normalizeFriendCode(input).slice(0, FRIEND_CODE_LENGTH);
  return code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

export type FriendCodeProblem = "empty" | "too_short" | "too_long" | "bad_characters";

export function describeFriendCodeProblem(input: string): FriendCodeProblem | null {
  const code = normalizeFriendCode(input);
  if (code.length === 0) return "empty";
  if (code.length > FRIEND_CODE_LENGTH) return "too_long";
  if ([...code].some((char) => !FRIEND_CODE_ALPHABET.includes(char))) return "bad_characters";
  if (code.length < FRIEND_CODE_LENGTH) return "too_short";
  return null;
}

export const FRIEND_CODE_PROBLEM_TEXT: Record<FriendCodeProblem, string> = {
  empty: "Gib den Freundescode ein.",
  too_short: "Der Code hat 8 Zeichen, zum Beispiel K7QM-2XRT.",
  too_long: "Der Code hat nur 8 Zeichen.",
  bad_characters: "Der Code enthält nur Buchstaben und Ziffern, aber kein I, L, O, 0 und 1.",
};

// friends/friends-client.ts
export type SendFriendRequestStatus =
  | "sent"
  | "already_friends"
  | "already_sent"
  | "incoming_pending"
  | "own_code"
  | "invalid_code"
  | "too_many_attempts"
  | "too_many_pending"
  | "unavailable";

export type SendFriendRequestResult = {
  status: SendFriendRequestStatus;
  friendshipId: string | null;
  toName: string | null;
  /** German text that can be shown directly. */
  message: string;
  ok: boolean;
};

const KNOWN_STATUSES: readonly SendFriendRequestStatus[] = [
  "sent",
  "already_friends",
  "already_sent",
  "incoming_pending",
  "own_code",
  "invalid_code",
  "too_many_attempts",
  "too_many_pending",
  "unavailable",
];

export function describeSendResult(
  status: SendFriendRequestStatus,
  toName?: string | null,
): string {
  switch (status) {
    case "sent":
      return `Einladung an ${toName ?? "deinen Freund"} gesendet. Sie muss sie im Postfach annehmen.`;
    case "already_friends":
      return "Ihr seid bereits befreundet.";
    case "already_sent":
      return "Du hast diese Einladung schon gesendet. Sie wartet auf Annahme.";
    case "incoming_pending":
      return "Diese Person hat dir bereits eine Einladung geschickt. Nimm sie im Postfach an.";
    case "own_code":
      return "Das ist dein eigener Code. Teile ihn mit deinem Freund.";
    case "invalid_code":
      return "Dieser Code ist ungültig. Prüfe die Eingabe.";
    case "too_many_attempts":
      return "Zu viele falsche Versuche. Versuche es in einer Stunde erneut.";
    case "too_many_pending":
      return "Du hast zu viele offene Einladungen. Warte, bis einige beantwortet sind.";
    case "unavailable":
    default:
      return "Mit diesem Code ist gerade keine Einladung möglich.";
  }
}

export type SentFriendRequest = {
  friendshipId: string;
  toUserId: string;
  toName: string;
  toAvatarUrl: string | null;
  createdAt: string;
};

export type RespondResult = "accepted" | "declined" | "stale";

export function createFriendsClient(gateway: RpcGateway) {
  return {
    async getMyCode(): Promise<string> {
      const data = unwrapRpc(
        await gateway.rpc("get_my_friend_code"),
        "Dein Code konnte nicht geladen werden.",
      );
      const code = normalizeFriendCode(typeof data === "string" ? data : "");
      if (!isValidFriendCode(code))
        throw new FriendFeatureError("Dein Code konnte nicht geladen werden.");
      return code;
    },

    async regenerateMyCode(): Promise<string> {
      const data = unwrapRpc(
        await gateway.rpc("regenerate_my_friend_code"),
        "Der Code konnte nicht erneuert werden.",
      );
      const code = normalizeFriendCode(typeof data === "string" ? data : "");
      if (!isValidFriendCode(code))
        throw new FriendFeatureError("Der Code konnte nicht erneuert werden.");
      return code;
    },

    async sendRequestByCode(input: string): Promise<SendFriendRequestResult> {
      const code = normalizeFriendCode(input);
      if (!isValidFriendCode(code)) {
        return {
          status: "invalid_code",
          friendshipId: null,
          toName: null,
          message: describeSendResult("invalid_code"),
          ok: false,
        };
      }
      const data = asRecord(
        unwrapRpc(
          await gateway.rpc("send_friend_request_by_code", { p_code: code }),
          "Die Einladung konnte nicht gesendet werden.",
        ),
      );
      const raw = asString(data.status);
      const status = (KNOWN_STATUSES as readonly string[]).includes(raw ?? "")
        ? (raw as SendFriendRequestStatus)
        : "unavailable";
      const toName = asString(data.to_name);
      return {
        status,
        friendshipId: isUuid(data.friendship_id) ? data.friendship_id : null,
        toName,
        message: describeSendResult(status, toName),
        ok: status === "sent",
      };
    },

    async respond(friendshipId: string, accept: boolean): Promise<RespondResult> {
      if (!isUuid(friendshipId)) throw new FriendFeatureError("Ungültige Einladung.");
      const data = unwrapRpc(
        await gateway.rpc("respond_to_friend_request", {
          p_friendship_id: friendshipId,
          p_accept: accept,
        }),
        "Die Antwort konnte nicht gesendet werden.",
      );
      return data === "accepted" || data === "declined" ? data : "stale";
    },

    async withdraw(friendshipId: string): Promise<boolean> {
      if (!isUuid(friendshipId)) throw new FriendFeatureError("Ungültige Einladung.");
      const data = unwrapRpc(
        await gateway.rpc("withdraw_friend_request", { p_friendship_id: friendshipId }),
        "Die Einladung konnte nicht zurückgezogen werden.",
      );
      return data === true;
    },

    async listSent(): Promise<SentFriendRequest[]> {
      const data = unwrapRpc(
        await gateway.rpc("get_my_sent_friend_requests"),
        "Gesendete Einladungen konnten nicht geladen werden.",
      );
      if (!Array.isArray(data)) return [];
      return data.flatMap((row): SentFriendRequest[] => {
        const r = asRecord(row);
        if (!isUuid(r.friendship_id) || !isUuid(r.to_user_id)) return [];
        return [
          {
            friendshipId: r.friendship_id,
            toUserId: r.to_user_id,
            toName: asString(r.to_name) ?? "Freund",
            toAvatarUrl: asString(r.to_avatar_url),
            createdAt: asString(r.created_at) ?? "",
          },
        ];
      });
    },
  };
}

export type FriendsClient = ReturnType<typeof createFriendsClient>;

// feature-release-digest.ts
export const FEATURE_RELEASE_TITLE_MAX = 72;
export const FEATURE_RELEASE_BODY_MAX = 320;

// Mirror the database guard's rejection of control characters in user-facing release text.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/u;
const BIDI_CONTROLS = /[\u202a-\u202e\u2066-\u2069]/u;
const UNSAFE_MARKUP_OR_URL = /[<>]|(javascript|vbscript|data)\s*:|https?:\/\//iu;

export function isSafeFeatureDigestText(value: unknown, maxChars: number): value is string {
  if (typeof value !== "string" || !Number.isInteger(maxChars) || maxChars < 1) return false;
  const trimmed = value.trim();
  const charCount = Array.from(trimmed).length;
  return (
    charCount > 0 &&
    charCount <= maxChars &&
    !CONTROL_CHARACTERS.test(value) &&
    !BIDI_CONTROLS.test(value) &&
    !UNSAFE_MARKUP_OR_URL.test(value)
  );
}

// friends/postfach.ts
export type PostfachKind =
  | "friend_request"
  | "friend_accepted"
  | "battle_invitation"
  | "battle_accepted"
  | "missed_call"
  | "feature_release";

const KINDS: readonly PostfachKind[] = [
  "friend_request",
  "friend_accepted",
  "battle_invitation",
  "battle_accepted",
  "missed_call",
  "feature_release",
];

export type PostfachItem = {
  id: string;
  kind: PostfachKind;
  fromUserId: string | null;
  refId: string | null;
  fromName: string;
  fromAvatarUrl: string | null;
  createdAt: string;
  readAt: string | null;
  resolvedAt: string | null;
  resolution: string | null;
  /** battle_invitation */
  mode: string | null;
  durationS: number | null;
  targetReps: number | null;
  expiresAt: string | null;
  /** battle_accepted */
  battleId: string | null;
  /** missed_call */
  callKind: "audio" | "video" | null;
  /** feature_release */
  featureTitle: string | null;
  featureBody: string | null;
};

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function parsePostfachItem(row: unknown): PostfachItem | null {
  const r = asRecord(row);
  if (!isUuid(r.id)) return null;
  const kind = (KINDS as readonly string[]).includes(String(r.kind))
    ? (r.kind as PostfachKind)
    : null;
  if (!kind) return null;
  const payload = asRecord(r.payload);
  const callKind =
    payload.call_kind === "video" ? "video" : payload.call_kind === "audio" ? "audio" : null;
  const rawFeatureTitle = payload.title;
  const rawFeatureBody = payload.body;
  const featureTitle = isSafeFeatureDigestText(rawFeatureTitle, FEATURE_RELEASE_TITLE_MAX)
    ? rawFeatureTitle.trim()
    : null;
  const featureBody = isSafeFeatureDigestText(rawFeatureBody, FEATURE_RELEASE_BODY_MAX)
    ? rawFeatureBody.trim()
    : null;
  if (kind === "feature_release" && (!featureTitle || !featureBody)) return null;
  return {
    id: r.id,
    kind,
    fromUserId: isUuid(r.from_user_id) ? r.from_user_id : null,
    refId: isUuid(r.ref_id) ? r.ref_id : null,
    fromName: kind === "feature_release" ? "Alo" : (asString(payload.from_name) ?? "Freund"),
    fromAvatarUrl: asString(payload.from_avatar_url),
    createdAt: asString(r.created_at) ?? "",
    readAt: asString(r.read_at),
    resolvedAt: asString(r.resolved_at),
    resolution: asString(r.resolution),
    mode: asString(payload.mode),
    durationS: numberOrNull(payload.duration_s),
    targetReps: numberOrNull(payload.target_reps),
    expiresAt: asString(payload.expires_at),
    battleId: isUuid(payload.battle_id) ? payload.battle_id : null,
    callKind,
    featureTitle: kind === "feature_release" ? featureTitle : null,
    featureBody: kind === "feature_release" ? featureBody : null,
  };
}

export function parsePostfachItems(rows: unknown): PostfachItem[] {
  if (!Array.isArray(rows)) return [];
  const items = rows.flatMap((row) => {
    const item = parsePostfachItem(row);
    return item ? [item] : [];
  });
  return sortPostfach(items);
}

export function sortPostfach(items: readonly PostfachItem[]): PostfachItem[] {
  return [...items].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id),
  );
}

export function isExpired(item: PostfachItem, now: number = Date.now()): boolean {
  if (!item.expiresAt) return false;
  const t = Date.parse(item.expiresAt);
  return Number.isFinite(t) && t <= now;
}

/** Items that still need an answer (accept / decline). */
export function isActionable(item: PostfachItem, now: number = Date.now()): boolean {
  if (item.resolvedAt) return false;
  if (item.kind === "friend_request") return true;
  if (item.kind === "battle_invitation") return !isExpired(item, now);
  return false;
}

/**
 * Pages on which a window must not open by itself: during a training, a run, a battle or a game the
 * next tap belongs to that. Push-ups are counted with the nose, which would answer the window.
 */
export function holdsPopupsBack(href: string): boolean {
  return /^\/(workout\/|cali-workout\/|run(?=[?#]|$)|battle\/.|match\/|games\?.*\bgame=)/.test(
    href,
  );
}

export function isUnread(item: PostfachItem, now: number = Date.now()): boolean {
  if (item.readAt) return false;
  if (item.kind === "friend_request" || item.kind === "battle_invitation")
    return isActionable(item, now);
  return true;
}

export function countUnread(items: readonly PostfachItem[], now: number = Date.now()): number {
  return items.filter((item) => isUnread(item, now)).length;
}

export function countActionable(items: readonly PostfachItem[], now: number = Date.now()): number {
  return items.filter((item) => isActionable(item, now)).length;
}

export function describePostfachItem(item: PostfachItem): { title: string; body: string } {
  switch (item.kind) {
    case "friend_request":
      return {
        title: "Freundschaftsanfrage",
        body: `${item.fromName} möchte mit dir befreundet sein.`,
      };
    case "friend_accepted":
      return { title: "Einladung angenommen", body: `${item.fromName} ist jetzt dein Freund.` };
    case "battle_invitation":
      return {
        title: "Battle-Einladung",
        body: `${item.fromName} lädt dich zu einem Liegestütz-Battle ein${describeBattleSettings(item)}.`,
      };
    case "battle_accepted":
      return { title: "Battle angenommen", body: `${item.fromName} hat dein Battle angenommen.` };
    case "missed_call":
      return {
        title: "Verpasster Anruf",
        body:
          item.callKind === "video"
            ? `${item.fromName} hat dich per Video angerufen.`
            : `${item.fromName} hat dich angerufen.`,
      };
    case "feature_release":
      return {
        title: item.featureTitle ?? "Alo-Update",
        body: item.featureBody ?? "Ein neues Alo-Feature ist verfügbar.",
      };
  }
}

export function describeBattleSettings(
  item: Pick<PostfachItem, "mode" | "durationS" | "targetReps">,
): string {
  if (item.mode === "first_to" && item.targetReps)
    return ` (wer zuerst ${item.targetReps} schafft)`;
  if (item.durationS) {
    const minutes = item.durationS / 60;
    const length =
      Number.isInteger(minutes) && minutes >= 1
        ? `${minutes}\u00a0Min.`
        : `${item.durationS}\u00a0Sek.`;
    return ` (${length})`;
  }
  return "";
}

export function describeResolution(item: PostfachItem): string | null {
  if (!item.resolvedAt && !item.resolution) return null;
  switch (item.resolution) {
    case "accepted":
      return "Angenommen";
    case "declined":
      return "Abgelehnt";
    case "cancelled":
      return "Zurückgezogen";
    case "expired":
      return "Abgelaufen";
    case "blocked":
      return "Nicht mehr möglich";
    default:
      return "Erledigt";
  }
}

/** Items the global listener should react to when they newly arrive. */
export function findNewItems(
  previous: ReadonlySet<string>,
  next: readonly PostfachItem[],
): PostfachItem[] {
  return next.filter((item) => !previous.has(item.id) && !item.resolvedAt);
}

/** Feature digests stay in the inbox and do not create a second toast or push notification. */
export function shouldAnnouncePostfachItem(item: PostfachItem): boolean {
  return item.kind !== "feature_release";
}

export type PostfachGateway = {
  list(limit: number): PromiseLike<{ data: unknown; error: RpcError | null }>;
  markRead(ids: string[], readAt: string): PromiseLike<{ error: RpcError | null }>;
  remove(ids: string[]): PromiseLike<{ error: RpcError | null }>;
};

export const POSTFACH_PAGE_SIZE = 100;

export function createPostfachClient(gateway: PostfachGateway) {
  return {
    async list(limit: number = POSTFACH_PAGE_SIZE): Promise<PostfachItem[]> {
      const result = await gateway.list(Math.min(Math.max(1, limit), 200));
      if (result.error) {
        if (isBackendMissing(result.error)) throw new BackendNotReadyError();
        throw new Error("Das Postfach konnte nicht geladen werden.");
      }
      return parsePostfachItems(result.data);
    },
    async markRead(ids: readonly string[], now: Date = new Date()): Promise<void> {
      const valid = ids.filter(isUuid);
      if (valid.length === 0) return;
      const { error } = await gateway.markRead(valid, now.toISOString());
      if (error) {
        if (isBackendMissing(error)) throw new BackendNotReadyError();
        throw new Error("Das Postfach konnte nicht aktualisiert werden.");
      }
    },
    async remove(ids: readonly string[]): Promise<void> {
      const valid = ids.filter(isUuid);
      if (valid.length === 0) return;
      const { error } = await gateway.remove(valid);
      if (error) {
        if (isBackendMissing(error)) throw new BackendNotReadyError();
        throw new Error("Der Eintrag konnte nicht gelöscht werden.");
      }
    },
  };
}

export type PostfachClient = ReturnType<typeof createPostfachClient>;

// postfach-search.ts
const labels: Record<PostfachItem["kind"], string> = {
  friend_request: "Freundschaft",
  friend_accepted: "Bestätigung",
  battle_invitation: "Battle-Einladung",
  battle_accepted: "Bestätigung",
  missed_call: "Anruf",
  feature_release: "Alo-Update",
};

function normalize(text: string) {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("de-DE")
    .replace(/ß/g, "ss");
}

/** Search only displayed text of already authorized and filtered items, not IDs or hidden metadata. */
export function searchPostfachItems(items: readonly PostfachItem[], query: string): PostfachItem[] {
  const words = normalize(query.slice(0, 150).trim()).split(/\s+/).filter(Boolean);
  if (!words.length) return [...items];
  return items.filter((item) => {
    const { title, body } = describePostfachItem(item);
    const text = normalize(
      [title, body, labels[item.kind], describeResolution(item) ?? ""].join(" "),
    );
    return words.every((word) => text.includes(word));
  });
}

/** Count only further matches among already loaded, authorized items outside the current view. */
export function countOtherPostfachMatches(
  items: readonly PostfachItem[],
  visible: readonly PostfachItem[],
  query: string,
): number {
  if (!query.trim()) return 0;
  const visibleIds = new Set(visible.map((item) => item.id));
  const otherIds = new Set(
    searchPostfachItems(items, query)
      .filter((item) => !visibleIds.has(item.id))
      .map((item) => item.id),
  );
  return otherIds.size;
}

// postfach-date.ts
type DateGroup = "future" | "today" | "yesterday" | "older" | "unknown";

const GROUPS: { key: DateGroup; label: string }[] = [
  { key: "future", label: "Späteres Datum" },
  { key: "today", label: "Heute" },
  { key: "yesterday", label: "Gestern" },
  { key: "older", label: "Älter" },
  { key: "unknown", label: "Zeitpunkt unbekannt" },
];

function dayKey(date: Date) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

export function postfachDateGroup(iso: string, now: Date): DateGroup {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "unknown";
  const day = dayKey(date);
  const today = dayKey(now);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (day > today) return "future";
  if (day === today) return "today";
  if (day === dayKey(yesterday)) return "yesterday";
  return "older";
}

export function groupPostfachByDate<T extends { createdAt: string; id: string }>(
  items: readonly T[],
  now: Date,
) {
  const sorted = [...items].sort((a, b) => {
    const ta = Date.parse(a.createdAt);
    const tb = Date.parse(b.createdAt);
    if (!Number.isFinite(ta)) return Number.isFinite(tb) ? 1 : a.id.localeCompare(b.id);
    if (!Number.isFinite(tb)) return -1;
    return tb - ta || a.id.localeCompare(b.id);
  });
  const grouped = new Map<DateGroup, T[]>();
  for (const item of sorted) {
    const key = postfachDateGroup(item.createdAt, now);
    const entries = grouped.get(key) ?? [];
    entries.push(item);
    grouped.set(key, entries);
  }
  return GROUPS.flatMap((group) => {
    const entries = grouped.get(group.key);
    return entries?.length ? [{ ...group, entries }] : [];
  });
}

export function formatPostfachWhen(iso: string, now: Date) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  const time = date.toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const detail = date.toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
  const group = postfachDateGroup(iso, now);
  const label =
    group === "today"
      ? "Heute"
      : group === "yesterday"
        ? "Gestern"
        : date.toLocaleDateString("de-DE", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          });
  return {
    display: `${label} · ${time}`,
    detail,
    dateTime: date.toISOString(),
  };
}

export function millisecondsUntilNextLocalDay(now: Date) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(100, next.getTime() - now.getTime() + 100);
}

// alo-notification-center.ts
export const ALO_NOTIFICATION_FILTERS = [
  { id: "all", label: "Alle" },
  { id: "unread", label: "Ungelesen" },
  { id: "invites", label: "Einladungen" },
  { id: "calls", label: "Anrufe" },
  { id: "updates", label: "Updates" },
  { id: "tasks", label: "Aufgaben" },
] as const;
export type AloNotificationFilter = (typeof ALO_NOTIFICATION_FILTERS)[number]["id"];

export function filterAloNotifications(
  items: readonly PostfachItem[],
  filter: AloNotificationFilter,
  now = Date.now(),
): PostfachItem[] {
  return items.filter((item) => {
    switch (filter) {
      case "all":
        return true;
      case "unread":
        return isUnread(item, now);
      case "invites":
        return [
          "friend_request",
          "friend_accepted",
          "battle_invitation",
          "battle_accepted",
        ].includes(item.kind);
      case "calls":
        return item.kind === "missed_call";
      case "updates":
        return item.kind === "feature_release";
      case "tasks":
        return false;
    }
  });
}
