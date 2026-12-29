import { safeRunwareMediaUrl } from "./runware-client";
import { loadSessions, type AiSession } from "./super-ai-tools";

export type MiraPicture = { url: string; prompt: string; chatId: string; at: string };

/** Pictures from all saved chats, newest first. The links are made by the provider and expire. */
export function miraPictures(sessions: readonly AiSession[] = loadSessions()): MiraPicture[] {
  const seen = new Set<string>();
  return [...sessions]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .flatMap((session) =>
      session.messages
        .map((message, index) => {
          const url =
            message.media?.kind === "image" ? safeRunwareMediaUrl(message.media.url) : null;
          if (!url || seen.has(url)) return null;
          seen.add(url);
          const asked = session.messages
            .slice(0, index)
            .reverse()
            .find(({ role }) => role === "user");
          return {
            url,
            prompt: asked?.content.trim() || session.title,
            chatId: session.id,
            at: session.updatedAt,
          };
        })
        .filter((picture) => picture !== null)
        .reverse(),
    );
}
