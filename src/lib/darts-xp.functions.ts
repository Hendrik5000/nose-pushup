import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type DartsXpClaimResult =
  { status: "awarded"; xpAwarded: 20 } | { status: "cooldown"; xpAwarded: 0 };

function isAnonymousClaim(value: unknown): boolean {
  return value === true || value === "true";
}

export const claimDartsMatchXp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<DartsXpClaimResult> => {
    if (isAnonymousClaim(context.claims.is_anonymous)) {
      throw new Error("Not authorized");
    }

    const { data: isAdmin, error: roleError } = await context.supabase.rpc(
      "has_global_role" as never,
      { p_role_name: "admin" } as never,
    );
    if (roleError || isAdmin !== true) throw new Error("Not authorized");

    const { data, error } = await context.supabase.rpc(
      "claim_darts_match_xp" as never,
      {} as never,
    );
    if (error || !data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("Dart XP claim failed");
    }

    const result = data as { status?: unknown; xp_awarded?: unknown };
    if (result.status === "awarded" && result.xp_awarded === 20) {
      return { status: "awarded", xpAwarded: 20 };
    }
    if (result.status === "cooldown" && result.xp_awarded === 0) {
      return { status: "cooldown", xpAwarded: 0 };
    }
    throw new Error("Dart XP claim failed");
  });
