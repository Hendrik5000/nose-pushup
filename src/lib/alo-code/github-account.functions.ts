import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMiraAccountIdentity, expectedMiraAccount } from "@/lib/mira-account-identity";
import {
  githubAccountRepo,
  githubAccountToken,
  scopedGitHubRequest,
} from "./github-account-request";

type Input = {
  operation?: unknown;
  expectedUserId?: unknown;
  repository?: unknown;
  connectionId?: unknown;
  token?: unknown;
  method?: unknown;
  path?: unknown;
  bodyJson?: unknown;
  consent?: unknown;
};
const input = (value: unknown, operation: string): Input => {
  const x = (value ?? {}) as Input;
  if (x.operation !== operation) throw new Error("Ungültige GitHub-Kontoaktion.");
  return x;
};
export const getSavedGitHubConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => ({
    expectedUserId: expectedMiraAccount(input(value, "alo-code-github-status").expectedUserId),
  }))
  .handler(async ({ context, data }) => {
    const sessionId = assertMiraAccountIdentity(
      data.expectedUserId,
      context.userId,
      context.claims,
    );
    const { savedGitHubStatus } = await import("./github-account.server");
    return savedGitHubStatus(context.userId, sessionId);
  });

export const saveMyGitHubConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => {
    const x = input(value, "alo-code-github-save");
    if (x.consent !== true) throw new Error("Kontospeicherung muss ausdrücklich erlaubt werden.");
    return {
      expectedUserId: expectedMiraAccount(x.expectedUserId),
      repository: githubAccountRepo(x.repository),
      connectionId: x.connectionId === null ? null : expectedMiraAccount(x.connectionId),
      token: githubAccountToken(x.token),
    };
  })
  .handler(async ({ context, data }) => {
    const sessionId = assertMiraAccountIdentity(
      data.expectedUserId,
      context.userId,
      context.claims,
    );
    const { saveGitHubConnection } = await import("./github-account.server");
    return saveGitHubConnection(
      context.userId,
      sessionId,
      data.repository,
      data.token,
      data.connectionId,
    );
  });

export const deleteMyGitHubConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => ({
    expectedUserId: expectedMiraAccount(input(value, "alo-code-github-delete").expectedUserId),
    connectionId: expectedMiraAccount(input(value, "alo-code-github-delete").connectionId),
  }))
  .handler(async ({ context, data }) => {
    const sessionId = assertMiraAccountIdentity(
      data.expectedUserId,
      context.userId,
      context.claims,
    );
    const { forgetGitHubConnection } = await import("./github-account.server");
    return forgetGitHubConnection(context.userId, sessionId, data.connectionId);
  });

export const requestMyGitHubConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => {
    const x = input(value, "alo-code-github-request"),
      repository = githubAccountRepo(x.repository);
    if (x.bodyJson !== null && (typeof x.bodyJson !== "string" || x.bodyJson.length > 2_000_000))
      throw new Error("Ungültige GitHub-Anfrage.");
    const request = scopedGitHubRequest(
      repository,
      x.method,
      x.path,
      x.bodyJson === null ? undefined : (JSON.parse(x.bodyJson) as unknown),
    );
    return {
      expectedUserId: expectedMiraAccount(x.expectedUserId),
      repository,
      connectionId: expectedMiraAccount(x.connectionId),
      method: request.method,
      path: request.path,
      bodyJson: request.body === undefined ? null : JSON.stringify(request.body),
    };
  })
  .handler(async ({ context, data }) => {
    const sessionId = assertMiraAccountIdentity(
      data.expectedUserId,
      context.userId,
      context.claims,
    );
    const { accountGitHubRequest } = await import("./github-account.server");
    return accountGitHubRequest(
      context.userId,
      sessionId,
      data.repository,
      data.connectionId,
      data.method,
      data.path,
      data.bodyJson === null ? undefined : (JSON.parse(data.bodyJson) as unknown),
    );
  });
