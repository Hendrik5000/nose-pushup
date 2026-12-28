import test from "node:test";
import assert from "node:assert/strict";
import { validRoomPollOptions, roomPollResults } from "../src/lib/nexus-room-poll.ts";
test("poll choices preserve indexes rather than silently filtering malformed options", () => {
  assert.deepEqual(validRoomPollOptions(["A", "B"]), ["A", "B"]);
  assert.equal(validRoomPollOptions(["A", 1, "B"]), null);
  assert.equal(validRoomPollOptions(["A", " a "]), null);
});
test("poll results count distinct valid voters, exclude ambiguous and wrong poll votes, missing is not zero", () => {
  const options = ["A", "B"];
  assert.equal(roomPollResults("p", options, null, "one"), null);
  const result = roomPollResults(
    "p",
    options,
    [
      { tool_id: "p", user_id: "one", choice: 0 },
      { tool_id: "p", user_id: "one", choice: 0 },
      { tool_id: "p", user_id: "two", choice: 1 },
      { tool_id: "p", user_id: "three", choice: 0 },
      { tool_id: "p", user_id: "three", choice: 1 },
      { tool_id: "p", user_id: "bad", choice: 7 },
      { tool_id: "q", user_id: "four", choice: 0 },
    ],
    "one",
  )!;
  assert.equal(result.total, 2);
  assert.equal(result.mine, 0);
  assert.equal(result.invalid, true);
  assert.deepEqual(
    result.options.map((o) => [o.count, o.percent]),
    [
      [1, 50],
      [1, 50],
    ],
  );
  assert.equal(roomPollResults("p", options, [], "one")?.total, 0);
});
