const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
module.exports = async ({ load, render, reset, nodes, text, press, dimensions, theme }) => {
  const { findSavedRecords, readSavedSearch, savedSearchQueryValid } =
    load("./native-saved-search");
  const { NativePrivateSearch } = load("./NativeSavedSearch");
  const owner = "00000000-0000-4000-8000-000000000311",
    other = "00000000-0000-4000-8000-000000000312";
  const current = () => true;
  const keys = [
    "prompts",
    "inbox",
    "travel",
    "board",
    "shopping",
    "countdown",
    "cards",
    "study",
    "grades",
  ];
  const fixtures = {
    prompts: [{ title: "Vorlage", text: "Kein Treffer" }],
    inbox: [{ title: "Fahrkarte", text: "Urlaub", tag: "Reise" }],
    travel: [{ title: "Nächste Reise", text: "Koffer · privates Ticket 123" }],
    board: [{ title: "Kofferplan", text: "Geheimnotiz", strokes: [] }],
    shopping: [{ name: "Käse" }],
    countdown: [{ title: "Urlaub", date: "2027-07-01" }],
    cards: [{ front: "Deutsch", back: "Koffer", deck: "Schule" }],
    study: [{ title: "Mathe", deck: "Allgemein" }],
    grades: [{ subject: "Mathe", value: 2 }],
  };
  assert(savedSearchQueryValid("Käse"));
  assert(!savedSearchQueryValid(" "));
  assert(!savedSearchQueryValid("a"));
  assert(!savedSearchQueryValid("a\n"));
  assert(!savedSearchQueryValid("a".repeat(121)));
  const h = findSavedRecords("travel", fixtures.travel, "Koffer");
  assert.deepEqual(h, [
    {
      key: "travel.0",
      tool: "travel",
      source: "Offline-Reisemappe",
      title: "Nächste Reise",
      match: "Inhalt",
    },
  ]);
  assert(!JSON.stringify(h).includes("privates Ticket"));
  assert.equal(findSavedRecords("shopping", fixtures.shopping, "Kaese").length, 1);
  assert.throws(() => findSavedRecords("travel", Array(51).fill(fixtures.travel[0]), "Koffer"));
  assert.throws(() => findSavedRecords("capsule", [{ title: "Koffer", text: "sealed" }], "Koffer"));
  let calls = [];
  const sources = Object.fromEntries(
    keys.map((k) => [
      k,
      async (uid, guard) => {
        calls.push([k, uid]);
        assert(guard());
        return fixtures[k];
      },
    ]),
  );
  const hits = await readSavedSearch(sources, owner, current, "Koffer");
  assert.equal(hits.status, "ready");
  assert.equal(hits.total, 3);
  assert.equal(hits.hits[0].tool, "board");
  assert(!JSON.stringify(hits).includes("privates Ticket"));
  assert.equal(calls.length, 9);
  assert(calls.every((c) => c[1] === owner));
  calls = [];
  assert.equal((await readSavedSearch(sources, owner, () => false, "Koffer")).status, "stale");
  assert.equal(calls.length, 0);
  assert.equal((await readSavedSearch(sources, null, current, "Koffer")).status, "stale");
  assert.equal((await readSavedSearch(sources, owner, current, "x")).status, "invalid");
  const partial = await readSavedSearch(
    {
      ...sources,
      travel: async () => {
        throw Error("broken");
      },
    },
    owner,
    current,
    "Koffer",
  );
  assert.equal(partial.status, "partial");
  assert.equal(partial.unavailable, 1);
  assert.equal(partial.total, 2);
  assert.equal(
    (
      await readSavedSearch(
        Object.fromEntries(
          keys.map((k) => [
            k,
            async () => {
              throw Error();
            },
          ]),
        ),
        owner,
        current,
        "Koffer",
      )
    ).status,
    "failed",
  );
  assert.equal(
    (await readSavedSearch({ ...sources, capsule: async () => [] }, owner, current, "Koffer"))
      .status,
    "failed",
  );
  const settle = () => new Promise((r) => setImmediate(r));
  for (const width of [320, 390, 768])
    for (const light of [false, true]) {
      reset();
      dimensions({ width, height: 800, fontScale: 1 });
      theme(light);
      let query = "Koffer",
        actualOwner = owner,
        epoch = 1,
        visible = true,
        opened = [];
      const props = () => ({
        query,
        lease: { owner: actualOwner, epoch, current: () => visible },
        inputs: sources,
        openTool: (id) => opened.push(id),
      });
      const screen = () => render(NativePrivateSearch, props());
      calls = [];
      let t = screen();
      assert.equal(calls.length, 0);
      assert(text(t).includes("Nur nach deinem Klick"));
      press(t, "In Geräteeinträgen suchen");
      await settle();
      t = screen();
      assert.equal(calls.length, 9);
      assert(text(t).includes("3 Treffer"));
      assert(text(t).includes("Nächste Reise"));
      assert(!text(t).includes("privates Ticket"));
      press(t, "Nächste Reise · Offline-Reisemappe öffnen");
      assert.deepEqual(opened, ["travel"]);
      const old = t;
      query = "Kaese";
      calls = [];
      t = screen();
      assert(!text(t).includes("Nächste Reise"));
      assert.equal(calls.length, 0);
      // Stale hit must not navigate after query changed.
      press(old, "Nächste Reise · Offline-Reisemappe öffnen");
      assert.deepEqual(opened, ["travel"]);
      press(t, "In Geräteeinträgen suchen");
      await settle();
      t = screen();
      assert(text(t).includes("Käse"));
      actualOwner = other;
      epoch = 2;
      calls = [];
      t = screen();
      assert(!text(t).includes("Käse"));
      assert.equal(calls.length, 0);
      visible = false;
      assert.equal(screen(), null);
    }
  reset();
  let resolve;
  const gate = new Promise((r) => {
    resolve = r;
  });
  let q = "Koffer",
    o = owner,
    e = 1;
  const delayed = { ...sources, travel: () => gate };
  const screen = () =>
    render(NativePrivateSearch, {
      query: q,
      lease: { owner: o, epoch: e, current },
      inputs: delayed,
    });
  let pending = screen();
  press(pending, "In Geräteeinträgen suchen");
  o = other;
  e = 2;
  screen();
  resolve(fixtures.travel);
  await settle();
  pending = screen();
  assert(!text(pending).includes("Nächste Reise"));
  assert(text(pending).includes("In Geräteeinträgen suchen"));
  reset();
  const index = fs.readFileSync(path.join(__dirname, "Spotlight.js"), "utf8");
  assert(index.includes("NativePrivateSearch") && index.includes('onOpen("Werkzeuge", id)'));
  console.log(
    "Saved search: nine explicitly private local tool sources, no auto read or raw body disclosure, partial errors, account/query invalidation and 320/390/768 both themes",
  );
};
