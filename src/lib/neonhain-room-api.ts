import { z } from "zod";
import {
  neonhainSnapshotSchema,
  parseNeonhainRoomCode,
  type NeonhainPose,
} from "./neonhain-room-protocol";

const uuid = z.string().uuid();
export const neonhainRoomSchema = z
  .object({
    id: uuid,
    lease: uuid,
    code: z
      .string()
      .refine((value) => parseNeonhainRoomCode(value) === value)
      .optional(),
    slot: z.number().int().min(1).max(4),
  })
  .strict();
export const neonhainRoomRetrySchema = z
  .object({ retry_after_ms: z.number().int().min(250).max(1000) })
  .strict();
export type NeonhainRoom = z.infer<typeof neonhainRoomSchema>;
export type NeonhainSnapshot = z.infer<typeof neonhainSnapshotSchema>;
export type NeonhainRoomOperation =
  | { action: "create" }
  | { action: "join"; code: string }
  | { action: "sync"; room: string; lease: string; pose?: NeonhainPose }
  | { action: "leave"; room: string; lease: string };
export type NeonhainRoomRequest = (
  operation: NeonhainRoomOperation & { expected_owner: string },
) => Promise<unknown>;

export class NeonhainRoomUnavailable extends Error {
  constructor() {
    super("Der Raum wurde geschlossen, ist abgelaufen oder du bist bereits in einem anderen Raum.");
  }
}

export class NeonhainRoomRetry extends Error {
  readonly retryAfterMs: number;
  constructor(retryAfterMs: number) {
    super("Bitte warte einen Moment.");
    this.retryAfterMs = retryAfterMs;
  }
}

/** Only an explicit, current account may create, join or sync a room. No token is persisted. */
export function createNeonhainRoomApi(
  request: NeonhainRoomRequest,
  owner: string,
  current: () => boolean,
) {
  async function send(operation: NeonhainRoomOperation) {
    if (!current()) throw new NeonhainRoomUnavailable();
    const result = await request({ ...operation, expected_owner: owner });
    if (!current()) throw new NeonhainRoomUnavailable();
    if (result === null) throw new NeonhainRoomUnavailable();
    const retry = neonhainRoomRetrySchema.safeParse(result);
    if (retry.success) throw new NeonhainRoomRetry(retry.data.retry_after_ms);
    return result;
  }
  return {
    async create() {
      const room = neonhainRoomSchema.parse(await send({ action: "create" }));
      if (!room.code) throw new Error("Der Raumcode fehlt.");
      return room;
    },
    async join(rawCode: string) {
      const code = parseNeonhainRoomCode(rawCode);
      if (!code) throw new Error("Gib den achtstelligen Raumcode ein.");
      return neonhainRoomSchema.omit({ code: true }).parse(await send({ action: "join", code }));
    },
    async sync(room: NeonhainRoom, pose?: NeonhainPose) {
      return neonhainSnapshotSchema.parse(
        await send({ action: "sync", room: room.id, lease: room.lease, ...(pose ? { pose } : {}) }),
      );
    },
    async leave(room: NeonhainRoom) {
      z.literal(true).parse(await send({ action: "leave", room: room.id, lease: room.lease }));
    },
  };
}

export type NeonhainRoomApi = ReturnType<typeof createNeonhainRoomApi>;
