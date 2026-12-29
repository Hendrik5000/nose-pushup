import { ALO_GAMES } from "./games-catalog";
import type { AloBody, AloRecord } from "./alo-store";

export type RoomPlanKind = "event" | "training" | "game";
export const ROOM_PLAN_KINDS = [
  { id: "event", label: "Termin" },
  { id: "training", label: "Gemeinsames Training" },
  { id: "game", label: "Spieleabend" },
] as const;
export type RoomPlan = {
  kind: RoomPlanKind;
  starts: string;
  game: (typeof ALO_GAMES)[number] | null;
};

export function readRoomPlan(body: AloBody): RoomPlan | null {
  if (typeof body.starts !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(body.starts)) return null;
  const time = Date.parse(body.starts);
  if (!Number.isFinite(time)) return null;
  const kind = body.planKind;
  if (kind === undefined || kind === "event")
    return { kind: "event", starts: new Date(time).toISOString(), game: null };
  if (kind === "training") return { kind, starts: new Date(time).toISOString(), game: null };
  if (kind === "game") {
    const game = ALO_GAMES.find((g) => g.game === body.gameId);
    if (game) return { kind, starts: new Date(time).toISOString(), game };
  }
  return null;
}
export function roomPlanBody(kind: RoomPlanKind, starts: string, gameId: string): AloBody | null {
  if (!starts || !Number.isFinite(Date.parse(starts))) return null;
  const body: AloBody = {
    planKind: kind,
    starts: new Date(starts).toISOString(),
    ...(kind === "game" ? { gameId } : {}),
  };
  return readRoomPlan(body) ? body : null;
}

export type RoomEntry = { id: string; room_id: string; kind: string; body: AloBody };
export function sortedRoomPlans<T extends RoomEntry>(
  items: T[],
  roomId: string,
  upcoming: boolean,
  now: number,
): T[] {
  return items
    .filter((row) => row.room_id === roomId && row.kind === "event")
    .map((row) => ({ row, date: readRoomPlan(row.body) }))
    .filter(({ date }) => !upcoming || (date && Date.parse(date.starts) >= now))
    .sort(
      (a, b) =>
        (a.date ? Date.parse(a.date.starts) : Infinity) -
        (b.date ? Date.parse(b.date.starts) : Infinity),
    )
    .map(({ row }) => row);
}
export function taskProposalBody(content: string, messageId: string): AloBody | null {
  const clean = content.trim();
  if (!clean || clean.length > 10_000 || !messageId) return null;
  return {
    title: clean.slice(0, 100),
    text: clean,
    taskProposal: true,
    sourceMessageId: messageId,
  };
}
export function roomPersonalTask(
  row: RoomEntry,
  roomId: string,
  roomName: string,
  existing: AloRecord[],
) {
  if (row.room_id !== roomId || typeof row.body.title !== "string" || !row.body.title.trim())
    return null;
  const plan = row.kind === "event" ? readRoomPlan(row.body) : null;
  if (!plan && !(row.kind === "info" && row.body.taskProposal === true)) return null;
  const id = `${plan ? "event" : "room-task"}:${row.id}`;
  if (existing.some((record) => record.id === id && !record.deleted)) return null;
  return {
    id,
    body: {
      title: row.body.title.trim().slice(0, 200),
      ...(plan ? { due: plan.starts } : {}),
      done: false,
      source: `Nexus · ${roomName}`,
      roomId,
    },
  };
}

/** Same actor and original room message map to the same UUID, so a lost response cannot create two proposals. */
export async function roomTaskProposalId(
  roomId: string,
  owner: string,
  messageId: string,
): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(JSON.stringify(["alo-room-task-v1", roomId, owner, messageId])),
    ),
  ).slice(0, 16);
  digest[6] = (digest[6] & 15) | 80;
  digest[8] = (digest[8] & 63) | 128;
  const hex = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
