import { createClient } from "@supabase/supabase-js";
import { ALO_PUBLIC_BACKEND } from "@/integrations/supabase/publicBackendConfig";
import { nativeMiraWith } from "./native-mira-transport";
import { checkUserRateLimit } from "./mira-rate-limit.server";
import { buildMiraSystemPrompt, prepareMiraProviderMessages } from "./mira-response-policy";
import { runGeminiChat } from "./gemini.server";
import { readMiraAccountKeyForRequest } from "./mira-account-keys.server";
import type { MiraAttachment } from "./mira-attachments";
import { nativeMiraReplyStyle, type NativeMiraReplyStyleStatus } from "./native-mira-reply-style";

export async function nativeMira(request: Request) {
  let loadReply:
    | ((owner: string) => Promise<{ status: NativeMiraReplyStyleStatus; instruction: string }>)
    | null = null;
  return nativeMiraWith(request, {
    async verify(token) {
      const url = ALO_PUBLIC_BACKEND.url;
      const key = ALO_PUBLIC_BACKEND.key;
      if (ALO_PUBLIC_BACKEND.backend !== "supabase" || !url || !key?.startsWith("sb_publishable_"))
        return null;
      const supabase = createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          fetch: (input, init) => {
            const headers = new Headers(input instanceof Request ? input.headers : undefined);
            new Headers(init?.headers).forEach((value, k) => headers.set(k, value));
            if (headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
            headers.set("apikey", key);
            return fetch(input, { ...init, headers });
          },
          headers: { Authorization: `Bearer ${token}` },
        },
      });
      const { data, error } = await supabase.auth.getClaims(token);
      if (error || !data?.claims?.sub) return null;
      const verifiedOwner = data.claims.sub;
      loadReply = async (owner) => {
        if (owner !== verifiedOwner) return { status: "unavailable", instruction: "" };
        return nativeMiraReplyStyle(owner, (id) =>
          supabase
            .from("alo_account_preferences")
            .select("user_id,key,value")
            .eq("user_id", id)
            .eq("key", "mira-reply")
            .maybeSingle(),
        );
      };
      return { userId: verifiedOwner, claims: data.claims };
    },
    checkRate: checkUserRateLimit,
    async run(input, owner, sessionId) {
      const apiKey = await readMiraAccountKeyForRequest(owner, sessionId, "google");
      const style = loadReply
        ? await loadReply(owner)
        : { status: "unavailable" as const, instruction: "" };
      const base = buildMiraSystemPrompt(new Date());
      const result = await runGeminiChat({
        apiKey,
        messages: prepareMiraProviderMessages<MiraAttachment>(input.messages, "", []),
        systemInstruction: style.instruction ? base + "\n\n" + style.instruction : base,
        task: "general",
        requestedModel: "gemini-3.1-flash-lite",
      });
      return { ...result, replyStyle: style.status };
    },
  });
}
