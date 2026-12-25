import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseTikTokLink } from "./link-embeds";
import { resolveTikTokPostId } from "./tiktok-preview.server";

const recent = new Map<string, { started: number; count: number }>();

function permit(userId: string) {
  const now = Date.now();
  for (const [id, state] of recent) {
    if (now - state.started >= 60_000) recent.delete(id);
  }
  const state = recent.get(userId);
  if (state) {
    if (state.count >= 8) return false;
    state.count++;
    return true;
  }
  if (recent.size >= 1000) return false;
  recent.set(userId, { started: now, count: 1 });
  return true;
}

export const resolveNexusTikTok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const raw = (input as { url?: unknown } | null)?.url;
    const link = typeof raw === "string" ? parseTikTokLink(raw) : null;
    if (!link || link.videoId) throw new Error("Ungültiger TikTok-Kurzlink");
    return { url: link.url };
  })
  .handler(async ({ data, context }) => {
    if (!permit(context.userId)) return { videoId: null };
    return { videoId: await resolveTikTokPostId(data.url) };
  });
