import assert from "node:assert/strict";
import test from "node:test";
import { createConsentPort, type ConsentClient } from "./consent-port";
test("writes only the explicit current account and club; read verifies actual state", async () => {
  let user = "a";
  const calls: unknown[] = [];
  let row: unknown = [{ club_public: false, activity_public: true, owner: false }];
  const client: ConsentClient = {
    auth: { getUser: async () => ({ data: { user: { id: user } }, error: null }) },
    rpc: async (name, args) => {
      calls.push([name, args]);
      return { data: row, error: null };
    },
    from: (table) => ({
      update(values) {
        const filters: [string, string][] = [];
        const query = Object.assign(Promise.resolve({ data: null, error: null }), {
          eq(field: string, value: string) {
            filters.push([field, value]);
            return query;
          },
        });
        calls.push([table, values, filters]);
        return query;
      },
    }),
  };
  const port = createConsentPort(client);
  assert.deepEqual(await port.read("a", "c"), {
    clubPublic: false,
    activityPublic: true,
    owner: false,
  });
  await port.write("a", "c", "activity", false);
  assert.deepEqual(calls[1], [
    "club_members",
    { league_activity_public: false },
    [
      ["club_id", "c"],
      ["user_id", "a"],
    ],
  ]);
  await port.write("a", "c", "club", true);
  assert.deepEqual(calls[2], [
    "clubs",
    { league_public: true },
    [
      ["id", "c"],
      ["owner_id", "a"],
    ],
  ]);
  user = "b";
  await assert.rejects(() => port.write("a", "c", "activity", true), /Account changed/);
  assert.equal(calls.length, 3);
  row = [{ club_public: false, owner: false }];
  await assert.rejects(() => port.read("b", "c"), /Consent unavailable/);
});
