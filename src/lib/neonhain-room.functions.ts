import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ALO_PUBLIC_BACKEND } from "@/integrations/supabase/publicBackendConfig";
import { neonhainRoomRetrySchema, neonhainRoomSchema } from "./neonhain-room-api";
import { neonhainPreviewAllowed } from "./neonhain-room-preview";
import {
  neonhainPoseSchema,
  neonhainSnapshotSchema,
  parseNeonhainRoomCode,
} from "./neonhain-room-protocol";

const uuid = z.string().uuid();
const expected_owner = uuid;
const membership = { expected_owner, room: uuid, lease: uuid };
const request = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), expected_owner }).strict(),
  z
    .object({
      action: z.literal("join"),
      expected_owner,
      code: z.string().refine((value) => parseNeonhainRoomCode(value) === value),
    })
    .strict(),
  z
    .object({ action: z.literal("sync"), ...membership, pose: neonhainPoseSchema.optional() })
    .strict(),
  z.object({ action: z.literal("leave"), ...membership }).strict(),
]);

/** This preview is not an activated production feature. */
export const neonhainRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value) => request.parse(value))
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (
      context.claims.is_anonymous !== false ||
      context.userId !== data.expected_owner ||
      !neonhainPreviewAllowed(
        ALO_PUBLIC_BACKEND,
        process.env.NEONHAIN_MULTIPLAYER_STAGING_URL,
        process.env.NEONHAIN_MULTIPLAYER_PREVIEW,
        import.meta.env.PROD || process.env.NODE_ENV === "production",
      )
    ) {
      throw new Error("Neonhain-Multiplayer ist für diese Umgebung nicht freigegeben.");
    }
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as (
      name: "neonhain_room_v2",
      args: { p_operation: typeof data },
    ) => PromiseLike<{ data: unknown; error: unknown }>;
    const result = await rpc("neonhain_room_v2", { p_operation: data });
    if (result.error) throw new Error("Neonhain-Raumdienst nicht erreichbar.");
    if (result.data === null) return null;
    const retry = neonhainRoomRetrySchema.safeParse(result.data);
    if (retry.success) return retry.data;
    switch (data.action) {
      case "create":
        return neonhainRoomSchema.parse(result.data);
      case "join":
        return neonhainRoomSchema.omit({ code: true }).parse(result.data);
      case "sync":
        return neonhainSnapshotSchema.parse(result.data);
      case "leave":
        return z.literal(true).parse(result.data);
    }
  });
