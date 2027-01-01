import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import {
  createDockMeltController,
  createDockRevision,
  remapCloneIds,
} from "../src/components/alo/dock-melt-controller.ts";

class FakeAnimation {
  canceled = false;
  finish!: () => void;
  reject!: (error: Error) => void;
  finished = new Promise<void>((resolve, reject) => {
    this.finish = resolve;
    this.reject = reject;
  });
  cancel() {
    this.canceled = true;
    this.reject(new Error("canceled"));
  }
}

class FakeElement {
  parentElement: FakeElement | null = null;
  children: FakeElement[] = [];
  attrs = new Map<string, string>();
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  captured = new Set<number>();
  animations: FakeAnimation[];
  classList = {
    add: (value: string) =>
      this.setAttribute("class", [this.getAttribute("class"), value].filter(Boolean).join(" ")),
  };
  tag: string;
  constructor(tag: string, animations: FakeAnimation[]) {
    this.tag = tag;
    this.animations = animations;
  }
  get attributes() {
    return [...this.attrs].map(([name, value]) => ({
      name,
      localName: name.replace(/^.*:/, ""),
      namespaceURI: null,
      value,
    }));
  }
  get isConnected(): boolean {
    return this.tag === "body" || Boolean(this.parentElement?.isConnected);
  }
  setAttribute(name: string, value: string) {
    this.attrs.set(name, value);
    if (name.startsWith("data-"))
      this.dataset[name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
  }
  setAttributeNS(_: string | null, name: string, value: string) {
    this.setAttribute(name, value);
  }
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null;
  }
  removeAttribute(name: string) {
    this.attrs.delete(name);
    if (name.startsWith("data-"))
      delete this.dataset[name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())];
  }
  append(...nodes: FakeElement[]) {
    for (const node of nodes) {
      node.remove();
      node.parentElement = this;
      this.children.push(node);
    }
  }
  remove() {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter((node) => node !== this);
    this.parentElement = null;
  }
  before(node: FakeElement) {
    const parent = this.parentElement;
    if (!parent) return;
    node.remove();
    node.parentElement = parent;
    parent.children.splice(parent.children.indexOf(this), 0, node);
  }
  matches(query: string) {
    if (query === "*") return true;
    if (query.startsWith("."))
      return (this.getAttribute("class") ?? "").split(/\s+/).includes(query.slice(1));
    if (query === "[data-melt]") return this.dataset.melt !== undefined;
    return query === this.tag;
  }
  closest(query: string): FakeElement | null {
    return this.matches(query) ? this : (this.parentElement?.closest(query) ?? null);
  }
  querySelectorAll(query: string): FakeElement[] {
    return this.children.flatMap((node) => [
      ...(node.matches(query) ? [node] : []),
      ...node.querySelectorAll(query),
    ]);
  }
  querySelector(query: string) {
    return this.querySelectorAll(query)[0] ?? null;
  }
  cloneNode(deep: boolean) {
    const copy = new FakeElement(this.tag, this.animations);
    for (const [k, v] of this.attrs) copy.setAttribute(k, v);
    if (deep) copy.append(...this.children.map((child) => child.cloneNode(true)));
    return copy;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 44, height: 44 };
  }
  setPointerCapture(id: number) {
    this.captured.add(id);
  }
  hasPointerCapture(id: number) {
    return this.captured.has(id);
  }
  releasePointerCapture(id: number) {
    this.captured.delete(id);
  }
  animate() {
    const animation = new FakeAnimation();
    this.animations.push(animation);
    return animation;
  }
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
function fixture(t: Pick<TestContext, "after">, reduced = false) {
  const animations: FakeAnimation[] = [];
  const node = (tag: string) => new FakeElement(tag, animations);
  const body = node("body");
  const shell = node("section");
  shell.setAttribute("class", "alo-mobile-shell");
  const list = node("ol"),
    otherList = node("ol");
  body.append(shell);
  shell.append(list, otherList);
  const picture = (id: string, parent: FakeElement) => {
    const li = node("li"),
      icon = node("i"),
      svg = node("svg"),
      gradient = node("linearGradient"),
      rect = node("rect");
    icon.setAttribute("data-melt", id);
    gradient.setAttribute("id", "gradient-" + id);
    rect.setAttribute("fill", "url(#gradient-" + id + ")");
    svg.append(gradient, rect);
    icon.append(svg);
    li.append(icon);
    parent.append(li);
    return icon;
  };
  const a = picture("mira", list),
    b = picture("nexus", list),
    outside = picture("outside", otherList);
  let hit = b;
  const oldDoc = globalThis.document;
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      body,
      createElementNS: (_: string, tag: string) => node(tag),
      elementsFromPoint: () => [hit],
    },
  });
  t.after(() =>
    Object.defineProperty(globalThis, "document", { configurable: true, value: oldDoc }),
  );
  const controller = createDockMeltController();
  const version = createDockRevision();
  let activeOwner = "A",
    epoch = 1;
  const commits: string[][] = [];
  const binding = controller.bind("mira", {
    isCurrent: () => activeOwner === "A" && epoch === 1 && version.matches(0),
    canMelt: (from, onto) => from !== onto,
    onMelt: (from, onto) => commits.push([from, onto]),
    reducedMotion: () => reduced,
  });
  const evt = (x = 0, pointerId = 1, target = a) => ({
    currentTarget: target as unknown as HTMLElement,
    clientX: x,
    clientY: 0,
    pointerId,
    isPrimary: true,
    button: 0,
  });
  const start = () => {
    binding.onPointerDown(evt());
    binding.onPointerMove(evt(20));
  };
  const verifyClean = () => {
    assert.equal(body.querySelectorAll(".alo-goo").length, 0);
    assert.equal(body.querySelectorAll(".alo-goo-copy").length, 0);
    assert.equal(a.dataset.melting, undefined);
    assert.equal(b.dataset.meltOver, undefined);
    assert.equal(a.hasPointerCapture(1), false);
  };
  t.after(() => controller.clear());
  return {
    controller,
    binding,
    a,
    b,
    outside,
    body,
    animations,
    commits,
    version,
    evt,
    start,
    verifyClean,
    hit: (target: FakeElement) => {
      hit = target;
    },
    changeOwner: (owner: string) => {
      activeOwner = owner;
      epoch++;
    },
  };
}

