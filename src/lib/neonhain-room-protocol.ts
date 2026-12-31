import { z } from "zod";

// V1 is an invitation-only shared free-roam room. No chat, damage or economy.
export const NEONHAIN_ROOM_CAPACITY = 4;
export const NEONHAIN_ROOM_IDLE_MS = 15 * 60_000;
export const NEONHAIN_PLAYER_STALE_MS = 8_000;
export const NEONHAIN_UPDATE_MS = 500;
export const NEONHAIN_ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const NEONHAIN_ROOM_CODE_LENGTH = 8;

export function parseNeonhainRoomCode(text: string): string | null {
  const clean = text
    .trim()
    .toUpperCase()
    .replace(/^([A-Z2-9]{4})[- ]([A-Z2-9]{4})$/, "$1$2");
  return clean.length === NEONHAIN_ROOM_CODE_LENGTH &&
    Array.from(clean).every((glyph) => NEONHAIN_ROOM_ALPHABET.includes(glyph))
    ? clean
    : null;
}

export const neonhainPoseSchema = z
  .object({
    x: z.number().finite().min(-1500).max(1500),
    z: z.number().finite().min(-1500).max(1500),
    heading: z.number().finite().min(-Math.PI).max(Math.PI),
    mode: z.enum(["car", "foot"]),
    sequence: z.number().int().min(0).max(2_000_000_000),
  })
  .strict();

export type NeonhainPose = z.infer<typeof neonhainPoseSchema>;
export const neonhainPeerSchema = neonhainPoseSchema
  .extend({
    slot: z.number().int().min(1).max(NEONHAIN_ROOM_CAPACITY),
  })
  .strict();

export const neonhainSnapshotSchema = z
  .object({
    peers: z.array(neonhainPeerSchema).max(NEONHAIN_ROOM_CAPACITY - 1),
    version: z.number().int().min(0),
  })
  .strict()
  .refine(({ peers }) => new Set(peers.map(({ slot }) => slot)).size === peers.length);

export function readFramePose(
  event: MessageEvent,
  expectedSource: WindowProxy | null,
  expectedChannel: string,
) {
  if (!expectedSource || event.source !== expectedSource || event.origin !== "null") return null;
  const message = z
    .object({
      type: z.literal("neonhain:pose:v1"),
      channel: z.literal(expectedChannel),
      pose: neonhainPoseSchema,
    })
    .strict()
    .safeParse(event.data);
  return message.success ? message.data.pose : null;
}

export function interpolateNeonhainPose(
  previous: NeonhainPose,
  next: NeonhainPose,
  progress: number,
) {
  if (next.sequence <= previous.sequence) return previous;
  const amount = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const circle = Math.PI * 2;
  const delta = ((next.heading - previous.heading + 3 * Math.PI) % circle) - Math.PI;
  const angle = previous.heading + delta * amount;
  return {
    ...next,
    x: previous.x + (next.x - previous.x) * amount,
    z: previous.z + (next.z - previous.z) * amount,
    heading: ((angle + 3 * Math.PI) % circle) - Math.PI,
  };
}
