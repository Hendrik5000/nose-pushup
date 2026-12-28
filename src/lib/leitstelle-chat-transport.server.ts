import {
  withIsolatedChat,
  type IsolatedChatConfig,
  type ChatServerService,
} from "./leitstelle-chat-adapter.server.ts";
import { withCloudChat } from "./leitstelle-chat-cloud.server.ts";
import type { VerifiedAccount } from "./leitstelle-chat-core.ts";

type AccountReply =
  | Awaited<ReturnType<ChatServerService["accountRead"]>>
  | Awaited<ReturnType<ChatServerService["accountSend"]>>
  | Awaited<ReturnType<ChatServerService["grantAccount"]>>
  | Awaited<ReturnType<ChatServerService["grantCode"]>>
  | Awaited<ReturnType<ChatServerService["revoke"]>>
  | Awaited<ReturnType<ChatServerService["listMembers"]>>;
type ChatRunner = <T>(
  work: (service: ChatServerService) => Promise<T>,
) => Promise<T | { ok: false; status: 503 }>;
/** The local test mode keeps its own SQLite file; otherwise the app database is used. */
export function leitstelleChatRunner(config: IsolatedChatConfig, ownerId: string): ChatRunner {
  return config.mode === undefined
    ? (work) => withCloudChat(ownerId, work)
    : (work) => withIsolatedChat(config, ownerId, work);
}
export type ChatAction =
  | { action: "read"; after: number | null }
  | { action: "send"; clientId: string; text: string; replyTo: number | null }
  | { action: "members" }
  | { action: "grantAccount"; subject: string; label: string; approved: true }
  | { action: "grantCode"; label: string; approved: true }
  | { action: "revoke"; member: string; approved: true };

function keys(value: Record<string, unknown>, expected: string[]) {
  return Object.keys(value).sort().join(",") === expected.sort().join(",");
}
const cursor = (value: unknown): value is number | null =>
  value === null || (typeof value === "number" && Number.isSafeInteger(value) && value >= 0);
export function parseChatAction(input: unknown): ChatAction | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const value = input as Record<string, unknown>;
  switch (value.action) {
    case "read":
      return keys(value, ["action", "after"]) && cursor(value.after)
        ? { action: "read", after: value.after }
        : null;
    case "send":
      return keys(value, ["action", "clientId", "text", "replyTo"]) &&
        typeof value.clientId === "string" &&
        typeof value.text === "string" &&
        cursor(value.replyTo)
        ? { action: "send", clientId: value.clientId, text: value.text, replyTo: value.replyTo }
        : null;
    case "members":
      return keys(value, ["action"]) ? { action: "members" } : null;
    case "grantAccount":
      return keys(value, ["action", "subject", "label", "approved"]) &&
        typeof value.subject === "string" &&
        typeof value.label === "string" &&
        value.approved === true
        ? { action: "grantAccount", subject: value.subject, label: value.label, approved: true }
        : null;
    case "grantCode":
      return keys(value, ["action", "label", "approved"]) &&
        typeof value.label === "string" &&
        value.approved === true
        ? { action: "grantCode", label: value.label, approved: true }
        : null;
    case "revoke":
      return keys(value, ["action", "member", "approved"]) &&
        typeof value.member === "string" &&
        value.approved === true
        ? { action: "revoke", member: value.member, approved: true }
        : null;
    default:
      return null;
  }
}
type AccountResult = AccountReply | { ok: false; status: 503 };
async function executeAccountAction(
  service: ChatServerService,
  verified: VerifiedAccount,
  action: ChatAction,
): Promise<AccountReply> {
  switch (action.action) {
    case "read":
      return service.accountRead(verified, action.after);
    case "send":
      return service.accountSend(verified, {
        clientId: action.clientId,
        text: action.text,
        replyTo: action.replyTo,
      });
    case "members":
      return service.listMembers(verified);
    case "grantAccount":
      return service.grantAccount(verified, action.subject, action.label, action.approved);
    case "grantCode":
      return service.grantCode(verified, action.label, action.approved);
    case "revoke":
      return service.revoke(verified, action.member, action.approved);
  }
}
export async function accountChat(
  config: IsolatedChatConfig,
  ownerId: string,
  verified: VerifiedAccount,
  input: unknown,
): Promise<AccountResult> {
  const action = parseChatAction(input);
  if (!action) return { ok: false, status: 400 };
  if (verified.isAnonymous !== false) return { ok: false, status: 403 };
  // Retain the concrete existing server contract and SQLite-only deployment gate.
  return withIsolatedChat<AccountReply>(config, ownerId, (service) =>
    executeAccountAction(service, verified, action),
  );
}

// The runner is supplied by trusted server/test code, never by request data.
export async function accountChatWith(
  run: ChatRunner,
  verified: VerifiedAccount,
  input: unknown,
): Promise<AccountResult> {
  const action = parseChatAction(input);
  if (!action) return { ok: false, status: 400 };
  if (verified.isAnonymous !== false) return { ok: false, status: 403 };
  return run<AccountReply>((service) => executeAccountAction(service, verified, action));
}
function response(status: number, body: object) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}
const rejected = (status: number) =>
  response(status, { error: "Leitstellen-Chat nicht verfügbar oder Eingabe abgelehnt." });
export async function handleLeitstelleAgent(
  request: Request,
  config: IsolatedChatConfig,
  ownerId: string,
) {
  return handleLeitstelleAgentWith(request, (work) => withIsolatedChat(config, ownerId, work));
}

// Same route validation for every storage implementation.
export async function handleLeitstelleAgentWith(request: Request, run: ChatRunner) {
  if (request.method !== "GET" && request.method !== "POST") return rejected(405);
  if (request.headers.has("origin") || request.headers.has("cookie")) return rejected(403);
  const code = request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  if (!code) return rejected(401);
  try {
    if (request.method === "GET") {
      const params = new URL(request.url).searchParams;
      if (params.has("status")) {
        if ([...params.keys()].length !== 1 || params.get("status") !== "1") return rejected(400);
        const result = await run((service) => service.agentStatus(code));
        return result.ok ? response(200, { identity: result.identity }) : rejected(result.status);
      }
      if ([...params.keys()].some((k) => k !== "after") || params.getAll("after").length > 1)
        return rejected(400);
      const raw = params.get("after");
      if (raw !== null && (!/^\d{1,16}$/.test(raw) || !Number.isSafeInteger(Number(raw))))
        return rejected(400);
      const result = await run((service) =>
        service.agentRead(code, raw === null ? null : Number(raw)),
      );
      return result.ok
        ? response(200, {
            messages: result.messages,
            cursor: result.cursor,
            hasMore: result.hasMore,
          })
        : rejected(result.status);
    }
    if (request.headers.get("content-type") !== "application/json" || !request.body)
      return rejected(400);
    const reader = request.body.getReader(),
      decoder = new TextDecoder("utf-8", { fatal: true });
    let size = 0,
      raw = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        return rejected(413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    const input: unknown = JSON.parse(raw + decoder.decode());
    const result = await run((service) => service.agentSend(code, input));
    return result.ok
      ? response(result.duplicate ? 200 : 201, {
          message: result.message,
          duplicate: result.duplicate,
        })
      : rejected(result.status);
  } catch {
    return rejected(400);
  }
}
