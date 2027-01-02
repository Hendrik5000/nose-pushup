import {
  createNexusNotificationPayload,
  shouldAnnounceNexusMessage,
  type NexusNotificationMessage,
} from "./nexus-notifications.ts";

type Peer = { kind: string; room_id?: string; conversation_id?: string };

export function inboxAlert(
  event: { eventType?: string; new?: NexusNotificationMessage },
  uid: string,
  peers: Peer[],
  muted: string[] | null,
) {
  const message = event?.new;
  if (!uid || !muted || event?.eventType !== "INSERT" || !message) return null;
  if (
    !shouldAnnounceNexusMessage({
      message,
      userId: uid,
      mutedRoomIds: muted,
      isTargetVisible: false,
    })
  )
    return null;
  // Only disclose activity for a conversation already loaded by this account.
  if (
    !peers.some((p) =>
      message.room_id
        ? p.kind === "room" && p.room_id === message.room_id
        : p.kind !== "room" && p.conversation_id === message.conversation_id,
    )
  )
    return null;
  return createNexusNotificationPayload(message)?.body ?? null;
}
