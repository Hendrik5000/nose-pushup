import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { isMcpRequestPath, limitMcpRequest } from "./lib/mcp/request-limits.server";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      if (
        new URL(request.url).pathname === "/manifest.webmanifest" &&
        (request.method === "GET" || request.method === "HEAD")
      ) {
        const { renderAloManifest } = await import("./lib/alo-launcher-shortcuts");
        return renderAloManifest(request);
      }
      if (new URL(request.url).pathname === "/shared" && request.method === "POST") {
        const { receiveSharedIn } = await import("./lib/shared-in-page");
        return await receiveSharedIn(request);
      }
      if (new URL(request.url).pathname === "/api/leitstelle/chat") {
        const { handleLeitstelleAgentWith, leitstelleChatRunner } =
          await import("./lib/leitstelle-chat-transport.server");
        const { localIsolatedChatConfig } = await import("./lib/leitstelle-chat-adapter.server");
        const { ADMIN_ROLE_MANAGER_USER_ID } = await import("./lib/admin-policy");
        return handleLeitstelleAgentWith(
          request,
          leitstelleChatRunner(localIsolatedChatConfig(), ADMIN_ROLE_MANAGER_USER_ID),
        );
      }
      if (new URL(request.url).pathname === "/native/mira") {
        const { nativeMira } = await import("./lib/native-mira.server");
        return await nativeMira(request);
      }
      if (new URL(request.url).pathname === "/api/studio/mail") {
        const { agentMail } = await import("./lib/studio-mail.server");
        return agentMail(request);
      }
      if (isMcpRequestPath(new URL(request.url).pathname)) {
        const boundedRequest = await limitMcpRequest(request);
        if (boundedRequest instanceof Response) return boundedRequest;
        request = boundedRequest;
      }
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
