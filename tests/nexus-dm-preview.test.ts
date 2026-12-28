import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";
import test from "node:test";

const backend = readFileSync("src/lib/chat-backend.ts", "utf8");
const shell = readFileSync("src/components/chat/LocalChatShell.tsx", "utf8");

type Fixture = {
  owner?: string;
  ownerAfter?: string;
  count?: number;
  empty?: boolean;
  error?: string;
};

type Query = {
  table: string;
  columns: string;
  selectOptions?: { head?: boolean };
  filters: string[][];
  order?: [string, { ascending: boolean }];
  limit?: number;
};

type Preview = {
  latest: { content: string; created_at: string; user_id: string } | null;
  unread: number | null;
  error: boolean;
};

function setup(options: Fixture = {}) {
  const calls: Query[] = [];
  let sessionReads = 0;
  const supabase = {
    auth: {
      getSession: async () => ({
        data: {
          session: {
            user: {
              id:
                options.ownerAfter && sessionReads++ > 0
                  ? options.ownerAfter
                  : options.owner || "me",
            },
          },
        },
        error: null,
      }),
    },
    from: (table: string) => ({
      select: (columns: string, selectOptions?: { head?: boolean }) => {
        const query: Query = { table, columns, selectOptions, filters: [] };
        calls.push(query);
        const chain = {
          eq: (k: string, v: string) => {
            query.filters.push(["eq", k, v]);
            return chain;
          },
          neq: (k: string, v: string) => {
            query.filters.push(["neq", k, v]);
            return chain;
          },
          gt: (k: string, v: string) => {
            query.filters.push(["gt", k, v]);
            return chain;
          },
          order: (key: string, order: { ascending: boolean }) => {
            query.order = [key, order];
            return chain;
          },
          limit: (size: number) => {
            query.limit = size;
            return chain;
          },
          then: (resolve: (result: unknown) => void) =>
            resolve(
              selectOptions?.head
                ? { count: options.count ?? 2, error: options.error || null }
                : {
                    data: options.empty
                      ? []
                      : [
                          {
                            content: "Latest",
                            created_at: "2026-12-25T18:00:00Z",
                            user_id: "peer",
                          },
                        ],
                    error: options.error || null,
                  },
            ),
        };
        return chain;
      },
    }),
  };
  const fn = backend
    .slice(backend.indexOf("export async function loadDmPreview"))
    .replace("export async", "async");
  const run = vm.runInNewContext(stripTypeScriptTypes(fn) + "\nloadDmPreview", {
    supabase,
  }) as (owner: string, id: string, since?: string) => Promise<Preview>;
  return { calls, run };
}

test("DM query reads only one latest message and the exact unread count for the matching conversation", async () => {
  const { calls, run } = setup();
  const result = await run("me", "dm-a", "2026-12-25T17:00:00Z");
  assert.equal(result.latest?.content, "Latest");
  assert.equal(result.unread, 2);
  assert.equal(calls.length, 2);
  for (const q of calls) assert.deepEqual(q.filters[0], ["eq", "conversation_id", "dm-a"]);
  assert.equal(calls[0].limit, 1);
  assert.deepEqual(calls[1].filters[1], ["neq", "user_id", "me"]);
  assert.deepEqual(calls[1].filters[2], ["gt", "created_at", "2026-12-25T17:00:00Z"]);
});

test("wrong account never queries messages; account switch discards result", async () => {
  const wrong = setup({ owner: "other" });
  assert.equal((await wrong.run("me", "dm-a")).error, true);
  assert.equal(wrong.calls.length, 0);
  const switched = setup({ ownerAfter: "other" });
  const result = await switched.run("me", "dm-a");
  assert.equal(result.latest, null);
  assert.equal(result.unread, null);
  assert.equal(result.error, true);
});

test("genuine empty and failed queries are distinct", async () => {
  const empty = await setup({ empty: true, count: 0 }).run("me", "dm-a");
  assert.equal(empty.error, false);
  assert.equal(empty.latest, null);
  assert.equal(empty.unread, 0);
  const failed = await setup({ error: "network" }).run("me", "dm-a");
  assert.equal(failed.error, true);
  assert.equal(failed.latest, null);
  assert.equal(failed.unread, null);
});

test("cloud DMs use owner-bound previews rather than false empty local summaries", () => {
  const describe = shell.slice(shell.indexOf("const describeChat"));
  assert.match(describe, /mode === "local"/);
  assert.match(describe, /Vorschau wird geladen/);
  assert.match(describe, /Vorschau nicht verfügbar/);
  assert.match(describe, /Noch keine Nachrichten/);
  assert.match(shell, /previewBatch\?\.owner === userId \? previewBatch\.entries : NO_PREVIEWS/);
  assert.match(
    readFileSync("src/components/chat/NexusInboxRow.tsx", "utf8"),
    /typeof unread === "number" &&\s*unread > 0/,
  );
  assert.match(shell, /dmBatch\?\.owner === userId/);
  assert.match(
    shell,
    /if \(ownerRef\.current !== uid \|\| request !== listRequest\.current\) return inbox\.rooms;/,
  );
  // A failed list must not look like an empty one.
  assert.match(shell, /setDmsFailed\(!inbox\.dms\)/);
});
