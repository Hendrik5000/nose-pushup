import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type DartsXpClaimResult =
  | { status: "awarded"; xpAwarded: 20; xpTotal: number }
  | { status: "cooldown" | "unavailable"; xpAwarded: 0 };

export const claimDartsMatchXp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<DartsXpClaimResult> => {
    if (context.claims.is_anonymous === true) {
      throw new Error("Dart XP requires an authenticated admin account");
    }

    const { data, error } = await context.supabase.rpc(
      "claim_darts_match_xp" as never,
      {} as never,
    );
    if (error) {
      if (error.code === "PGRST202" || error.code === "42883") {
        return { status: "unavailable", xpAwarded: 0 };
      }
      throw new Error("Dart XP claim unavailable");
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("Invalid Dart XP claim response");
    }
    const result = data as Record<string, unknown>;
    if (
      result.status === "awarded" &&
      result.xp_awarded === 20 &&
      typeof result.xp_total === "number" &&
      Number.isSafeInteger(result.xp_total)
    ) {
      return { status: "awarded", xpAwarded: 20, xpTotal: result.xp_total };
    }
    if (result.status === "cooldown" && result.xp_awarded === 0) {
      return { status: "cooldown", xpAwarded: 0 };
    }
    throw new Error("Invalid Dart XP claim response");
  });
