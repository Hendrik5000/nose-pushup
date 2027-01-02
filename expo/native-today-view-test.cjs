const assert = require("node:assert/strict");
module.exports = async ({ load, render, reset, nodes, text, press, tools, dimensions, theme }) => {
  const { NativeToday } = load("./NativeToday");
  const { calendarDay, TODAY_COLUMNS } = load("./native-today");
  const owner = "00000000-0000-4000-8000-000000000001",
    other = "00000000-0000-4000-8000-000000000002";
  let active = true,
    nav = [],
    calls = 0,
    user = owner;
  const day = calendarDay();
  let rows = [
    {
      user_id: owner,
      id: "task1",
      kind: "task",
      deleted: false,
      title: "Nur eigene Aufgabe",
      done: false,
      due: day,
      priority: "high",
      wait: null,
    },
  ];
  const client = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: user, is_anonymous: false } } } }),
    },
    from(table) {
      assert.equal(table, "alo_records");
      calls++;
      const chain = {
        select(c) {
          assert.equal(c, TODAY_COLUMNS);
          return chain;
        },
        eq(k, v) {
          assert.equal(v, { user_id: user, kind: "task", deleted: false }[k]);
          return chain;
        },
        order() {
          return chain;
        },
        range() {
          return Promise.resolve({ data: rows, error: null });
        },
      };
      return chain;
    },
  };
  const props = () => ({
    tone: tools(180, false),
    uid: user,
    current: () => active,
    client,
    openTool: (id) => nav.push(id),
  });
  const tick = () => new Promise((r) => setImmediate(r));
  const mount = () => {
    render(NativeToday, props());
    return render(NativeToday, props());
  };
  try {
    for (const width of [320, 390, 768])
      for (const light of [false, true]) {
        reset();
        dimensions({ width, height: 800, fontScale: 1.5 });
        theme(light);
        let count = calls;
        let view = mount();
        assert(
          nodes(
            view,
            (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Kontodaten laden",
          ).length === 1,
        );
        assert(!text(view).includes("Nur eigene Aufgabe"));
        assert.equal(calls, count);
        press(view, "Kontodaten laden");
        await tick();
        view = render(NativeToday, props());
        assert(text(view).includes("Nur eigene Aufgabe"));
        assert(text(view).includes("Priorität Hoch"));
        assert.equal(calls, count + 1);
        press(view, "Aufgaben Bald");
        view = render(NativeToday, props());
        assert(!text(view).includes("Nur eigene Aufgabe"));
        press(view, "Aufgaben Alle");
        view = render(NativeToday, props());
        assert(text(view).includes("Nur eigene Aufgabe"));
        press(view, "Sammlungen öffnen");
        assert.equal(nav.pop(), "collections");
      }
    reset();
    let view = mount();
    press(view, "Kontodaten laden");
    await tick();
    view = render(NativeToday, props());
    const stale = nodes(
      view,
      (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Kontodaten neu laden",
    )[0].props.onPress;
    user = other;
    rows = [{ ...rows[0], user_id: other, title: "Nur anderes Konto" }];
    view = mount();
    assert(!text(view).includes("Nur eigene Aufgabe"));
    const count = calls;
    stale();
    await tick();
    assert.equal(calls, count);
    press(view, "Kontodaten laden");
    await tick();
    view = render(NativeToday, props());
    assert(text(view).includes("Nur anderes Konto"));
    active = false;
    assert.equal(render(NativeToday, props()), null);
  } finally {
    reset();
    dimensions({ width: 390, height: 800, fontScale: 1 });
    theme(false);
  }
  console.log(
    "Today actual UI: explicit account read, group filter, no cross-owner rows, 320/390/768 both themes",
  );
};
