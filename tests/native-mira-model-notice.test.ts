import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmNativeMiraResponse,
  createNativeMiraPreferenceGateway,
  nativeMiraModelNotice,
  readNativeMiraWebPreference,
  type NativeMiraAccountScope,
  type NativeMiraPreferenceGateway,
  type NativeMiraWebPreference,
} from "../expo/mira-native-model";

const owner = "11111111-2222-4333-8444-555555555555";
const other = "22222222-2222-4333-8444-555555555555";
const saved = { user_id: owner, key: "mira-model", value: "gemini-4-hydrogen" };
const success = { provider: "google", model: "gemini-3.1-flash-lite", reply: "Synthetic answer" };

function fixture() {
  let active = true;
  const calls = { session: 0, verify: 0, preference: 0 };
  const scope: NativeMiraAccountScope = { owner, epoch: 4, current: () => active };
  const gateway: NativeMiraPreferenceGateway = {
    async session() {
      calls.session++;
      return { id: owner, is_anonymous: false };
    },
    async verifiedUser() {
      calls.verify++;
      return { id: owner, is_anonymous: false };
    },
    async preference(id) {
      calls.preference++;
      assert.equal(id, owner);
      return [saved];
    },
  };
  return {
    scope,
    gateway,
    calls,
    depart: () => {
      active = false;
    },
  };
}

test("unavailable gateway or stale owner never reads cloud preference or fabricates auto", async () => {
  const f = fixture();
  assert.equal((await readNativeMiraWebPreference(f.scope, null))?.status, "unavailable");
  assert.deepEqual(f.calls, { session: 0, verify: 0, preference: 0 });
  f.depart();
  assert.equal(await readNativeMiraWebPreference(f.scope, f.gateway), null);
  assert.deepEqual(f.calls, { session: 0, verify: 0, preference: 0 });
  assert.equal(nativeMiraModelNotice(f.scope, null, null), null);
});

test("local guest, unknown guest status, missing/foreign session cannot query cloud or verify", async () => {
  for (const identity of [
    null,
    { id: other, is_anonymous: false },
    { id: owner, is_anonymous: true },
    { id: owner },
  ]) {
    const f = fixture();
    f.gateway.session = async () => identity;
    assert.equal((await readNativeMiraWebPreference(f.scope, f.gateway))?.status, "unavailable");
    assert.equal(f.calls.verify, 0);
    assert.equal(f.calls.preference, 0);
  }
  for (const identity of [
    null,
    { id: other, is_anonymous: false },
    { id: owner, is_anonymous: true },
  ]) {
    const f = fixture();
    f.gateway.verifiedUser = async () => identity;
    assert.equal((await readNativeMiraWebPreference(f.scope, f.gateway))?.status, "unavailable");
    assert.equal(f.calls.preference, 0);
  }
});

test("exact existing typed Web preference is read only after owner/session verification", async () => {
  const f = fixture();
  const result = await readNativeMiraWebPreference(f.scope, f.gateway);
  assert.deepEqual(result, { owner, epoch: 4, status: "confirmed", model: "gemini-4-hydrogen" });
  assert.deepEqual(f.calls, { session: 2, verify: 1, preference: 1 });
  for (const bad of [
    [saved, saved],
    [{ ...saved, user_id: other }],
    [{ ...saved, key: "mira-gemini-mode" }],
    [{ ...saved, value: "claude-fake-model" }],
    [{ ...saved, value: "toString" }],
    null,
  ]) {
    f.gateway.preference = async () => bad;
    assert.equal((await readNativeMiraWebPreference(f.scope, f.gateway))?.status, "unavailable");
  }
  f.gateway.preference = async () => [];
  assert.deepEqual(await readNativeMiraWebPreference(f.scope, f.gateway), {
    owner,
    epoch: 4,
    status: "not-set",
  });
});

test("owner switch during auth or read discards old result and never passes through a later account", async () => {
  for (const stage of ["session", "verifiedUser", "preference"] as const) {
    const f = fixture();
    const before = f.gateway[stage];
    if (stage === "preference") {
      f.gateway.preference = async (id) => {
        f.depart();
        return before(id);
      };
    } else {
      f.gateway[stage] = async () => {
        f.depart();
        return { id: owner, is_anonymous: false };
      };
    }
    assert.equal(await readNativeMiraWebPreference(f.scope, f.gateway), null);
    if (stage !== "preference") assert.equal(f.calls.preference, 0);
  }
  const f = fixture();
  f.gateway.session = async () => {
    f.calls.session++;
    return { id: f.calls.session === 1 ? owner : other, is_anonymous: false };
  };
  assert.equal((await readNativeMiraWebPreference(f.scope, f.gateway))?.status, "unavailable");
});

