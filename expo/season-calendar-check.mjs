import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nativeSeasonSnapshot, createNativeSeasonClock } from "./native-season-clock.ts";
import {
  berlinMidnight,
  seasonsForYear,
  seasonAt,
  upcomingSeasons,
  seasonRefreshDelay,
} from "./season-events.ts";

const bytes = (url) => readFileSync(new URL(url, import.meta.url), "utf8");
assert.equal(bytes("./season-events.ts"), bytes("../src/lib/season-events.ts"));
const at = (value) => Date.parse(value);
const from = (value) => nativeSeasonSnapshot(at(value));

assert.equal(from("2026-12-26T22:59:59Z").active.id, "christmas");
assert.equal(from("2026-12-26T23:00:00Z").active.id, "new-year");
assert.equal(from("2026-12-31T22:59:59Z").active.description, "Countdown: 00:01");
assert.equal(from("2026-12-31T23:00:00Z").active.title, "Silvester 2027");
assert(!from("2026-12-31T23:00:00Z").active.description.startsWith("Countdown:"));
assert.equal(from("2027-01-01T22:59:59Z").active.id, "new-year");
assert.equal(from("2027-01-01T23:00:00Z").active, null);
assert.equal(from("2027-01-01T23:00:00Z").upcoming[0].id, "valentine");
assert.equal(from("2027-03-20T23:00:00Z").active.id, "easter");
assert.equal(from("2027-03-29T22:00:00Z").active, null);
assert.equal(from("2027-06-30T22:00:00Z").active.id, "summer");
assert.equal(from("2027-08-15T22:00:00Z").active, null);
assert.equal(from("2027-10-24T22:00:00Z").active.id, "halloween");
assert.equal(from("2027-11-01T23:00:00Z").active, null);
assert.equal(from("2027-11-30T23:00:00Z").active.id, "christmas");
assert.equal(from("2027-01-01T23:00:00Z").upcoming.length, 7);
assert.equal(nativeSeasonSnapshot(NaN), null);

for (const year of [2027, 2028, 2029, 2030]) {
  const events = seasonsForYear(year);
  assert.equal(events.length, 7);
  for (const event of events) {
    assert.equal(seasonAt(event.starts)?.key, event.key);
    assert.notEqual(seasonAt(event.ends)?.key, event.key);
    const snapshot = nativeSeasonSnapshot(event.starts);
    assert.equal(snapshot.active.key, event.key);
    assert.equal(snapshot.delay, seasonRefreshDelay(event.starts, event));
    assert.deepEqual(
      snapshot.upcoming.map((x) => x.key),
      upcomingSeasons(event.starts).map((x) => x.key),
    );
  }
}
assert.equal(berlinMidnight(2027, 7, 1), at("2027-06-30T22:00:00Z"));
let time = at("2026-12-31T22:59:59Z"),
  nextTimer = 0;
const scheduled = new Map(),
  snapshots = [];
const clock = createNativeSeasonClock(
  {
    now: () => time,
    schedule: (tick, delay) => {
      let id = ++nextTimer;
      scheduled.set(id, { tick, delay });
      return id;
    },
    cancel: (id) => scheduled.delete(id),
  },
  (value) => snapshots.push(value),
);
clock.resume();
assert.equal(scheduled.size, 1);
assert.equal(snapshots.at(-1).active.description, "Countdown: 00:01");
let pending = scheduled.values().next().value;
assert.equal(pending.delay, 1000);
scheduled.clear();
time += 1000;
pending.tick();
assert.equal(scheduled.size, 1);
assert.equal(snapshots.at(-1).active.title, "Silvester 2027");
pending = scheduled.values().next().value;
clock.pause();
assert.equal(scheduled.size, 0);
const before = snapshots.length;
pending.tick();
assert.equal(snapshots.length, before);
assert.equal(scheduled.size, 0);
time = at("2027-01-02T00:00:00Z");
clock.resume();
assert.equal(snapshots.at(-1).active, null);
assert.equal(scheduled.size, 1);
const old = scheduled.values().next().value;
clock.resume();
old.tick();
assert.equal(scheduled.size, 1);
clock.pause();
assert.equal(scheduled.size, 0);

// Calendar code is independent of network, database, account storage, and production writes.
for (const url of ["./NativeSeasonCalendar.js", "./native-season-clock.ts", "./season-events.ts"]) {
  assert(!/\b(fetch|supabase|SecureStore|WebView|Linking|XMLHttpRequest)\b/i.test(bytes(url)), url);
}
assert.match(
  bytes("./News.js"),
  /<NativeSeasonCalendar\s+account=\{account\}\s+stackShortcuts=\{fontScale > 1\.25\}\s+onOpenPostfach=\{go \? \(\) => account\.current\(\) && go\("Postfach"\) : undefined\}\s*\/>/,
);
console.log(
  "Native season calendar: shared bytes, all seven annual boundaries and DST, pause/resume, stale timers and offline guards passed",
);
