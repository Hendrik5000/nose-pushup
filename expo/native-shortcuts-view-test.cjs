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
  const { shortcutPayload, validShortcutPayload, executeNativeShortcut } = load(
    "./native-shortcut-definition",
  );
  const { NativeShortcuts } = load("./NativeShortcuts");
  const map = new Map(),
    storage = {
      getItemAsync: async (k) => map.get(k) ?? null,
      setItemAsync: async (k, v) => map.set(k, v),
    };
  const shelf = createPromptShelf(storage, "shortcuts");
  const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
  assert.equal(shortcutPayload("Test", "training", ""), null);
  assert.equal(shortcutPayload("Test", "mira", " "), null);
  assert.deepEqual(shortcutPayload("Heute", "today", ""), {
    title: "Heute",
    tag: "today",
    text: "",
  });
  assert.equal(shortcutPayload("A".repeat(101), "capture", ""), null);
  assert.equal(validShortcutPayload({ title: "A", tag: "capture", text: "hidden prompt" }), false);
  assert.deepEqual(shortcutPayload(" Test ", "capture", "hidden prompt"), {
    title: "Test",
    tag: "capture",
    text: "",
  });
  const row = { ...shortcutPayload("Meine Sammlung", "collections", ""), id: id(701), version: "" };
  await shelf.change("a", () => true, row, id(710));
  await shelf.change("b", () => true, { ...row, title: "Nur B" }, id(711));
  const [stored] = await shelf.read("a", () => true);
  const old = stored;
  let active = true,
    nav = [],
    mira = [];
  const props = {
    tone: tools(180, false),
    uid: "a",
    current: () => active,
    store: shelf,
    openTool: (id) => nav.push(id),
    openMira: (prompt) => {
      mira.push(prompt);
      return "ready";
    },
  };
  const tick = () => new Promise((r) => setImmediate(r));
  const mount = async (p) => {
    render(NativeShortcuts, p);
    await tick();
    return render(NativeShortcuts, p);
  };
  for (const width of [320, 390, 768])
    for (const light of [false, true]) {
      reset();
      dimensions({ width, height: 800, fontScale: 1.5 });
      theme(light);
      let view = await mount(props);
      assert(text(view).includes("Meine Sammlung"));
      assert(!text(view).includes("Nur B"));
      press(view, "Meine Sammlung ausführen");
      await tick();
      assert.equal(nav.pop(), "collections");
      field(view, "Schnellaktionen durchsuchen", "unbekannt");
      view = render(NativeShortcuts, props);
      assert(text(view).includes("Keine Treffer."));
      field(view, "Schnellaktionen durchsuchen", "");
      view = render(NativeShortcuts, props);
      press(view, "Filter Schnell speichern");
      view = render(NativeShortcuts, props);
      assert(text(view).includes("Keine Treffer."));
    }
  reset();
  let view = await mount(props);
  press(view, "Neue Aktion");
  view = render(NativeShortcuts, props);
  field(view, "Schnellaktion Name", "Mira Test");
  press(view, "Ablauf Mira-Frage vorbereiten");
  view = render(NativeShortcuts, props);
  field(view, "Schnellaktion Mira-Frage", "Nur Entwurf");
  view = render(NativeShortcuts, props);
  const button = (v, label) =>
    nodes(v, (n) => n.type === "Pressable" && n.props.accessibilityLabel === label)[0];
  const save = button(view, "Schnellaktion anlegen").props.onPress;
  save();
  save();
  await tick();
  view = render(NativeShortcuts, props);
  assert.equal((await shelf.read("a", () => true)).length, 2);
  assert.deepEqual(mira, []);
  press(view, "Mira Test ausführen");
  await tick();
  assert.deepEqual(mira, ["Nur Entwurf"]);
  view = render(NativeShortcuts, props);
  press(view, "Mira Test duplizieren");
  await tick();
  view = render(NativeShortcuts, props);
  assert(text(view).includes("Kopie als Entwurf geöffnet"));
  assert.equal((await shelf.read("a", () => true)).length, 2);
  const oldInput = nodes(
    view,
    (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Schnellaktion Name",
  )[0].props.onChangeText;
  press(view, "Abbrechen");
  view = render(NativeShortcuts, props);
  press(view, "Neue Aktion");
  view = render(NativeShortcuts, props);
  oldInput("Falscher Entwurf");
  view = render(NativeShortcuts, props);
  assert.equal(
    nodes(
      view,
      (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Schnellaktion Name",
    )[0].props.value,
    "",
  );
  press(view, "Abbrechen");
  view = render(NativeShortcuts, props);
  press(view, "Mira Test löschen");
  await tick();
  view = render(NativeShortcuts, props);
  assert.equal((await shelf.read("a", () => true)).length, 1);
  press(view, "Rückgängig");
  await tick();
  view = render(NativeShortcuts, props);
  assert.equal((await shelf.read("a", () => true)).length, 2);
  await shelf.change("a", () => true, { ...stored, title: "Neuer Name" }, id(712));
  assert.equal(
    await executeNativeShortcut({
      store: shelf,
      owner: "a",
      current: () => true,
      row: old,
      openTool: (id) => nav.push(id),
    }),
    "stale",
  );
  assert.equal(nav.length, 0);
  assert.equal((await shelf.read("b", () => true))[0].title, "Nur B");
  active = false;
  assert.equal(render(NativeShortcuts, props), null);
  active = true;
  view = await mount({ ...props, uid: "b" });
  assert(text(view).includes("Nur B"));
  assert(!text(view).includes("Nur Entwurf"));
  await assert.rejects(
    shelf.change("a", () => true, { ...row, id: id(721), tag: "training" }, id(722)),
  );
  assert.equal(map.has("tools.shortcuts.a"), true);
  assert.equal(map.has("tools.inbox.a"), false);
  reset();
  dimensions({ width: 390, height: 800, fontScale: 1 });
  theme(false);
  console.log(
    "Shortcuts: real local shelf, owner/revision, draft-only Mira, launch allowlist, clone/undo and 320/390/768 both themes passed",
  );
};
