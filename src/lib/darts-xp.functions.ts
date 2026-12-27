import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Keep the old authenticated endpoint fail-closed for stale clients. A locally
// reported win is not independently verifiable; never call the reward RPC here.
export const claimDartsMatchXp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<never> => {
    throw new Error("Dart XP rewards are temporarily unavailable");
  });
