import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { withLeitstelleAdmin } from "@/lib/admin-leitstelle-policy";
import document from "../../private-admin-preview/leitstelle.html?raw";

export const getAdminLeitstelleDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    setResponseHeader("X-Content-Type-Options", "nosniff");
    return withLeitstelleAdmin(
      context.userId,
      context.claims.is_anonymous,
      async () =>
        context.supabase.rpc("has_global_role" as never, { p_role_name: "admin" } as never),
      () => document,
    );
  });
