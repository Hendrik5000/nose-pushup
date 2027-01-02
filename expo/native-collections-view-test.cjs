const assert = require("node:assert/strict");
module.exports = async ({
  load,
  render,
  reset,
  nodes,
  text,
  press,
  field,
  tools,
  dimensions,
  theme,
}) => {
  const { createPromptShelf } = load("./native-prompt-shelf");
  const { collectionFolders, collectionNotes, moveCollectionNote } = load("./native-collections");
  const { NativeCollections } = load("./NativeCollections");
  const map = new Map(),
    storage = {
      getItemAsync: async (k) => map.get(k) ?? null,
      setItemAsync: async (k, v) => map.set(k, v),
    };
  const shelf = createPromptShelf(storage, "inbox");
  const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
  const first = { id: id(701), version: "", title: "Zebra", text: "Eigene Reise", tag: "Reise" },
    second = { id: id(702), version: "", title: "Apfel", text: "Eigene Schule", tag: "Schule" },
    third = { id: id(703), version: "", title: "Ohne", text: "eigene Notiz", tag: "" };
  for (const [i, row] of [first, second, third].entries())
    await shelf.change("a", () => true, row, id(710 + i));
  await shelf.change(
    "b",
    () => true,
    { ...first, title: "Fremde Notiz", text: "Fremder Text" },
    id(720),
  );
  const existing = await shelf.read("a", () => true);
  assert.deepEqual(collectionFolders(existing), [
    ["", 1],
    ["Reise", 1],
    ["Schule", 1],
  ]);
  assert.deepEqual(
    collectionNotes(existing, null, "eigene", "title").map((x) => x.title),
    ["Apfel", "Ohne", "Zebra"],
  );
  assert.deepEqual(
    collectionNotes(existing, "Reise", "zeb", "recent").map((x) => x.id),
    [first.id],
  );
  assert.throws(() => collectionNotes(existing, null, "", "invalid"));
  let active = true,
    nav = [];
  const props = {
    tone: tools(180, false),
    uid: "a",
    current: () => active,
    store: shelf,
    openTool: (id) => nav.push(id),
  };
  const tick = () => new Promise((r) => setImmediate(r));
  const mount = async (p) => {
    render(NativeCollections, p);
    await tick();
    return render(NativeCollections, p);
  };
  for (const width of [320, 390, 768])
    for (const light of [false, true]) {
      reset();
      dimensions({ width, height: 800, fontScale: 1.5 });
      theme(light);
      let view = await mount(props);
      assert(text(view).includes("3 Notizen"));
      assert(!text(view).includes("Fremde Notiz"));
      press(view, "Ordner Reise");
      view = render(NativeCollections, props);
      assert(text(view).includes("Zebra"));
      assert(!text(view).includes("Apfel"));
      field(view, "Notizen filtern", "nicht da");
      view = render(NativeCollections, props);
      assert(text(view).includes("Keine Treffer."));
      field(view, "Notizen filtern", "");
      view = render(NativeCollections, props);
      press(view, "Alle Notizen (3)");
      view = render(NativeCollections, props);
      press(view, "Titel A–Z");
      view = render(NativeCollections, props);
      assert(text(view).indexOf("Apfel") < text(view).indexOf("Zebra"));
      press(view, "Schnell speichern");
      assert.equal(nav.pop(), "capture");
    }
  reset();
  let view = await mount(props);
  press(view, "Zebra verschieben");
  view = render(NativeCollections, props);
  field(view, "Zielordner", "Neuer Ordner");
  view = render(NativeCollections, props);
  press(view, "Notiz verschieben");
  await tick();
  view = render(NativeCollections, props);
  assert(text(view).includes("Notiz verschoben."));
  const updated = await shelf.read("a", () => true),
    z = updated.find((x) => x.id === first.id);
  assert.equal(z.tag, "Neuer Ordner");
  assert.equal(z.text, first.text);
  assert.equal(z.id, first.id);
  assert.notEqual(z.version, existing.find((x) => x.id === first.id).version);
  assert.equal((await shelf.read("b", () => true))[0].title, "Fremde Notiz");
  await assert.rejects(
    moveCollectionNote(
      shelf,
      "a",
      () => true,
      existing.find((x) => x.id === first.id),
      "Alt",
      id(721),
    ),
  );
  assert.equal(
    (await shelf.read("a", () => true)).find((x) => x.id === first.id).tag,
    "Neuer Ordner",
  );
  press(view, "Zebra verschieben");
  view = render(NativeCollections, props);
  field(view, "Zielordner", "Nicht speichern");
  view = render(NativeCollections, props);
  const old = nodes(
    view,
    (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Notiz verschieben",
  )[0].props.onPress;
  active = false;
  assert.equal(render(NativeCollections, props), null);
  old();
  await tick();
  assert.equal(
    (await shelf.read("a", () => true)).find((x) => x.id === first.id).tag,
    "Neuer Ordner",
  );
  active = true;
  view = await mount({ ...props, uid: "b" });
  assert(text(view).includes("Fremde Notiz"));
  assert(!text(view).includes("Eigene Reise"));
  reset();
  dimensions({ width: 390, height: 800, fontScale: 1 });
  theme(false);
  console.log(
    "Collections: owner-scoped same shelf, filter/sort, exact mutation/revision, stale handlers and 320/390/768 both themes passed",
  );
};
