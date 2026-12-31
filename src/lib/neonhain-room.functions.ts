import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ALO_PUBLIC_BACKEND } from "@/integrations/supabase/publicBackendConfig";
import { neonhainRoomRetrySchema, neonhainRoomSchema } from "./neonhain-room-api";
import { neonhainPreviewAllowed, neonhainProductionAllowed } from "./neonhain-room-preview";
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

/** Staging or explicitly flagged pilot only; real production RPC also checks its DB gate. */
export const neonhainRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value) => request.parse(value))
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (
      context.claims.is_anonymous !== false ||
      context.userId !== data.expected_owner ||
      !(
        neonhainPreviewAllowed(
          ALO_PUBLIC_BACKEND,
          process.env.NEONHAIN_MULTIPLAYER_STAGING_URL,
          process.env.NEONHAIN_MULTIPLAYER_PREVIEW,
          import.meta.env.PROD || process.env.NODE_ENV === "production",
        ) ||
        neonhainProductionAllowed(
          ALO_PUBLIC_BACKEND,
          process.env.NEONHAIN_MULTIPLAYER_ENABLED,
          import.meta.env.PROD,
        )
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

/** Per-account pilot availability; never queries a room or returns IDs or configuration. */
export const neonhainPilotAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value) => z.object({ expected_owner }).strict().parse(value))
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (
      context.claims.is_anonymous !== false ||
      context.userId !== data.expected_owner ||
      !neonhainProductionAllowed(
        ALO_PUBLIC_BACKEND,
        process.env.NEONHAIN_MULTIPLAYER_ENABLED,
        import.meta.env.PROD,
      )
    ) {
      return false;
    }
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as (
      name: "neonhain_room_v2",
      args: { p_operation: { action: "status"; expected_owner: string } },
    ) => PromiseLike<{ data: unknown; error: unknown }>;
    const result = await rpc("neonhain_room_v2", {
      p_operation: { action: "status", expected_owner: context.userId },
    });
    return !result.error && result.data === true;
  });
