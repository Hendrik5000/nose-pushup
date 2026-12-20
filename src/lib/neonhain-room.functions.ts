import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { neonhainRoomSchema } from "./neonhain-room-api";
import {
  neonhainPoseSchema,
  neonhainSnapshotSchema,
  parseNeonhainRoomCode,
} from "./neonhain-room-protocol";

const room = z.string().uuid();
const request = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create") }).strict(),
  z
    .object({
      action: z.literal("join"),
      code: z.string().refine((value) => parseNeonhainRoomCode(value) === value),
    })
    .strict(),
  z.object({ action: z.literal("sync"), room, pose: neonhainPoseSchema.optional() }).strict(),
  z.object({ action: z.literal("leave"), room }).strict(),
]);

function enabledPreview(configuredUrl: string | undefined, stagingUrl: string | undefined) {
  try {
    if (!configuredUrl || !stagingUrl) return false;
    const configured = new URL(configuredUrl);
    const staging = new URL(stagingUrl);
    // This functional branch must not invoke even an installed RPC on Alo prod.
    return (
      configured.origin === staging.origin &&
      !configured.hostname.includes("dbnlybjlswuvxrccgqah") &&
      (configured.protocol === "https:" || ["localhost", "127.0.0.1"].includes(configured.hostname))
    );
  } catch {
    return false;
  }
}

export const neonhainRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value) => request.parse(value))
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (
      context.claims.is_anonymous !== false ||
      process.env.NEONHAIN_MULTIPLAYER_PREVIEW !== "true" ||
      !enabledPreview(
        import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL,
        process.env.NEONHAIN_MULTIPLAYER_STAGING_URL,
      )
    ) {
      throw new Error("Neonhain-Multiplayer ist für diese Umgebung nicht freigegeben.");
    }
    // Generated database types stay on production schema until the staging RPC is reviewed.
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as (
      name: "neonhain_room",
      args: { p_operation: typeof data },
    ) => PromiseLike<{ data: unknown; error: unknown }>;
    const result = await rpc("neonhain_room", { p_operation: data });
    if (result.error) throw new Error("Neonhain-Raumdienst nicht erreichbar.");
    if (result.data === null) return null;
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
