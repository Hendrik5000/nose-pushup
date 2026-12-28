import {
  createChatService,
  type ChatStore,
  type Member,
  type MemberRow,
  type MessageRow,
} from "./leitstelle-chat-core.ts";
import type { ChatServerService } from "./leitstelle-chat-adapter.server.ts";

/** Calls `public.leitstelle_chat_store`; must throw when the call fails. */
export type ChatStoreCall = (op: string, args: Record<string, unknown>) => Promise<unknown>;

export function cloudChatStore(call: ChatStoreCall): ChatStore {
  async function rows<T>(op: string, args: Record<string, unknown> = {}): Promise<T[]> {
    const result = await call(op, args);
    if (!Array.isArray(result)) throw new Error("Unexpected chat storage response");
    return result as T[];
  }
  const first = async <T>(op: string, args: Record<string, unknown>) =>
    (await rows<T>(op, args))[0] ?? null;
  return {
    accountMember: (subject) => first<Member>("member", { subject }),
    codeMember: (digest) => first<Member>("member", { digest }),
    activeMember: (member) => first<Member>("member", { member }),
    addAccount: async (member, label, subject) =>
      !!(await first("add_member", { member, label, subject })),
    addCode: async (member, label, digest) =>
      !!(await first("add_member", { member, label, digest })),
    deactivate: async (member) => !!(await first("deactivate", { member })),
    listMembers: () => rows<MemberRow>("list_members"),
    messages: (member, after, limit) => rows<MessageRow>("messages", { member, after, limit }),
    hasMessage: async (seq) => !!(await first("has_message", { seq })),
    countSend: async (member, minute) => {
      const counted = await first<{ n: number }>("count_send", { member, minute });
      if (!counted) throw new Error("Chat rate limit unavailable");
      return counted.n;
    },
    addMessage: (member, input, created) =>
      first<MessageRow>("add_message", {
        member,
        client_id: input.clientId,
        body: input.text,
        reply_to: input.replyTo,
        created,
      }),
    findMessage: (member, clientId) =>
      first<MessageRow>("find_message", { member, client_id: clientId }),
  };
}

async function supabaseStoreCall(op: string, args: Record<string, unknown>): Promise<unknown> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // The generated types do not know this server-only function.
  const rpc = supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (
    name: string,
    params: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { code?: string } | null }>;
  const { data, error } = await rpc("leitstelle_chat_store", { p_op: op, p_args: args });
  if (error) throw new Error(`Chat storage failed (${error.code ?? "unknown"})`);
  return data;
}

/** Fails closed: without the migration or the server key every request answers 503. */
export async function withCloudChat<T>(
  ownerId: string,
  work: (service: ChatServerService) => Promise<T>,
  call: ChatStoreCall = supabaseStoreCall,
): Promise<T | { ok: false; status: 503 }> {
  try {
    const ready = await call("ready", {});
    if (!Array.isArray(ready) || ready.length !== 0) return { ok: false, status: 503 };
    return await work(createChatService(cloudChatStore(call), ownerId));
  } catch {
    return { ok: false, status: 503 };
  }
}
