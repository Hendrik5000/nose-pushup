import { getRequest } from "@tanstack/react-start/server";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { projectSnapshot } from "./studio-project.server";

export const readProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => projectSnapshot(context.userId));

export const studioMail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: null | { id: number; reply: string; approved: true }) => data)
  .handler(async ({ context, data }) => {
    const { ownerMail } = await import("./studio-mail.server");
    try {
      return await ownerMail(context.userId, data, getRequest());
    } catch {
      throw new Error("Postfach nicht verfügbar oder Eingabe abgelehnt.");
    }
  });
