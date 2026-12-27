import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { leitstelleChatDayLabels } from "../src/lib/leitstelle-chat-dates.ts";

const at = (id: number, iso: string) => ({ id, created: Date.parse(iso) });

test("one separator per local day, including midnight and year changes", () => {
  const labels = leitstelleChatDayLabels(
    [
      at(1, "2026-12-30T22:59:00Z"),
      at(2, "2026-12-30T23:00:00Z"),
      at(3, "2026-12-31T12:00:00Z"),
      at(4, "2026-12-31T23:00:00Z"),
    ],
    "Europe/Berlin",
  );
  assert.deepEqual([...labels.keys()], [1, 2, 4]);
  assert.match(labels.get(4)!, /1\. Januar 2027/);
});

test("day headings follow message order and tolerate invalid dates without inventing timestamps", () => {
  const labels = leitstelleChatDayLabels(
    [
      at(1, "2026-12-27T09:00:00Z"),
      { id: 2, created: NaN },
      at(3, "2026-12-27T10:00:00Z"),
      at(4, "2026-12-26T10:00:00Z"),
    ],
    "UTC",
  );
  assert.deepEqual([...labels.keys()], [1, 3, 4]);
  assert.equal(labels.has(2), false);
  assert.deepEqual([...leitstelleChatDayLabels([])], []);
});

test("DST transition uses civil dates rather than fixed 24-hour boundaries", () => {
  const labels = leitstelleChatDayLabels(
    [at(1, "2026-03-28T23:15:00Z"), at(2, "2026-03-29T21:59:00Z"), at(3, "2026-03-29T22:00:00Z")],
    "Europe/Berlin",
  );
  assert.deepEqual([...labels.keys()], [1, 3]);
});

test("date separators are scoped to loaded connected messages and time retains accessible full date", () => {
  const source = readFileSync("src/components/admin/LeitstelleChatPanel.tsx", "utf8");
  assert.match(
    source,
    /connected &&\s*messages\.map\(\(m\) => \{[\s\S]*?dayLabels\.get\(m\.id\)[\s\S]*?\{dayLabel &&/,
  );
  assert.match(
    source,
    /aria-label=\{validDate \? date\.toLocaleString\("de-DE"\) : "Zeit unbekannt"\}/,
  );
});