test("actual melt controller: normal pointerup and implicit lost capture complete once only", async (t) => {
  const f = fixture(t);
  f.start();
  assert.equal(f.body.querySelectorAll(".alo-goo").length, 1);
  assert.equal(f.body.querySelectorAll(".alo-goo-copy").length, 2);
  const ids = f.body
    .querySelectorAll("*")
    .map((el) => el.getAttribute("id"))
    .filter(Boolean);
  assert.equal(new Set(ids).size, ids.length);
  for (const copy of f.body.querySelectorAll(".alo-goo-copy")) {
    assert.equal(copy.getAttribute("aria-hidden"), "true");
    assert.equal(copy.getAttribute("inert"), "");
    assert.equal(
      copy.querySelector("rect")?.getAttribute("fill"),
      "url(#" + copy.querySelector("linearGradient")?.getAttribute("id") + ")",
    );
  }
  f.binding.onPointerUp(f.evt(20));
  f.binding.onLostPointerCapture(f.evt(20));
  assert.equal(f.commits.length, 0);
  assert.equal(f.animations.length, 2);
  for (const animation of f.animations) animation.finish();
  await tick();
  assert.deepEqual(f.commits, [["mira", "nexus"]]);
  f.verifyClean();
  f.binding.onPointerUp(f.evt(20));
  assert.equal(f.commits.length, 1);
});

