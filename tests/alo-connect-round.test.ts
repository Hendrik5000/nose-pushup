import assert from "node:assert/strict";
import test from "node:test";
import {
  mayMarkChallenge,
  parseConnectRounds,
  roundNotice,
  type ConnectRound,
} from "../src/lib/alo-connect-round.ts";
const owner = "00000000-0000-4000-8000-000000000001";
const round: ConnectRound = {
  id: "00000000-0000-4000-8000-000000000021",
  peer: "00000000-0000-4000-8000-000000000002",
  host: true,
  title: "Schach Samstag",
  challenge: "10 Liegestütze",
  loserOnly: true,
  state: "accepted",
  expired: false,
  ownResult: null,
  otherReported: false,
  ownDone: false,
};
test("the round notice identifies the real pairing and the optional challenge waits for agreed outcome", () => {
  assert.match(roundNotice(round), /00000000/);
  assert.equal(mayMarkChallenge(round), false);
  assert.equal(
    mayMarkChallenge({ ...round, state: "completed", ownResult: "host", otherReported: true }),
    false,
  );
  assert.equal(
    mayMarkChallenge({ ...round, state: "completed", ownResult: "guest", otherReported: true }),
    true,
  );
  assert.equal(
    mayMarkChallenge({ ...round, state: "completed", ownResult: "draw", otherReported: true }),
    false,
  );
  assert.equal(parseConnectRounds([{ ...round, state: "completed" }], owner), null);
  assert.deepEqual(parseConnectRounds([{ ...round, otherResult: "host" }], owner), [round]);
});
