const assert = require("node:assert/strict");

module.exports = async function ({
  load,
  render,
  reset,
  nodes,
  text,
  press,
  field,
  native,
  storage,
  cache,
  theme,
}) {
  const nativeKeys = ["Switch", "useColorScheme", "Vibration", "Alert"];
  const moduleKeys = ["./Universe", "./skies.json", "./Control"];
  const remember = (obj, keys) => keys.map((key) => [key, Object.hasOwn(obj, key), obj[key]]);
  const restore = (obj, entries) => {
    for (const [key, had, value] of entries) {
      if (had) obj[key] = value;
      else delete obj[key];
    }
  };
  const oldNative = remember(native, nativeKeys);
  const oldModules = remember(cache, moduleKeys);
  native.Switch = "Switch";
  native.useColorScheme = () => "dark";
  native.Vibration = { vibrate() {} };
  native.Alert = { alert() {} };
  cache["./Universe"] = { Universe: "Universe" };
  cache["./skies.json"] = {};
  const { Control, useControl } = load("./Control");
  const owner = "spaces-test-owner";
  let live = true;
  let c;
  const account = { owner, current: () => live };
  function App() {
    c = useControl(owner, account);
    return Control({ control: c, uid: owner, go() {} });
  }
  for (const light of [false, true]) {
    reset();
    theme(light);
    live = true;
    storage.delete("alo.control." + owner);
    render(App, {});
    await new Promise((resolve) => setImmediate(resolve));
    render(App, {});
    assert(c.ready);
    c.show("Werkzeuge/Spaces");
    c.save({ mode: light ? "light" : "dark" });
    let tree = render(App, {});
    assert(text(tree).includes("Alo Spaces"));
    assert(text(tree).includes("Web-Synchronisierung"));
    press(tree, "Space Gym");
    tree = render(App, {});
    assert(text(tree).includes("Aktiv: Gym"));
    press(tree, "Space Zeiten");
    tree = render(App, {});
    assert.equal(c.panel, "Werkzeuge/Spaces/Zeiten");
    field(tree, "Start Gym", "16:30");
    tree = render(App, {});
    press(tree, "Speichern");
    tree = render(App, {});
    assert.equal(c.panel, "Werkzeuge/Spaces");
    assert.equal(c.schedule.starts.gym, 990);
    await new Promise((resolve) => setImmediate(resolve));
    const key = "alo.control." + owner;
    const saved = storage.get(key);
    assert.equal(JSON.parse(saved).schedule.chosen, "gym");
    assert.equal(JSON.parse(saved).schedule.starts.gym, 990);
    const stale = nodes(
      tree,
      (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Space Nacht",
    )[0];
    assert(stale);
    live = false;
    stale.props.onPress();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(storage.get(key), saved);
    assert.equal(render(App, {}), null);
  }
  reset();
  storage.delete("alo.control." + owner);
  restore(native, oldNative);
  restore(cache, oldModules);
};
