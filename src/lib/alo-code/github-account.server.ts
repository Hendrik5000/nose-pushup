import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { miraAccountKeyringEnabled } from "@/lib/mira-account-keys.server";
import { GitHubRepository } from "./github";
import {
  githubAccountRepo,
  githubAccountToken,
  scopedGitHubRequest,
  type SavedGitHubConnection,
  type SaveGitHubConnectionResult,
} from "./github-account-request";

const owner = (userId: string, sessionId: string) => ({
  p_account: userId,
  p_session: sessionId,
});
async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  if (!miraAccountKeyringEnabled()) throw new Error("Die Kontospeicherung ist nicht verfügbar.");
  const { data, error } = await (
    supabaseAdmin.rpc as unknown as (
      name: string,
      args: Record<string, unknown>,
    ) => PromiseLike<{ data: unknown; error: unknown }>
  )(name, args);
  if (error) throw new Error("Der GitHub-Kontospeicher ist nicht verfügbar oder wurde geändert.");
  return data;
}

export async function savedGitHubStatus(
  userId: string,
  sessionId: string,
): Promise<{ available: boolean; connection: SavedGitHubConnection | null }> {
  try {
    const data = await rpc("alo_code_github_status", owner(userId, sessionId));
    if (!Array.isArray(data)) throw new Error("invalid");
    if (!data.length) return { available: true, connection: null };
    if (data.length !== 1) throw new Error("invalid");
    const row = data[0] as Record<string, unknown>;
    if (typeof row.connection_id !== "string" || typeof row.updated_at !== "string")
      throw new Error("invalid");
    return {
      available: true,
      connection: {
        repository: githubAccountRepo(row.repository),
        connectionId: row.connection_id,
        updatedAt: row.updated_at,
      },
    };
  } catch {
    return { available: false, connection: null };
  }
}
export async function saveGitHubConnection(
  userId: string,
  sessionId: string,
  repo: string,
  key: string,
  expected: string | null,
): Promise<SaveGitHubConnectionResult> {
  const repository = githubAccountRepo(repo);
  const token = githubAccountToken(key);
  // Check availability and the selected repository before committing a sensitive credential.
  const status = await savedGitHubStatus(userId, sessionId);
  if (!status.available) return { reason: "status-unavailable" };
  if ((status.connection?.connectionId ?? null) !== expected)
    return { reason: "connection-changed" };
  // Opening performs GETs only; verify the exact canonical name returned by GitHub.
  try {
    const opened = await new GitHubRepository(repository, token).open(AbortSignal.timeout(30_000));
    if (opened.fullName.toLowerCase() !== repository) return { reason: "github-verification" };
  } catch {
    return { reason: "github-verification" };
  }
  try {
    const next = await rpc("alo_code_github_save", {
      ...owner(userId, sessionId),
      p_repository: repository,
      p_value: token,
      p_expected_connection: expected,
    });
    return typeof next === "string" ? next : { reason: "vault-write" };
  } catch {
    return { reason: "vault-write" };
  }
}
export async function forgetGitHubConnection(
  userId: string,
  sessionId: string,
  connectionId: string,
) {
  return (
    (await rpc("alo_code_github_delete", {
      ...owner(userId, sessionId),
      p_connection: connectionId,
    })) === true
  );
}

const rates = new Map<string, { started: number; count: number }>();
function rateLimit(userId: string) {
  const now = Date.now();
  if (rates.size > 2000)
    for (const [id, r] of rates) if (now - r.started >= 60_000) rates.delete(id);
  const active = rates.get(userId);
  if (!active && rates.size >= 3000) throw new Error("GitHub ist gerade beschäftigt.");
  const rate = active && now - active.started < 60_000 ? active : { started: now, count: 0 };
  if (++rate.count > 150) throw new Error("GitHub hat Alos Minutenlimit erreicht.");
  rates.set(userId, rate);
}

async function boundedText(response: Response) {
  const max = 16 * 1024 * 1024;
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0,
    text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      total += value.byteLength;
      if (total > max) throw new Error("GitHub-Antwort zu groß.");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

/** Server-only transport. A saved secret is used only for the exact repo and connection generation. */
export async function accountGitHubRequest(
  userId: string,
  sessionId: string,
  repository: string,
  connectionId: string,
  method: unknown,
  path: unknown,
  body: unknown,
) {
  const request = scopedGitHubRequest(repository, method, path, body);
  rateLimit(userId);
  const stored = await rpc("alo_code_github_use", {
    ...owner(userId, sessionId),
    p_repository: githubAccountRepo(repository),
    p_connection: connectionId,
  });
  if (!stored) throw new Error("Der gespeicherte GitHub-Zugang ist nicht mehr aktiv.");
  const token = githubAccountToken(stored);
  const response = await fetch("https://api.github.com" + request.path, {
    method: request.method,
    redirect: "manual",
    credentials: "omit",
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(request.body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: request.body === undefined ? undefined : JSON.stringify(request.body),
    signal: AbortSignal.timeout(30_000),
  });
  // Do not forward error bodies, redirect URLs, sensitive headers or unexpected responses.
  if (!response.ok)
    return {
      status: response.status >= 300 && response.status < 400 ? 403 : response.status,
      rateLimited: response.headers.get("x-ratelimit-remaining") === "0",
      body: "",
    };
  const result = await boundedText(response);
  if (result.includes(token))
    throw new Error("GitHub-Antwort konnte nicht sicher verarbeitet werden.");
  return { status: response.status, rateLimited: false, body: result };
}
