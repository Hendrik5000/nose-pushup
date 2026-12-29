import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseTikTokLink } from "./link-embeds";
import { parseExternalVideo } from "./nexus-video-embeds";
import { readNexusVideoPreview, type NexusVideoPreview } from "./nexus-video-preview.server";

const PER_MINUTE = 40;
const KEPT = 60;
const KEEP_MS = 60 * 60_000;
const recent = new Map<string, { started: number; count: number }>();
const kept = new Map<string, { at: number; preview: NexusVideoPreview }>();

function permit(userId: string) {
  const now = Date.now();
  for (const [id, state] of recent) {
    if (now - state.started >= 60_000) recent.delete(id);
  }
  const state = recent.get(userId);
  if (state) {
    if (state.count >= PER_MINUTE) return false;
    state.count++;
    return true;
  }
  if (recent.size >= 1000) return false;
  recent.set(userId, { started: now, count: 1 });
  return true;
}

/** What a shared public video looks like, asked by the server and not by the reader's browser. */
export const loadNexusVideoPreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const raw = (input as { url?: unknown } | null)?.url;
    const url =
      typeof raw === "string" ? (parseTikTokLink(raw) ?? parseExternalVideo(raw))?.url : null;
    if (!url) throw new Error("Ungültiger Videolink");
    return { url };
  })
  .handler(async ({ data, context }): Promise<NexusVideoPreview | null> => {
    const known = kept.get(data.url);
    if (known && Date.now() - known.at < KEEP_MS) return known.preview;
    if (!permit(context.userId)) return null;
    const preview = await readNexusVideoPreview(data.url);
    // A video without a cover may only have been unlucky; ask again next time.
    if (preview?.poster) {
      kept.delete(data.url);
      kept.set(data.url, { at: Date.now(), preview });
      if (kept.size > KEPT) kept.delete(kept.keys().next().value!);
    }
    return preview;
  });
