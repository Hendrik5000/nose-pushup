import type { LocalMessage } from "./local-chat";
export type PinTarget = { kind: "room" | "dm"; id: string };
export type SharedPin = Pick<
  LocalMessage,
  "id" | "user_id" | "room_id" | "conversation_id" | "content"
> & { pinned_at: string };
export function belongsToPinTarget(
  row: Pick<LocalMessage, "room_id" | "conversation_id">,
  target: PinTarget,
) {
  return target.kind === "room"
    ? row.room_id === target.id && row.conversation_id === null
    : row.conversation_id === target.id && row.room_id === null;
}
export function canChangeSharedPin(
  row: Pick<LocalMessage, "user_id" | "room_id" | "conversation_id">,
  target: PinTarget,
  owner: string,
) {
  return !!owner && row.user_id === owner && belongsToPinTarget(row, target);
}
export function visibleSharedPins(rows: SharedPin[], target: PinTarget): SharedPin[] {
  return rows
    .filter((row) => belongsToPinTarget(row, target) && Number.isFinite(Date.parse(row.pinned_at)))
    .sort((a, b) => Date.parse(b.pinned_at) - Date.parse(a.pinned_at));
}