test("native receipt requires successful exact server provider/model and current account epoch", () => {
  const f = fixture();
  const receipt = confirmNativeMiraResponse(f.scope, success);
  assert.deepEqual(receipt, {
    owner,
    epoch: 4,
    provider: "google",
    model: "gemini-3.1-flash-lite",
  });
  assert(!JSON.stringify(receipt).includes(success.reply));
  for (const response of [
    { reply: "Legacy answer" },
    { ...success, provider: "openrouter" },
    { ...success, model: "gemini-4-hydrogen" },
    { ...success, reply: "" },
  ])
    assert.equal(confirmNativeMiraResponse(f.scope, response), null);
  assert.match(nativeMiraModelNotice(f.scope, null, receipt)?.actual ?? "", /Server bestätigt/);
  assert.match(
    nativeMiraModelNotice({ ...f.scope, epoch: 5 }, null, receipt)?.actual ?? "",
    /noch nicht bestätigt/,
  );
  f.depart();
  assert.equal(confirmNativeMiraResponse(f.scope, success), null);
});

test("Web selection is separate from fixed Android support and unknown never implies a paid provider", () => {
  const f = fixture();
  const dormant = nativeMiraModelNotice(f.scope, null, null);
  assert.match(dormant?.native ?? "", /Gemini 3.1 Flash-Lite/);
  assert.equal(dormant?.web, "Web-Auswahl nicht bestätigt");
  assert.match(dormant?.actual ?? "", /noch nicht bestätigt/);
  for (const [model, label] of [
    ["auto", "Automatisch (Web)"],
    ["gemini-4-hydrogen", "Gemini 4 Hydrogen"],
    ["openrouter/free", "OpenRouter Free"],
    ["gemini-3.1-flash-lite", "Gemini 3.1 Flash-Lite"],
  ] as const) {
    const web: NativeMiraWebPreference = { owner, epoch: 4, status: "confirmed", model };
    const notice = nativeMiraModelNotice(f.scope, web, null);
    assert.equal(notice?.web, label);
    assert.equal(notice?.native, dormant?.native);
    assert.match(
      notice?.relation ?? "",
      model === "gemini-3.1-flash-lite" ? /entspricht/ : /noch nicht übernommen/,
    );
    assert.equal(
      nativeMiraModelNotice({ ...f.scope, epoch: 5 }, web, null)?.web,
      "Web-Auswahl nicht bestätigt",
    );
  }
  assert.equal(
    nativeMiraModelNotice(f.scope, { owner, epoch: 4, status: "not-set" }, null)?.web,
    "Keine Web-Auswahl gespeichert",
  );
  assert.match(dormant?.access ?? "", /Tarif und Restkontingent sind nicht bestätigt/);
});

test("Supabase adapter selects only owner and exact one preference; never accesses credentials or writes", async () => {
  const events: unknown[][] = [];
  const query = {
    eq(column: string, value: string) {
      events.push(["eq", column, value]);
      return query;
    },
    async limit(limit: number) {
      events.push(["limit", limit]);
      return { data: [saved], error: null };
    },
  };
  const db = {
    auth: {
      async getSession() {
        events.push(["session"]);
        return {
          data: {
            session: {
              user: { id: owner, is_anonymous: false },
              access_token: "SYNTHETIC_IGNORED",
            },
          },
          error: null,
        };
      },
      async getUser() {
        events.push(["verified"]);
        return { data: { user: { id: owner, is_anonymous: false } }, error: null };
      },
    },
    from(table: string) {
      events.push(["from", table]);
      return {
        select(columns: string) {
          events.push(["select", columns]);
          return query;
        },
      };
    },
  };
  const f = fixture();
  const g = createNativeMiraPreferenceGateway(db as never);
  const result = await readNativeMiraWebPreference(f.scope, g);
  assert.equal(result?.status, "confirmed");
  assert.deepEqual(events, [
    ["session"],
    ["verified"],
    ["from", "alo_account_preferences"],
    ["select", "user_id,key,value"],
    ["eq", "user_id", owner],
    ["eq", "key", "mira-model"],
    ["limit", 2],
    ["session"],
  ]);
  assert(!JSON.stringify(result).includes("SYNTHETIC_IGNORED"));
  assert.equal(createNativeMiraPreferenceGateway(null), null);
  assert.equal(createNativeMiraPreferenceGateway({ auth: {} } as never), null);
});
