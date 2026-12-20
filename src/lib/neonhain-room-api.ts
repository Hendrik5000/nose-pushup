import { z } from "zod";
import {
  neonhainSnapshotSchema,
  parseNeonhainRoomCode,
  type NeonhainPose,
} from "./neonhain-room-protocol";

export const neonhainRoomSchema = z
  .object({
    id: z.string().uuid(),
    code: z
      .string()
      .refine((value) => parseNeonhainRoomCode(value) === value)
      .optional(),
    slot: z.number().int().min(1).max(4),
  })
  .strict();

export type NeonhainRoom = z.infer<typeof neonhainRoomSchema>;
export type NeonhainSnapshot = z.infer<typeof neonhainSnapshotSchema>;
export type NeonhainRoomOperation =
  | { action: "create" }
  | { action: "join"; code: string }
  | { action: "sync"; room: string; pose?: NeonhainPose }
  | { action: "leave"; room: string };
export type NeonhainRoomRequest = (operation: NeonhainRoomOperation) => Promise<unknown>;

export class NeonhainRoomUnavailable extends Error {
  constructor() {
    super("Der Raum wurde geschlossen oder ist abgelaufen.");
  }
}

export function createNeonhainRoomApi(request: NeonhainRoomRequest) {
  return {
    async create() {
      const room = neonhainRoomSchema.parse(await request({ action: "create" }));
      if (!room.code) throw new Error("Der Raumcode fehlt.");
      return room;
    },
    async join(rawCode: string) {
      const code = parseNeonhainRoomCode(rawCode);
      if (!code) throw new Error("Gib den achtstelligen Raumcode ein.");
      const result = await request({ action: "join", code });
      if (!result) throw new NeonhainRoomUnavailable();
      return neonhainRoomSchema.omit({ code: true }).parse(result);
    },
    async sync(room: string, pose?: NeonhainPose) {
      const result = await request({ action: "sync", room, ...(pose ? { pose } : {}) });
      if (!result) throw new NeonhainRoomUnavailable();
      return neonhainSnapshotSchema.parse(result);
    },
    async leave(room: string) {
      await request({ action: "leave", room });
    },
  };
}

export type NeonhainRoomApi = ReturnType<typeof createNeonhainRoomApi>;
