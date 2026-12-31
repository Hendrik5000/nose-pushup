import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { fetchBrowserAgentPage } from "./browser-agent.server";
import {
  workspaceDocument,
  workspaceUrl,
  type WorkspaceDocument,
} from "./mira-agent/browser-policy";

const request = z
  .object({ url: z.string().min(4).max(2000), expectedUserId: z.string().min(1).max(128) })
  .strict();

const reads = new Map<string, number[]>();
function takeRead(userId: string, now = Date.now()) {
  const window = 60_000;
  const recent = (reads.get(userId) ?? []).filter((time) => now - time < window);
  if (recent.length >= 12) throw new Error("Kurz warten: Browser-Limit pro Minute erreicht.");
  reads.set(userId, [...recent, now]);
  if (reads.size > 5000)
    for (const [user, times] of reads)
      if (times.every((time) => now - time >= window)) reads.delete(user);
}

export const fetchMiraWorkspacePage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => request.parse(value))
  .handler(async ({ data, context }): Promise<WorkspaceDocument> => {
    setResponseHeader("Cache-Control", "no-store");
    setResponseHeader("X-Content-Type-Options", "nosniff");
    if (context.userId !== data.expectedUserId || context.claims.is_anonymous === true)
      throw new Error("Der Browser braucht das aktive Alo-Konto.");
    const url = workspaceUrl(data.url);
    if (!url) throw new Error("Diese Adresse ist nicht für Miras Browser freigegeben.");
    takeRead(context.userId);
    // No third-party reader fallback, no forms or executable HTML returned.
    return workspaceDocument(await fetchBrowserAgentPage(url), url);
  });
