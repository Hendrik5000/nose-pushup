import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ADMIN_ROLE_MANAGER_USER_ID } from "@/lib/admin-policy";
import { localIsolatedChatConfig } from "@/lib/leitstelle-chat-adapter.server";
import { accountChat, parseChatAction } from "@/lib/leitstelle-chat-transport.server";

export const leitstelleAccountChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => {
    const action = parseChatAction(input);
    if (!action) throw new Error("Ungültige Chat-Aktion");
    return action;
  })
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    return accountChat(
      localIsolatedChatConfig(),
      ADMIN_ROLE_MANAGER_USER_ID,
      { userId: context.userId, isAnonymous: context.claims.is_anonymous !== false },
      data,
    );
  });

// Do not render a dead production chat entry. Availability is checked without reading any messages.
export const getLeitstelleChatAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (context.claims.is_anonymous !== false) return { available: false };
    const { withIsolatedChat } = await import("@/lib/leitstelle-chat-adapter.server");
    const result = await withIsolatedChat(
      localIsolatedChatConfig(),
      ADMIN_ROLE_MANAGER_USER_ID,
      async () => ({ available: true as const }),
    );
    return { available: "available" in result && result.available === true };
  });
