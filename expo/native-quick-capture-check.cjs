const assert = require("node:assert/strict");
module.exports = async ({
  load,
  render,
  reset,
  nodes,
  text,
  press,
  field,
  dimensions,
  theme,
  tools,
}) => {
  const { captureDraft } = load("./native-quick-capture");
  const { NativeQuickCapture } = load("./NativeQuickCapture");
  const { inboxShelf } = load("./NativePromptShelf");
  const owner = "00000000-0000-4000-8000-000000000841";
  const other = "00000000-0000-4000-8000-000000000842";
  const empty = { title: "", text: "", url: "", tag: "" };
  const draft = {
    ...empty,
    title: "Notiz",
    text: "Meine Notiz\nzweite Zeile",
    url: "https://example.test/a?b=c",
    tag: "Reise",
  };
  assert.deepEqual(captureDraft(draft).entry, {
    title: "Notiz",
    text: "Meine Notiz\nzweite Zeile\n\nhttps://example.test/a?b=c",
    tag: "Reise",
  });
  assert.equal(captureDraft(empty).valid, false);
  assert.equal(captureDraft({ ...empty, url: "https://example.test" }).entry.title, "Unbenannt");
  for (const url of [
    "https://",
    "javascript:alert(1)",
    "https://u:p@example.test",
    "https://example.test/ a",
    "https://example.test\\@evil.test",
  ])
    assert(!captureDraft({ ...draft, url }).valid, url);
  assert(!captureDraft({ ...draft, title: "X".repeat(151) }).valid);
  assert(!captureDraft({ ...draft, tag: "X".repeat(61) }).valid);
  assert(!captureDraft({ ...draft, title: "A\nB" }).valid);
  assert(!captureDraft({ ...draft, text: "X".repeat(2000) }).valid);
  assert(captureDraft({ ...empty, text: "X".repeat(2000) }).valid);
  const control = (view, label) =>
    nodes(view, (n) => n.type === "Pressable" && n.props.accessibilityLabel === label)[0];
  const value = (view, label) =>
    nodes(view, (n) => n.type === "TextInput" && n.props.accessibilityLabel === label)[0].props
      .value;
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  let allowed = true,
    opened = [];
  const props = {
    tone: tools(0, false),
    uid: owner,
    current: () => allowed,
    openTool: (id) => opened.push(id),
  };
  const screen = (p = props) => render(NativeQuickCapture, p);
  reset();
  screen();
  let view = screen();
  assert(control(view, "In Schnellablage speichern").props.disabled);
  const oldOpen = control(view, "Sharebox öffnen").props.onPress;
  const oldCollectionsOpen = control(view, "Sammlungen öffnen").props.onPress;
  field(view, "Ablage Text", "Notiz");
  oldOpen();
  oldCollectionsOpen();
  assert.deepEqual(opened, [], "old empty-form callback cannot discard a draft");
  view = screen();
  const oldSave = control(view, "In Schnellablage speichern").props.onPress;
  field(view, "Ablage Link", "https://example.test");
  oldSave();
  assert.deepEqual(
    await inboxShelf.read(owner, () => true),
    [],
    "old save must not omit new text/link",
  );
  view = screen();
  field(view, "Ablage Titel", "Reise");
  field(view, "Ablage Ordner", "Planung");
  view = screen();
  assert(control(view, "Sharebox öffnen").props.disabled);
  assert(control(view, "Sammlungen öffnen").props.disabled);
  const save = control(view, "In Schnellablage speichern").props.onPress;
  save();
  save();
  await settle();
  view = screen();
  const rows = await inboxShelf.read(owner, () => true);
  assert.equal(rows.length, 1, "duplicate press saves only once");
  assert.equal(rows[0].title, "Reise");
  assert.equal(rows[0].text, "Notiz\n\nhttps://example.test");
  assert.equal(rows[0].tag, "Planung");
  assert.equal(value(view, "Ablage Text"), "");
  assert(text(view).includes("in deiner Sharebox".replace("in", "In")));
  assert.deepEqual(await inboxShelf.read(other, () => true), []);
  press(view, "Sharebox öffnen");
  press(view, "Sammlungen öffnen");
  assert.deepEqual(opened, ["inbox", "collections"]);
  field(view, "Ablage Text", "Nicht übertragen");
  view = screen();
  const stale = control(view, "In Schnellablage speichern").props.onPress;
  allowed = false;
  stale();
  oldCollectionsOpen();
  assert.deepEqual(opened, ["inbox", "collections"]);
  assert.equal(screen(), null);
  allowed = true;
  screen({ ...props, uid: other });
  view = screen({ ...props, uid: other });
  assert.equal(value(view, "Ablage Text"), "");
  stale();
  assert.equal((await inboxShelf.read(owner, () => true)).length, 1);
  assert.deepEqual(await inboxShelf.read(other, () => true), []);
  // Delayed save fails closed after account switch, and stale completion cannot change new draft.
  reset();
  let release,
    requests = 0;
  const delayed = {
    change: async (uid, current) => {
      requests++;
      await new Promise((resolve) => {
        release = resolve;
      });
      assert.equal(current(), false);
      throw Error("old lease");
    },
  };
  const old = { ...props, store: delayed };
  screen(old);
  view = screen(old);
  field(view, "Ablage Text", "Alter Entwurf");
  view = screen(old);
  press(view, "In Schnellablage speichern");
  const next = { ...old, uid: other };
  screen(next);
  view = screen(next);
  field(view, "Ablage Text", "Neuer Entwurf");
  release();
  await settle();
  view = screen(next);
  assert.equal(value(view, "Ablage Text"), "Neuer Entwurf");
  assert(!text(view).includes("Nicht gespeichert"));
  assert.equal(requests, 1);
  reset();
  const failed = {
    ...props,
    store: {
      change: async () => {
        throw Error("full");
      },
    },
  };
  screen(failed);
  view = screen(failed);
  field(view, "Ablage Text", "Behalten");
  view = screen(failed);
  press(view, "In Schnellablage speichern");
  await settle();
  view = screen(failed);
  assert.equal(value(view, "Ablage Text"), "Behalten");
  assert(text(view).includes("Nicht gespeichert"));
  for (const width of [320, 390, 768])
    for (const light of [false, true]) {
      reset();
      dimensions({ width, height: 800, fontScale: 1.5 });
      theme(light);
      screen(props);
      view = screen(props);
      assert(text(view).includes("Neue Notiz"));
      assert(control(view, "In Schnellablage speichern").props.disabled);
      assert(text(view).includes("keine Web-Synchronisierung"));
    }
  reset();
  dimensions({ width: 390, height: 800, fontScale: 1 });
  theme(false);
  console.log(
    "Quick capture: actual same-owner Sharebox writes, safe URL/limits, no stale/duplicate write, failed draft retained, 320/390/768 both themes",
  );
};
