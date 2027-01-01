import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { askMira } from "../expo/mira-request";
import type { NativeMiraReceipt } from "../expo/mira-native-model";

const owner = "e8af3c09-ee15-4fb9-86dc-cad981b62d3f";
const model = "gemini-3.1-flash-lite";
function setup() {
  let live = true;
  const controller = new AbortController();
  const receipts: NativeMiraReceipt[] = [];
  const account = { owner, epoch: 5, current: () => live };
  const db = {
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: owner }, access_token: "mock" } },
      }),
    },
  } as unknown as SupabaseClient;
  return {
    controller,
    receipts,
    account,
    invalidate: () => {
      live = false;
    },
    request(post: typeof fetch, withReceipt = true) {
      return askMira(
        db,
        owner,
        [],
        "synthetic request",
        controller.signal,
        post,
        withReceipt ? { account, onReceipt: (value) => receipts.push(value) } : undefined,
      );
    },
  };
}

test("actual returned model is confirmed once while reply remains a string", async () => {
  const f = setup();
  const reply = await f.request(async (url, init) => {
    assert.equal(url, "https://alo-web.lovable.app/native/mira");
    assert.equal(init?.method, "POST");
    return Response.json({ reply: "synthetic reply", provider: "google", model });
  });
  assert.equal(reply, "synthetic reply");
  assert.deepEqual(f.receipts, [{ owner, epoch: 5, provider: "google", model }]);
});

test("old caller receives the same string for a supported actual model", async () => {
  const f = setup();
  const reply = await f.request(
    async () => Response.json({ reply: "synthetic reply", provider: "google", model }),
    false,
  );
  assert.equal(reply, "synthetic reply");
  assert.deepEqual(f.receipts, []);
});

test("missing and different returned model fail closed for both caller styles", async () => {
  for (const payload of [
    { reply: "text" },
    { reply: "text", provider: "openrouter", model },
    { reply: "text", provider: "google", model: "gemini-4-hydrogen" },
  ]) {
    for (const withReceipt of [true, false]) {
      const f = setup();
      await assert.rejects(
        f.request(async () => Response.json(payload), withReceipt),
        /Antwortmodell/,
      );
      assert.deepEqual(f.receipts, []);
    }
  }
});

test("aborted and stale account before sending never reaches transport", async () => {
  for (const invalidate of ["abort", "stale"] as const) {
    const f = setup();
    if (invalidate === "abort") f.controller.abort();
    else f.invalidate();
    let calls = 0;
    await assert.rejects(
      f.request(async () => {
        calls++;
        return Response.json({ reply: "text", provider: "google", model });
      }),
      /erneut an/,
    );
    assert.equal(calls, 0);
    assert.deepEqual(f.receipts, []);
  }
});

test("stale epoch while JSON is pending discards reply and receipt", async () => {
  const f = setup();
  await assert.rejects(
    f.request(
      async () =>
        ({
          ok: true,
          status: 200,
          json: async () => {
            f.account.epoch++;
            return { reply: "stale text", provider: "google", model };
          },
        }) as Response,
    ),
    /erneut an/,
  );
  assert.deepEqual(f.receipts, []);
});

test("aborted response or owner invalidation discards reply and receipt", async () => {
  for (const invalidate of ["abort", "stale"] as const) {
    const f = setup();
    await assert.rejects(
      f.request(async () => {
        if (invalidate === "abort") f.controller.abort();
        else f.invalidate();
        return Response.json({ reply: "stale text", provider: "google", model });
      }),
      /erneut an/,
    );
    assert.deepEqual(f.receipts, []);
  }
});
