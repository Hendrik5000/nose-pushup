import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const html = readFileSync("private-game-preview/neon-starfighter.html", "utf8");
const script = /<script>(.*)<\/script>/s.exec(html)?.[1];
assert.ok(script);

type Handler = (event: Record<string, unknown>) => void;
function sandbox() {
  const events = new Map<string, Handler[]>();
  const documentEvents = new Map<string, Handler[]>();
  const elements = new Map<string, ReturnType<typeof element>>();
  const captures = new Set<number>();
  let focused: unknown = null;
  const gradient = { addColorStop() {} };
  const canvas = new Proxy<Record<string, unknown>>(
    {},
    {
      get(target, key) {
        if (key in target) return target[key as string];
        if (key === "createLinearGradient" || key === "createRadialGradient") return () => gradient;
        if (key === "measureText") return () => ({ width: 42 });
        return () => {};
      },
      set(target, key, value) {
        target[key as string] = value;
        return true;
      },
    },
  );
  function element() {
    const attrs = new Map<string, string>();
    const classes = new Set<string>();
    const listeners = new Map<string, Handler[]>();
    const node = {
      textContent: "",
      innerHTML: "",
      className: "",
      hidden: false,
      disabled: false,
      value: "",
      focus() {
        focused = node;
      },
      width: 0,
      height: 0,
      style: {} as Record<string, string>,
      attrs,
      listeners,
      setAttribute(k: string, v: string) {
        attrs.set(k, v);
      },
      classList: {
        add(...names: string[]) {
          for (const n of names) classes.add(n);
        },
        remove(...names: string[]) {
          for (const n of names) classes.delete(n);
        },
        toggle(n: string, force?: boolean) {
          const v = force ?? !classes.has(n);
          if (v) classes.add(n);
          else classes.delete(n);
          return v;
        },
        contains(n: string) {
          return classes.has(n);
        },
      },
      appendChild() {},
      addEventListener(k: string, fn: Handler) {
        const f = listeners.get(k) ?? [];
        f.push(fn);
        listeners.set(k, f);
      },
      getContext() {
        return canvas;
      },
      getBoundingClientRect() {
        return { width: 400, height: 600, left: 0, top: 0 };
      },
      setPointerCapture(id: number) {
        captures.add(id);
      },
      releasePointerCapture(id: number) {
        captures.delete(id);
      },
      hasPointerCapture(id: number) {
        return captures.has(id);
      },
    };
    return node;
  }
  function get(id: string) {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id)!;
  }
  const document = {
    hidden: false,
    querySelector: get,
    createElement: () => element(),
    addEventListener: (k: string, fn: Handler) => {
      const f = documentEvents.get(k) ?? [];
      f.push(fn);
      documentEvents.set(k, f);
    },
  };
  const context = vm.createContext({
    document,
    window: { devicePixelRatio: 1 },
    performance: { now: () => 1000 },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    setTimeout: () => 1,
    clearTimeout: () => {},
    addEventListener: (k: string, fn: Handler) => {
      const f = events.get(k) ?? [];
      f.push(fn);
      events.set(k, f);
    },
  });
  const injected = script!.replace(
    /\}\)\(\);\s*$/,
    "globalThis.game={beginRun,endRun,toHangar,startHack,tryHack,fireEmp,togglePause,frame,updateHud,repairShield,setClass,setEmp(v){emp=v;updateHud()},setShield(v){shield=v;updateHud()},setScore(v){score=v},setHack(v){hack=v},snapshot(){return {state,paused,x:ship.x,y:ship.y,emp,shield,maxShield,credits:session.credits,hack: hack?{...hack}:null,keys:[...keys],activePointerId}}};})();",
  );
  assert.notEqual(injected, script);
  vm.runInContext(injected, context);
  const g = context.game as {
    beginRun(): void;
    endRun(): void;
    toHangar(): void;
    startHack(): void;
    tryHack(): void;
    fireEmp(): void;
    togglePause(): void;
    frame(t: number): void;
    updateHud(): void;
    repairShield(): void;
    setClass(name: string): void;
    setEmp(v: number): void;
    setShield(v: number): void;
    setScore(v: number): void;
    setHack(v: Record<string, unknown>): void;
    snapshot(): {
      state: string;
      paused: boolean;
      x: number;
      y: number;
      emp: number;
      shield: number;
      maxShield: number;
      credits: number;
      hack: { done: boolean; left: number } | null;
      keys: string[];
      activePointerId: number | null;
    };
  };
  function key(k: string, extra: Record<string, unknown> = {}) {
    let prevented = false;
    const event = {
      key: k,
      preventDefault: () => {
        prevented = true;
      },
      ...extra,
    };
    for (const fn of events.get("keydown") ?? []) fn(event);
    return prevented;
  }
  function emit(k: string, event: Record<string, unknown> = {}) {
    for (const fn of events.get(k) ?? []) fn(event);
  }
  function pointer(k: string, event: Record<string, unknown>) {
    for (const fn of get("#stage").listeners.get(k) ?? []) fn(event);
  }
  function visibility(hidden: boolean) {
    document.hidden = hidden;
    for (const fn of documentEvents.get("visibilitychange") ?? []) fn({});
  }
  return { g, key, emit, pointer, visibility, get, captures, focused: () => focused };
}

