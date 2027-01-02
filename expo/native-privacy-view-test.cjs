const assert = require("node:assert/strict");
module.exports = async function ({
  load,
  render,
  reset,
  nodes,
  text,
  press,
  tools,
  dimensions,
  theme,
  storage,
}) {
  const { NativePrivacy } = load("./NativePrivacy");
  const { collectNativeLocalExport, localExportShareable, validLocalExportSelection } =
    load("./native-local-export");
  const { createPromptShelf } = load("./native-prompt-shelf");
  const a = "00000000-0000-4000-8000-000000000001",
    b = "00000000-0000-4000-8000-000000000002",
    version = "00000000-0000-4000-8000-000000000003";
  let owner = a,
    reads = [],
    shares = [],
    settings = [],
    release;
  const now = () => new Date(2027, 0, 2, 12);
  const reader = (id) => async (uid, current) => {
    reads.push([id, uid]);
    assert(current());
    if (id === "body") throw Error("private diagnostic");
    if (id === "food")
      return new Promise((resolve) => {
        release = () => resolve([{ name: "private meal" }]);
      });
    return [{ title: "Private A", text: "never show in preview" }];
  };
  const readers = { prompts: reader("prompts"), body: reader("body"), food: reader("food") };
  assert(!validLocalExportSelection(["prompts", "prompts"]));
  assert(!validLocalExportSelection(["api-keys"]));
  const denied = await collectNativeLocalExport({
    uid: a,
    current: () => true,
    ids: ["api-keys"],
    readers,
    now,
  });
  assert.equal(denied, null);
  assert.equal(reads.length, 0);
  const key = "tools.prompts." + a;
  storage.set(key, JSON.stringify([{ id: a, version, title: "Example", text: "owner-local" }]));
  const actual = createPromptShelf({
    getItemAsync: async (k) => storage.get(k) ?? null,
    setItemAsync: async () => {
      throw Error("must not write");
    },
  });
  const actualExport = await collectNativeLocalExport({
    uid: a,
    current: () => true,
    ids: ["prompts"],
    readers: { prompts: actual.read },
    now,
  });
  assert.equal(actualExport.summary[0].count, 1);
  assert(JSON.parse(actualExport.payload).areas[0].rows[0].text === "owner-local");
  storage.delete(key);
  const tick = () => new Promise((resolve) => setImmediate(resolve));
  for (const light of [false, true])
    for (const width of [320, 390, 768]) {
      reset();
      theme(light);
      dimensions({ width, height: 800, fontScale: 1 });
      owner = a;
      reads = [];
      shares = [];
      settings = [];
      const props = {
        uid: a,
        current: () => owner === a,
        tone: tools(-70, light),
        localReaders: readers,
        now,
        share: async (value) => {
          shares.push(value);
        },
        openSettings: (id) => settings.push(id),
      };
      render(NativePrivacy, props);
      let tree = render(NativePrivacy, props);
      assert(text(tree).includes("Lokale Werkzeugdaten exportieren"));
      assert.equal(reads.length, 0);
      press(tree, "Aktivität mit Freunden teilen");
      assert.deepEqual(settings, ["privacy"]);
      press(tree, "Mira Prompt-Regal");
      tree = render(NativePrivacy, props);
      press(tree, "Körpermaße");
      tree = render(NativePrivacy, props);
      press(tree, "Export vorbereiten");
      await tick();
      tree = render(NativePrivacy, props);
      assert.deepEqual(reads, [
        ["prompts", a],
        ["body", a],
      ]);
      assert(text(tree).includes("1 Einträge"));
      assert(text(tree).includes("Nicht lesbar"));
      assert(!text(tree).includes("never show in preview"));
      assert.equal(shares.length, 0);
      const old = nodes(
        tree,
        (n) =>
          n.type === "Pressable" &&
          n.props.accessibilityLabel === "JSON im Android-Freigabedialog teilen",
      )[0];
      press(tree, "Körpermaße");
      tree = render(NativePrivacy, props);
      press(tree, "Körpermaße");
      tree = render(NativePrivacy, props);
      old.props.onPress();
      await tick();
      assert.equal(shares.length, 0);
      press(tree, "Export vorbereiten");
      await tick();
      tree = render(NativePrivacy, props);
      press(tree, "JSON im Android-Freigabedialog teilen");
      await tick();
      tree = render(NativePrivacy, props);
      assert.equal(shares.length, 1);
      const json = JSON.parse(shares[0]);
      assert.equal(json.scope, "selected-device-local-tools-only");
      assert.equal(json.areas[1].unavailable, true);
      assert(!shares[0].includes("private diagnostic"));
      assert(!shares[0].includes(a));
      press(tree, "Körpermaße");
      tree = render(NativePrivacy, props);
      press(tree, "Mira Prompt-Regal");
      tree = render(NativePrivacy, props);
      press(tree, "Essen-Tagebuch");
      tree = render(NativePrivacy, props);
      press(tree, "Export vorbereiten");
      await tick();
      assert(release);
      owner = b;
      const next = { ...props, uid: b, current: () => owner === b };
      render(NativePrivacy, next);
      release();
      await tick();
      tree = render(NativePrivacy, next);
      assert(!text(tree).includes("Exportvorschau"));
      assert(!text(tree).includes("private meal"));
      assert.equal(shares.length, 1);
      assert(!localExportShareable(actualExport, b, () => true, ["prompts"]));
    }
  reset();
  // Actual production readers: explicitly chosen daily areas use the same
  // serialized device store, and never expose the other account or other area.
  const { nativeDailyStore } = load("./native-daily-store");
  const planId = "00000000-0000-4000-8000-000000000033";
  const meal = {
    id: planId,
    title: "Owner lesson",
    kind: "lesson",
    day: "2027-01-02",
    start: "09:00",
    end: "10:00",
  };
  await nativeDailyStore.change(
    a,
    "freetime",
    () => true,
    () => [meal],
  );
  await nativeDailyStore.change(
    b,
    "freetime",
    () => true,
    () => [{ ...meal, title: "Foreign lesson" }],
  );
  await nativeDailyStore.change(
    a,
    "shopping",
    () => true,
    () => [{ name: "Unselected private item", done: false }],
  );
  owner = a;
  shares = [];
  const realProps = {
    uid: a,
    current: () => owner === a,
    tone: tools(-70, false),
    now,
    share: async (v) => {
      shares.push(v);
    },
  };
  render(NativePrivacy, realProps);
  let actualTree = render(NativePrivacy, realProps);
  assert(text(actualTree).includes("Alltag, Schule und Training"));
  press(actualTree, "Freie Zeit");
  actualTree = render(NativePrivacy, realProps);
  press(actualTree, "Export vorbereiten");
  await tick();
  actualTree = render(NativePrivacy, realProps);
  assert(!text(actualTree).includes("Owner lesson"));
  assert.equal(shares.length, 0);
  press(actualTree, "JSON im Android-Freigabedialog teilen");
  await tick();
  assert.equal(shares.length, 1);
  const scope = JSON.parse(shares[0]);
  assert.deepEqual(scope.areas, [{ id: "freetime", rows: [meal] }]);
  assert(!shares[0].includes("Foreign lesson") && !shares[0].includes("Unselected private item"));
  storage.delete("tools.daily.freetime." + a);
  storage.delete("tools.daily.freetime." + b);
  storage.delete("tools.daily.shopping." + a);
  reset();
};
