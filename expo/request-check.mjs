import { miraBody, askMira } from "./mira-request.ts";
import assert from "node:assert/strict";
const uid = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const session = (token, id = uid) => ({ data: { session: { user: { id }, access_token: token } } });
const pair = [
  { role: "user", content: "Hallo", extra: 123 },
  { role: "assistant", content: "Antwort" },
];
assert.equal(JSON.parse(miraBody(uid, Array(9).fill(pair).flat(), "Frage")).messages.length, 15);
assert.equal(JSON.parse(miraBody(uid, [pair[1]], "Frage")).messages.length, 1);
assert.equal(
  JSON.parse(miraBody(uid, [pair[0], { role: "assistant", content: "x".repeat(6001) }], "Frage"))
    .messages.length,
  1,
);
assert.throws(() => miraBody(uid, [], " ".repeat(2)));
assert.throws(() => miraBody(uid, [], "a".repeat(6001)));
const unicode = "好".repeat(5800);
const encoded = miraBody(uid, [pair[0], { role: "assistant", content: unicode }], unicode);
assert(Buffer.byteLength(encoded) <= 32768);
assert.equal(JSON.parse(encoded).messages.length, 1);
assert.deepEqual(Object.keys(JSON.parse(miraBody(uid, pair, "Frage")).messages[0]), [
  "role",
  "content",
]);
for (const mode of [
  "success",
  "switch",
  "refreshSwitch",
  "expired",
  "offline",
  "rate",
  "cancel",
  "rotated",
]) {
  const controller = new AbortController();
  let reads = 0,
    refreshes = 0;
  const db = {
    auth: {
      getSession: async () =>
        ++reads === 1
          ? session("one")
          : mode === "switch"
            ? session("other", "bob")
            : mode === "rotated"
              ? session("two")
              : session("one"),
      refreshSession: async () => {
        refreshes++;
        return session("two", mode === "refreshSwitch" ? "bob" : uid);
      },
    },
  };
  const calls = [];
  async function post(url, opts) {
    calls.push(opts.headers.Authorization);
    if (mode === "offline") throw Error();
    if (mode === "cancel") controller.abort();
    if (mode === "rate") return { status: 429 };
    if (calls.length === 1 || mode === "expired") return { status: 401 };
    return {
      ok: true,
      status: 200,
      json: async () => ({ reply: "Antwort", provider: "google", model: "gemini-3.1-flash-lite" }),
    };
  }
  const result = askMira(db, uid, pair, "Frage", controller.signal, post);
  if (["success", "rotated"].includes(mode)) assert.equal(await result, "Antwort");
  else await assert.rejects(result);
  assert.deepEqual(
    calls,
    ["success", "rotated", "expired"].includes(mode)
      ? ["Bearer one", "Bearer two"]
      : ["Bearer one"],
  );
  assert.equal(refreshes, ["success", "refreshSwitch", "expired"].includes(mode) ? 1 : 0);
}
console.log("Mira payload limits, cancellation, retry and account isolation passed");