test("pilot typing is unaffected; game pause clears held controls and prevents EMP while paused", () => {
  const t = sandbox();
  const g = t.g;
  assert.equal(t.key(" ", { target: { closest: () => ({}) } }), false);
  assert.equal(t.key("Enter", { target: { closest: () => ({}) } }), false);
  assert.equal(g.snapshot().state, "menu");
  g.beginRun();
  t.key("W");
  assert.ok(g.snapshot().keys.includes("w"));
  g.setEmp(100);
  assert.equal(t.get("#emp-click").disabled, false);
  t.key("p");
  assert.equal(g.snapshot().paused, true);
  assert.equal(g.snapshot().keys.length, 0);
  assert.equal(t.get("#pause").attrs.get("aria-pressed"), "true");
  assert.equal(t.get("#pause-notice").hidden, false);
  t.key("p", { repeat: true });
  assert.equal(g.snapshot().paused, true);
  t.key("e");
  g.fireEmp();
  assert.equal(g.snapshot().emp, 100);
  assert.equal(t.get("#emp-click").disabled, true);
  t.key("p");
  assert.equal(g.snapshot().paused, false);
  g.fireEmp();
  assert.equal(g.snapshot().emp, 0);
});

test("hacking wraparound succeeds across zero but never awards fictional credits during pause", () => {
  const t = sandbox();
  const g = t.g;
  g.beginRun();
  g.startHack();
  g.setHack({
    angle: 0.1,
    targetStart: 6.05,
    targetEnd: 6.55,
    left: 300,
    speed: 0.05,
    done: false,
  });
  const credits = g.snapshot().credits;
  g.togglePause();
  g.tryHack();
  t.key(" ");
  g.frame(1032);
  assert.equal(g.snapshot().credits, credits);
  assert.equal(g.snapshot().hack?.left, 300);
  assert.equal(g.snapshot().hack?.done, false);
  g.togglePause();
  t.key(" ", { repeat: true });
  assert.equal(g.snapshot().credits, credits);
  g.tryHack();
  assert.equal(g.snapshot().hack?.done, true);
  assert.equal(g.snapshot().credits, credits + 25);
  g.tryHack();
  assert.equal(g.snapshot().credits, credits + 25);
});

test("single touch drag uses capture, ignores second pointer and clears on blur or cancellation", () => {
  const t = sandbox();
  const g = t.g;
  g.beginRun();
  t.pointer("pointerdown", { pointerId: 1, button: 0, clientX: 80, clientY: 450 });
  assert.equal(g.snapshot().activePointerId, 1);
  assert.equal(g.snapshot().x, 0.2);
  assert.equal(t.captures.has(1), true);
  t.pointer("pointerdown", { pointerId: 2, button: 0, clientX: 350, clientY: 200 });
  assert.equal(g.snapshot().x, 0.2);
  t.pointer("pointermove", { pointerId: 1, buttons: 0, clientX: 240, clientY: 400 });
  assert.equal(g.snapshot().x, 0.6);
  t.pointer("pointercancel", { pointerId: 1 });
  assert.equal(g.snapshot().activePointerId, null);
  assert.equal(t.captures.size, 0);
  t.pointer("pointermove", { pointerId: 1, clientX: 350, clientY: 200 });
  assert.equal(g.snapshot().x, 0.6);
  t.pointer("pointerdown", { pointerId: 3, button: 0, clientX: 320, clientY: 330 });
  t.key("a");
  t.emit("blur");
  assert.equal(g.snapshot().paused, true);
  assert.equal(g.snapshot().keys.length, 0);
  assert.equal(g.snapshot().activePointerId, null);
  t.visibility(false);
  assert.equal(g.snapshot().paused, true);
  g.beginRun();
  assert.equal(g.snapshot().paused, false);
  assert.equal(g.snapshot().y, 0.84);
  assert.equal(t.get("#pause").textContent, "Pause");
  t.visibility(true);
  assert.equal(g.snapshot().paused, true);
  t.visibility(false);
  assert.equal(g.snapshot().paused, true);
});

