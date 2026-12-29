import { isValidDartScore } from "@/lib/darts-board";
import { DARTS_START_SCORE, type DartsMatch, type DartsVisit } from "@/lib/darts-match";

export type DartsDuelStatus = "waiting" | "active" | "finished" | "cancelled" | "expired";

export type DartsDuelLastVisit = {
  userId: string;
  darts: [number, number, number];
  points: number;
  before: number;
  after: number;
  bust: boolean;
};

export type DartsDuelRoom = {
  id: string;
  status: DartsDuelStatus;
  hostId: string;
  guestId: string | null;
  hostRemaining: number;
  guestRemaining: number;
  turnUserId: string;
  winnerId: string | null;
  hostVisits: number[];
  guestVisits: number[];
  lastVisit: DartsDuelLastVisit | null;
  version: number;
  expiresAt: string;
};

export type DartsDuelJoinResult =
  | { status: "joined"; room: DartsDuelRoom }
  | { status: "unavailable" }
  | { status: "rate_limited" };

const roomStatuses = new Set<DartsDuelStatus>([
  "waiting",
  "active",
  "finished",
  "cancelled",
  "expired",
]);

export function normalizeDartsDuelCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return /^[0-9A-F]{8}$/.test(code) ? code : null;
}

export function parseDartsDuelRoom(value: unknown): DartsDuelRoom | null {
  if (!isRecord(value)) return null;
  const {
    id,
    status,
    host_id: hostId,
    guest_id: guestId,
    host_remaining: hostRemaining,
    guest_remaining: guestRemaining,
    turn_user_id: turnUserId,
    winner_id: winnerId,
    host_visits: hostVisits,
    guest_visits: guestVisits,
    last_visit: rawLastVisit,
    version,
    expires_at: expiresAt,
  } = value;
  const lastVisit = parseLastVisit(rawLastVisit);

  if (
    typeof id !== "string" ||
    typeof status !== "string" ||
    !roomStatuses.has(status as DartsDuelStatus) ||
    typeof hostId !== "string" ||
    !(guestId === null || typeof guestId === "string") ||
    !isScore(hostRemaining) ||
    !isScore(guestRemaining) ||
    typeof turnUserId !== "string" ||
    !(winnerId === null || typeof winnerId === "string") ||
    !isVisits(hostVisits) ||
    !isVisits(guestVisits) ||
    !lastVisit.valid ||
    !Number.isSafeInteger(version) ||
    (version as number) < 0 ||
    typeof expiresAt !== "string" ||
    Number.isNaN(Date.parse(expiresAt))
  ) {
    return null;
  }

  return {
    id,
    status: status as DartsDuelStatus,
    hostId,
    guestId,
    hostRemaining,
    guestRemaining,
    turnUserId,
    winnerId,
    hostVisits,
    guestVisits,
    lastVisit: lastVisit.value,
    version: version as number,
    expiresAt,
  };
}

export function parseDartsDuelCreated(
  value: unknown,
): { code: string; room: DartsDuelRoom } | null {
  if (!isRecord(value) || value.status !== "created") return null;
  const code = normalizeDartsDuelCode(value.code);
  const room = parseDartsDuelRoom(value.room);
  return code && room ? { code, room } : null;
}

export function parseDartsDuelJoin(value: unknown): DartsDuelJoinResult | null {
  if (!isRecord(value)) return null;
  if (value.status === "rate_limited") return { status: "rate_limited" };
  if (value.status === "unavailable") return { status: "unavailable" };
  if (value.status !== "joined") return null;
  const room = parseDartsDuelRoom(value.room);
  return room ? { status: "joined", room } : null;
}

export function toDartsDuelMatch(room: DartsDuelRoom, userId: string): DartsMatch | null {
  if ((room.status !== "active" && room.status !== "finished") || !room.guestId) return null;
  const isHost = room.hostId === userId;
  if (!isHost && room.guestId !== userId) return null;

  const localVisits = isHost ? room.hostVisits : room.guestVisits;
  const opponentVisits = isHost ? room.guestVisits : room.hostVisits;
  const localRemaining = isHost ? room.hostRemaining : room.guestRemaining;
  const opponentRemaining = isHost ? room.guestRemaining : room.hostRemaining;
  const sideFor = (id: string): "player" | "ai" => (id === userId ? "player" : "ai");
  const lastVisit: DartsVisit | null = room.lastVisit
    ? {
        side: sideFor(room.lastVisit.userId),
        points: room.lastVisit.points,
        before: room.lastVisit.before,
        after: room.lastVisit.after,
        bust: room.lastVisit.bust,
        darts: room.lastVisit.darts,
      }
    : null;

  return {
    playerRemaining: localRemaining,
    aiRemaining: opponentRemaining,
    turn: room.turnUserId === userId ? "player" : "ai",
    status: room.status === "finished" ? "finished" : "playing",
    winner: room.winnerId ? sideFor(room.winnerId) : null,
    playerVisits: localVisits,
    aiVisits: opponentVisits,
    lastVisit,
  };
}

function parseLastVisit(value: unknown): { valid: boolean; value: DartsDuelLastVisit | null } {
  if (value === null) return { valid: true, value: null };
  if (!isRecord(value)) return { valid: false, value: null };
  const darts = value.darts;
  if (
    typeof value.user_id !== "string" ||
    !Array.isArray(darts) ||
    darts.length !== 3 ||
    !darts.every(isValidDartScore) ||
    !Number.isSafeInteger(value.points) ||
    darts.reduce((sum: number, dart: number) => sum + dart, 0) !== value.points ||
    !Number.isSafeInteger(value.before) ||
    !Number.isSafeInteger(value.after) ||
    typeof value.bust !== "boolean"
  ) {
    return { valid: false, value: null };
  }

  return {
    valid: true,
    value: {
      userId: value.user_id,
      darts: darts as [number, number, number],
      points: value.points as number,
      before: value.before as number,
      after: value.after as number,
      bust: value.bust,
    },
  };
}

function isVisits(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every((visit) => Number.isSafeInteger(visit) && visit >= 0 && visit <= 180)
  );
}

function isScore(value: unknown): value is number {
  return (
    Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= DARTS_START_SCORE
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
