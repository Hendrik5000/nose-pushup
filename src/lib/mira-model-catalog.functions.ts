import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMiraAccountIdentity } from "./mira-account-identity";
import { readMiraCatalogRequest } from "./mira-model-catalog";

export const refreshMyMiraModelCatalog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(readMiraCatalogRequest)
  .handler(async ({ context, data }) => {
    const sessionId = assertMiraAccountIdentity(
      data.expectedUserId,
      context.userId,
      context.claims,
    );
    const { inspectMiraModelCatalog } = await import("./mira-model-catalog.server");
    try {
      let key: string;
      if (data.credential.source === "account") {
        if (data.provider !== "google" && data.provider !== "openrouter")
          throw new Error("Nicht freigegeben.");
        const { readMiraAccountKeyForRequest } = await import("./mira-account-keys.server");
        key = await readMiraAccountKeyForRequest(context.userId, sessionId, data.provider);
      } else {
        key = data.credential.key;
      }
      return await inspectMiraModelCatalog(data.provider, key);
    } catch {
      return { status: "unavailable" } as const;
    }
  });
