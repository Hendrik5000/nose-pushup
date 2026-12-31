import { GitHubRepository } from "./github";
import type { SavedGitHubConnection } from "./github-account-request";

export async function savedConnection(userId: string, signal?: AbortSignal) {
  const { getSavedGitHubConnection } = await import("./github-account.functions");
  return getSavedGitHubConnection({
    data: { operation: "alo-code-github-status", expectedUserId: userId },
    signal,
  });
}
export async function rememberConnection(
  userId: string,
  repository: string,
  token: string,
  connectionId: string | null,
  signal?: AbortSignal,
) {
  const { saveMyGitHubConnection } = await import("./github-account.functions");
  return saveMyGitHubConnection({
    data: {
      operation: "alo-code-github-save",
      expectedUserId: userId,
      repository,
      token,
      connectionId,
      consent: true,
    },
    signal,
  });
}
export async function forgetConnection(userId: string, connectionId: string, signal?: AbortSignal) {
  const { deleteMyGitHubConnection } = await import("./github-account.functions");
  return deleteMyGitHubConnection({
    data: {
      operation: "alo-code-github-delete",
      expectedUserId: userId,
      connectionId,
    },
    signal,
  });
}
/** Reuse the existing typed GitHub client without ever returning a saved credential. */
export function accountRepository(userId: string, connection: SavedGitHubConnection) {
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.origin !== "https://api.github.com") throw new Error("Ungültige GitHub-Adresse.");
    const { requestMyGitHubConnection } = await import("./github-account.functions");
    const result = await requestMyGitHubConnection({
      data: {
        operation: "alo-code-github-request",
        expectedUserId: userId,
        repository: connection.repository,
        connectionId: connection.connectionId,
        method: init?.method ?? "GET",
        path: url.pathname + url.search,
        bodyJson: typeof init?.body === "string" ? init.body : null,
      },
      signal: init?.signal ?? undefined,
    });
    // The local application receives API results, never the secret or remote error payload.
    return new Response([204, 205, 304].includes(result.status) ? null : result.body, {
      status: result.status,
      headers: result.rateLimited ? { "x-ratelimit-remaining": "0" } : {},
    });
  };
  return new GitHubRepository(connection.repository, "", fetcher);
}
