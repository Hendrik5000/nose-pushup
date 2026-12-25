import { isAbsolute, relative, resolve, sep } from "node:path";
import { lstat, realpath } from "node:fs/promises";
import {
  createLeitstelleChatService,
  type ChatParam,
  type ChatQuery,
} from "./leitstelle-chat-core.ts";

export type IsolatedChatConfig = {
  mode: string | undefined;
  environment: string | undefined;
  path: string | undefined;
};
export type ChatServerService = ReturnType<typeof createLeitstelleChatService>;
type IsolatedResult<T> = T | { ok: false; status: 503 };

// Explicit, test-only activation. No schema creation, production database or automatic user grants.
export async function withIsolatedChat<T>(
  config: IsolatedChatConfig,
  ownerId: string,
  work: (service: ChatServerService) => Promise<T>,
): Promise<IsolatedResult<T>> {
  if (
    config.mode !== "local-isolated-test" ||
    !["test", "development"].includes(config.environment ?? "") ||
    !config.path ||
    !isAbsolute(config.path) ||
    !relative(process.cwd(), resolve(config.path)).startsWith(".." + sep) ||
    !config.path.endsWith("leitstelle-chat-draft.sqlite")
  )
    return { ok: false, status: 503 };
  let database: import("node:sqlite").DatabaseSync | undefined;
  try {
    if (
      !(await lstat(config.path)).isFile() ||
      (await realpath(config.path)) !== resolve(config.path)
    )
      return { ok: false, status: 503 };
    const { DatabaseSync } = await import("node:sqlite");
    // Open only the explicitly provisioned test file; the schema has to be present already.
    database = new DatabaseSync(config.path);
    database.exec("PRAGMA busy_timeout=2000; PRAGMA foreign_keys=ON;");
    const schema = database
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('leitstelle_chat_members','leitstelle_chat_messages','leitstelle_chat_limits')",
      )
      .all();
    if (schema.length !== 3) return { ok: false, status: 503 };
    const query: ChatQuery = async <R>(sql: string, ...args: ChatParam[]) =>
      database!.prepare(sql).all(...args) as R[];
    return await work(createLeitstelleChatService(query, ownerId));
  } catch {
    return { ok: false, status: 503 };
  } finally {
    database?.close();
  }
}
export function localIsolatedChatConfig(): IsolatedChatConfig {
  return {
    mode: process.env.ALO_LEITSTELLE_CHAT_MODE,
    environment: process.env.NODE_ENV,
    path: process.env.ALO_LEITSTELLE_CHAT_TEST_DB,
  };
}