test("heavy shield shows actual percentage and gameover awards are not repeated", () => {
  const t = sandbox();
  const g = t.g;
  g.setClass("valkyrie");
  g.beginRun();
  assert.equal(g.snapshot().maxShield, 165);
  assert.equal(t.get("#shield-txt").textContent, "100%");
  g.setShield(82.5);
  assert.equal(t.get("#shield-txt").textContent, "50%");
  assert.equal(t.get("#shield-fill").style.width, "50%");
  g.setScore(100);
  const previous = g.snapshot().credits;
  g.endRun();
  assert.equal(g.snapshot().credits, previous + 10);
  g.endRun();
  assert.equal(g.snapshot().credits, previous + 10);
});

test("hangar tabs support arrow keys, Home, End, and accessible selection without starting a game", () => {
  const t = sandbox();
  const ids = ["status", "arsenal", "missions", "profile", "ai"];
  const button = (id: string) => t.get("#tab-" + id);
  const panel = (id: string) => t.get("#pane-" + id);
  function verify(selected: string) {
    for (const id of ids) {
      assert.equal(button(id).attrs.get("aria-selected"), String(id === selected));
      assert.equal(button(id).attrs.get("tabindex"), id === selected ? "0" : "-1");
      assert.equal(panel(id).hidden, id !== selected);
      assert.equal(panel(id).classList.contains("hidden"), id !== selected);
    }
    assert.equal(t.g.snapshot().state, "menu");
  }
  function press(id: string, key: string, extra = {}) {
    let prevented = false;
    let stopped = false;
    for (const fn of button(id).listeners.get("keydown") ?? [])
      fn({
        key,
        preventDefault: () => {
          prevented = true;
        },
        stopPropagation: () => {
          stopped = true;
        },
        ...extra,
      });
    return [prevented, stopped];
  }
  for (const fn of button("status").listeners.get("click") ?? []) fn({});
  verify("status");
  assert.deepEqual(press("status", "ArrowLeft"), [true, true]);
  verify("ai");
  assert.equal(t.focused(), button("ai"));
  assert.deepEqual(press("ai", "ArrowRight"), [true, true]);
  verify("status");
  assert.deepEqual(press("status", "End"), [true, true]);
  verify("ai");
  assert.deepEqual(press("ai", "Home"), [true, true]);
  verify("status");
  assert.deepEqual(press("status", "ArrowRight", { ctrlKey: true }), [false, false]);
  verify("status");
  for (const id of ids) {
    assert.match(html, new RegExp('aria-controls="pane-' + id + '"'));
    assert.match(html, new RegExp('role="tabpanel" aria-labelledby="tab-' + id + '"'));
  }
});

test("focus follows gameplay, deliberate resume, results and return to hangar", () => {
  const t = sandbox();
  const g = t.g;
  assert.match(html, /<canvas id="stage"[^>]*tabindex="-1"/);
  g.beginRun();
  assert.equal(t.focused(), t.get("#stage"));
  g.togglePause();
  t.get("#pause").focus();
  g.togglePause();
  assert.equal(t.focused(), t.get("#stage"));
  g.endRun();
  assert.equal(t.focused(), t.get("#again"));
  g.toHangar();
  assert.equal(t.focused(), t.get("#start"));
  g.beginRun();
  t.get("#pause").focus();
  t.emit("blur");
  assert.equal(t.focused(), t.get("#pause"), "background pause must not steal focus");
});

test("live session best and repair notices match the actual current values", () => {
  const t = sandbox();
  const g = t.g;
  g.setClass("valkyrie");
  g.beginRun();
  g.setScore(350);
  g.updateHud();
  assert.equal(t.get("#best").textContent, 350);
  g.setShield(155);
  g.repairShield();
  g.updateHud();
  assert.equal(g.snapshot().shield, 165);
  assert.equal(t.get("#shield-txt").textContent, "100%");
  assert.match(t.get("#status").textContent, /\+10 Schildpunkte/);
  g.endRun();
  g.toHangar();
  assert.equal(t.get("#best").textContent, 350);
});
