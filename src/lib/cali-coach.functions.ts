import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { createCoachChatGate, isVerifiedCoachAccount } from "./coach-safety";
import { buildPlateauPrompt, validatePlateauInput } from "./cali-coach-safety";

const paidPlateauGate = createCoachChatGate();
const MODEL = "openai/gpt-6-astra";

export type PlateauAdvice = {
  advice: string;
  cached: boolean;
};

/**
 * Konkrete Handlungsempfehlung bei Plateau eines Cali-Skills.
 * Ergebnis wird in coach_advice gecacht (1x pro Skill pro Woche).
 */
export const getPlateauAdvice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validatePlateauInput)
  .handler(async ({ data, context }): Promise<PlateauAdvice> => {
    const { supabase, userId } = context;
    if (!isVerifiedCoachAccount(context.claims, userId))
      throw new Error("Coach-Beratung ist nur mit einem angemeldeten Konto verfügbar.");
    const release = paidPlateauGate.acquire(userId);
    try {
      const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();

      // Cache: gab es fuer diesen Skill schon einen Rat diese Woche?
      const { data: existing } = await supabase
        .from("coach_advice")
        .select("advice")
        .eq("user_id", userId)
        .gte("created_at", weekAgo)
        .contains("plan", { plateau_skill: data.skillId })
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (existing?.advice) return { advice: existing.advice, cached: true };

      const fallback = `Plateau bei ${data.skillName}: Lege bei Bedarf eine Erholungspause ein, nutze eine leichtere Progressionsstufe und konzentriere dich auf saubere Technik. Steigere die Belastung erst, wenn du dich erholt fühlst. Bei anhaltenden Schmerzen lass dich fachkundig beraten.`;

      let advice = fallback;
      const key = process.env["LOVABLE_API_KEY"];
      if (key) {
        try {
          const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "Lovable-API-Key": key,
              "X-Lovable-AIG-SDK": "fetch",
            },
            redirect: "error",
            signal: AbortSignal.timeout(30_000),
            body: JSON.stringify({
              model: MODEL,
              store: false,
              reasoning: { effort: "low" },
              ...buildPlateauPrompt(data),
            }),
          });
          if (res.ok) {
            const json = (await res.json()) as {
              output?: Array<{
                type?: string;
                content?: Array<{ type?: string; text?: string }>;
              }>;
            };
            const text = json.output
              ?.find((o) => o.type === "message")
              ?.content?.find((c) => c.type === "output_text")
              ?.text?.trim();
            if (text) advice = text.slice(0, 600);
          } else {
            await res.body?.cancel().catch(() => undefined);
          }
        } catch {
          /* Fallback bleibt */
        }
      }

      await supabase.from("coach_advice").insert({
        user_id: userId,
        advice,
        plan: {
          plateau_skill: data.skillId,
          recent_best: data.recentBest,
          previous_best: data.previousBest,
        },
        model: MODEL,
      });

      return { advice, cached: false };
    } finally {
      release();
    }
  });
