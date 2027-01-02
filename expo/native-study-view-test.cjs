const assert = require("node:assert/strict");
module.exports = async ({
  load,
  render,
  reset,
  text,
  nodes,
  press,
  field,
  dimensions,
  theme,
  tools,
}) => {
  const { NativeStudy } = load("./NativeStudy");
  const { nativeDailyStore: store } = load("./native-daily-store");
  const settle = () => new Promise((r) => setImmediate(r));
  const { validStudies } = load("./native-daily-tools");
  const row = {
    id: "00000000-0000-4000-8000-000000000001",
    title: "Mathe",
    deck: "Allgemein",
    endedAt: "2027-01-02T03:00:00.000Z",
    seconds: 62,
  };
  assert(validStudies([row]));
  for (const field of [
    { seconds: -1 },
    { seconds: 86401 },
    { endedAt: "2027-02-31T00:00:00.000Z" },
    { title: "" },
    { deck: "" },
    { id: "bad" },
  ])
    assert(!validStudies([{ ...row, ...field }]));
  assert(!validStudies([row, row]));

  for (const width of [320, 390, 768])
    for (const light of [false, true]) {
      reset();
      dimensions({ width, height: 800, fontScale: 1 });
      theme(light);
      const uid = "study-ui-" + width + "-" + light;
      let valid = true,
        time = 1000,
        opened = 0;
      const now = () => time,
        current = () => valid;
      await store.change(uid, "cards", current, () => [
        { deck: "Bio", front: "Frage A", back: "Antwort A" },
        { deck: "Bio", front: "Frage B", back: "Antwort B" },
      ]);
      const screen = () =>
        render(NativeStudy, {
          tone: tools(60, light),
          uid,
          current,
          now,
          openCards: () => opened++,
        });
      screen();
      await settle();
      let t = screen();
      assert(text(t).includes("Frage A"));
      assert(!text(t).includes("Antwort A"));
      press(t, "Bio");
      t = screen();
      press(t, "Antwort zeigen");
      t = screen();
      assert(text(t).includes("Antwort A"));
      press(t, "Gut");
      t = screen();
      assert(text(t).includes("Frage B"));
      assert(!text(t).includes("Antwort A"));
      field(t, "Aufgabe", "Mathe");
      t = screen();
      press(t, "Lernblock starten");
      t = screen();
      assert.equal(
        nodes(t, (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Aufgabe")[0].props
          .editable,
        false,
      );
      time += 62000;
      press(t, "Stopp und speichern");
      await settle();
      t = screen();
      const [r] = await store.read(uid, "study", current);
      assert.equal(r.title, "Mathe");
      assert.equal(r.deck, "Bio");
      assert.equal(r.seconds, 62);
      assert(text(t).includes("01:02"));
      assert(text(t).includes("Lernzeit gespeichert."));
      press(t, "Mathe löschen");
      await settle();
      t = screen();
      assert.deepEqual(await store.read(uid, "study", current), []);
      press(t, "Löschen rückgängig machen");
      await settle();
      t = screen();
      assert.equal((await store.read(uid, "study", current)).length, 1);
      press(t, "Lernblock starten");
      t = screen();
      time += 2000;
      press(t, "Lernblock verwerfen");
      t = screen();
      assert.equal((await store.read(uid, "study", current)).length, 1);
      assert.deepEqual(await store.read(uid + "-other", "study", current), []);
      valid = false;
      t = screen();
      assert.equal(t, null);
      assert.equal(opened, 0);
    }
  reset();
  console.log(
    "Study actual UI: card reveal/review, true elapsed save, delete/undo, discard and owner invalidation at 320/390/768 both themes",
  );
};