test("cancel, unrelated pointer, unexpected lost capture and editor teardown", async (t) => {
  const f = fixture(t);
  f.start();
  f.binding.onPointerCancel(f.evt(0, 2));
  assert.equal(f.body.querySelectorAll(".alo-goo").length, 1);
  f.binding.onLostPointerCapture(f.evt());
  f.verifyClean();
  f.start();
  f.binding.onPointerUp(f.evt(20));
  f.controller.clear(); // actual layout-effect teardown calls this
  for (const animation of f.animations) animation.finish();
  await tick();
  assert.ok(f.animations.every((animation) => animation.canceled));
  f.verifyClean();
  assert.deepEqual(f.commits, []);
  f.start();
  f.binding.onPointerCancel(f.evt());
  f.verifyClean();
});

test("WA cancellation rejects without committing and clears both animations", async (t) => {
  const f = fixture(t);
  f.start();
  f.binding.onPointerUp(f.evt(20));
  f.animations[0].reject(new Error("animation interrupted"));
  await tick();
  assert.deepEqual(f.commits, []);
  assert.ok(f.animations.every((animation) => animation.canceled));
  f.verifyClean();
});

test("mutation while animation pending invalidates delayed completion", async (t) => {
  const f = fixture(t);
  f.start();
  f.binding.onPointerUp(f.evt(20));
  f.version.bump();
  for (const animation of f.animations) animation.finish();
  await tick();
  assert.deepEqual(f.commits, []);
  f.verifyClean();
});

test("A→B→A account epoch cannot revive in-flight action", async (t) => {
  const f = fixture(t);
  f.start();
  f.binding.onPointerUp(f.evt(20));
  f.changeOwner("B");
  f.changeOwner("A");
  for (const animation of f.animations) animation.finish();
  await tick();
  assert.deepEqual(f.commits, []);
  f.verifyClean();
});

test("removed target, stale revision, other list and reduced-motion click are handled safely", async (t) => {
  const f = fixture(t, true);
  f.hit(f.outside);
  f.start();
  f.binding.onPointerUp(f.evt(20));
  f.verifyClean();
  assert.deepEqual(f.commits, []);
  f.hit(f.b);
  f.start();
  f.b.remove();
  f.binding.onPointerUp(f.evt(20));
  f.verifyClean();
  assert.deepEqual(f.commits, []);
  f.version.bump();
  f.binding.onPointerDown(f.evt());
  assert.equal(f.a.hasPointerCapture(1), false);
});

test("reduced motion performs valid drop immediately exactly once", (t) => {
  const f = fixture(t, true);
  f.start();
  f.binding.onPointerUp(f.evt(20));
  f.verifyClean();
  assert.deepEqual(f.commits, [["mira", "nexus"]]);
  assert.equal(f.animations.length, 0);
});

test("revision-number undo cannot overwrite later layout, even if content returns to same shape", () => {
  const revision = createDockRevision();
  const changed = revision.bump();
  assert.equal(revision.matches(changed), true);
  revision.bump();
  revision.bump();
  assert.equal(revision.matches(changed), false);
  assert.equal(revision.matches(revision.read()), true);
});

test("SVG nested local reference rewriting, including quoted url and href, preserves external reference", () => {
  const node = new FakeElement("svg", []),
    a = new FakeElement("path", []),
    use = new FakeElement("use", []);
  a.setAttribute("id", "original");
  use.setAttribute("href", "#original");
  use.setAttribute("mask", "url('#original')");
  use.setAttribute("fill", "url(#external)");
  node.append(a, use);
  remapCloneIds(node as unknown as Element);
  assert.notEqual(a.getAttribute("id"), "original");
  assert.equal(use.getAttribute("href"), "#" + a.getAttribute("id"));
  assert.equal(use.getAttribute("mask"), "url('#" + a.getAttribute("id") + "')");
  assert.equal(use.getAttribute("fill"), "url(#external)");
});
