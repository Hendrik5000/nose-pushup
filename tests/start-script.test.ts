import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { DESIGN_STYLES } from "../src/lib/design-style";
import { pageFiles, startScript, type PageFiles } from "../src/lib/start-script";
import { applyTheme, CANVAS, THEMES, type ThemeId } from "../src/lib/theme";

const PAGE: PageFiles = {
  scripts: ["/assets/ai.js", "/assets/chat.js"],
  styles: ["/assets/ai.css"],
};
const LOGIN: PageFiles = { scripts: ["/assets/auth.js"], styles: [] };
const SESSION = { "sb-abc-auth-token": "{}" };

type Link = { rel?: string; as?: string; href?: string; crossOrigin?: string };

function fakePage(saved: Record<string, string>, system: "light" | "dark" = "dark") {
  const storage = new Map(Object.entries(saved));
  const style = new Map<string, string>();
  const links: Link[] = [];
  const root = {
    dataset: {} as Record<string, string>,
    style: { setProperty: (name: string, value: string) => void style.set(name, value) },
  };
  const localStorage = {
    get length() {
      return storage.size;
    },
    key: (index: number) => [...storage.keys()][index] ?? null,
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  };
  // As the server sends it.
  const bar = { content: CANVAS.dark as string };
  const document = {
    documentElement: root,
    querySelector: (selector: string) => (selector === 'meta[name="theme-color"]' ? bar : null),
    head: { appendChild: (link: Link) => void links.push(link) },
    createElement: (tag: string) => (tag === "meta" ? { setAttribute() {} } : {}),
    querySelectorAll: () => [],
  };
  return {
    document,
    localStorage,
    navigator: {},
    links,
    bar,
    matchMedia: (query: string) => ({ matches: query.includes(`: ${system}`) }),
    look: () => ({ ...root.dataset, ...Object.fromEntries(style) }),
  };
}

function start(saved: Record<string, string>, system?: "light" | "dark") {
  const page = fakePage(saved, system);
  vm.runInNewContext(startScript(PAGE, LOGIN), page);
  return page;
}

/** What Alo itself sets once its code runs. The start script must not differ from it. */
function appLook(theme: ThemeId, saved: Record<string, string>) {
  const page = fakePage(saved);
  const before = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, {
    window: { localStorage: page.localStorage },
    document: page.document,
  });
  try {
    applyTheme(theme);
  } finally {
    Object.assign(globalThis, before);
  }
  return page.look();
}

test("the first picture has the same colours as Alo itself, for every theme and mode", () => {
  for (const { id } of THEMES) {
    for (const mode of ["light", "dark", "system"]) {
      const saved = { "np-theme": id, "alo-theme-mode": mode };
      const { designStyle, aloStart, ...look } = start(saved).look() as Record<string, string>;
      assert.equal(designStyle, "hig");
      assert.equal(aloStart, "login");
      assert.deepEqual(look, appLook(id, saved), `${id} ${mode}`);
    }
  }
});

test("the status bar has the colour of the page from the first picture on", () => {
  for (const system of ["light", "dark"] as const) {
    assert.equal(start({}, system).bar.content, CANVAS[system]);
    assert.equal(start({ "alo-theme-mode": "sepia" }, system).bar.content, CANVAS[system]);
    for (const mode of ["light", "dark"] as const)
      assert.equal(start({ "alo-theme-mode": mode }, system).bar.content, CANVAS[mode]);
  }
});

test("a colour of one's own wins over the theme, with readable text on it", () => {
  // White, dark blue and black text, and the greys where one gives way to the next.
  const greys = Array.from({ length: 256 }, (_, value) => value.toString(16).padStart(2, "0"));
  const colors = ["#aa22cc", "#FFEE88", "#3b82f6", ...greys.map((grey) => `#${grey.repeat(3)}`)];
  for (const color of colors) {
    const saved = { "np-theme": "glass", "alo-custom-accent": color };
    const { designStyle, aloStart, ...look } = start(saved).look() as Record<string, string>;
    assert.equal(look["--primary"], color);
    assert.deepEqual(look, appLook("glass", saved), `${color} ${designStyle} ${aloStart}`);
  }
});

test("unknown or damaged settings start with the standard look", () => {
  for (const saved of [
    {},
    { "np-theme": "constructor", "alo-theme-mode": "sepia", "np-design-style": "x" },
    { "np-theme": "toString", "alo-custom-accent": "red;}" },
  ] as Record<string, string>[]) {
    const look = start(saved).look() as Record<string, string>;
    assert.equal(look["theme"], "glacier");
    assert.equal(look["themeMode"], "system");
    assert.equal(look["designStyle"], "hig");
    assert.equal(look["--primary"], "#9bddff");
  }
  for (const { id } of DESIGN_STYLES)
    assert.equal(
      (start({ "np-design-style": id }).look() as Record<string, string>)["designStyle"],
      id,
    );
});

test("blocked storage does not stop the start", () => {
  const page = fakePage({});
  const blocked = {
    get length(): number {
      throw new Error("blocked");
    },
    getItem() {
      throw new Error("blocked");
    },
  };
  vm.runInNewContext(startScript(PAGE, LOGIN), { ...page, localStorage: blocked });
  assert.equal((page.look() as Record<string, string>)["theme"], "glacier");
  assert.deepEqual(
    page.links.map((link) => link.href),
    LOGIN.scripts,
  );
});

test("with a session the page's files are fetched, otherwise those of the login", () => {
  const hrefs = (saved: Record<string, string>) => start(saved).links.map((link) => link.href);
  assert.deepEqual(hrefs(SESSION), [...PAGE.scripts, ...PAGE.styles]);
  assert.deepEqual(hrefs({ "sb-abc-auth-token.0": "x" }), [...PAGE.scripts, ...PAGE.styles]);
  assert.deepEqual(hrefs({ "sb-abc-auth-token-code-verifier": "x" }), LOGIN.scripts);
  const sheet = start(SESSION).links.at(-1)!;
  // Vite asks for stylesheets with this mode; another one would fetch them twice.
  assert.deepEqual(
    { ...sheet },
    { rel: "preload", as: "style", crossOrigin: "", href: "/assets/ai.css" },
  );
});

test("the first pending frame takes its dock visibility from the server head script", () => {
  for (const [dock, expected] of [
    [true, "visible"],
    [false, "hidden"],
  ] as const) {
    const page = fakePage(SESSION);
    vm.runInNewContext(startScript(PAGE, LOGIN, dock), page);
    assert.equal(page.look().aloStart, "app");
    assert.equal(page.look().aloStartDock, expected);
  }
  const guest = fakePage({});
  vm.runInNewContext(startScript(PAGE, LOGIN, true), guest);
  assert.equal(guest.look().aloStart, "login");
});

test("file names cannot leave the script element", () => {
  const script = startScript({ scripts: ["</script><b>"], styles: [] }, LOGIN);
  assert.doesNotMatch(script, /<\/script/);
});

test("the server names every file a page needs, once and without those already linked", () => {
  const routes: Record<string, object> = {
    __root__: { preloads: ["/a/main.js"] },
    "/_authenticated": { preloads: [{ href: "/a/frame.js" }], css: ["/a/frame.css"] },
    "/_authenticated/ai": { preloads: ["/a/ai.js", "/a/main.js"], css: [{ href: "/a/ai.css" }] },
  };
  const asked: string[] = [];
  const router = {
    ssr: { manifest: { routes } },
    state: {
      matches: [
        { routeId: "__root__" },
        { routeId: "/_authenticated", ssr: false },
        { routeId: "/_authenticated/" },
      ],
    },
    getMatchedRoutes(path: string) {
      asked.push(path);
      return [[{ id: "__root__" }, { id: "/_authenticated" }, { id: "/_authenticated/ai" }]];
    },
  };
  const chunks = {
    "/a/ai.js": ["/a/chat.js", "/a/main.js"],
    "/a/chat.js": ["/a/ai.js", "/a/icons.js"],
    "/a/main.js": ["/a/react.js"],
  };
  const files = pageFiles(router as never, "/", chunks);
  assert.deepEqual(asked, ["/ai"], "the start address leads to Mira");
  assert.deepEqual(files.scripts.toSorted(), [
    "/a/ai.js",
    "/a/chat.js",
    "/a/icons.js",
    "/a/react.js",
  ]);
  assert.deepEqual(files.styles, ["/a/ai.css"]);
  assert.deepEqual(pageFiles({ ...router, ssr: undefined } as never, "/", {}), {
    scripts: [],
    styles: [],
  });
});

test("saved reading and motion wishes count from the first picture on", () => {
  const wishes = { textScale: "xxl", motion: "reduced", contrast: "hoch", effects: "reduced" };
  const look = (value: string) =>
    start({ "alo-local:a11y-prefs": value }).look() as Record<string, string>;
  const set = look(JSON.stringify(wishes));
  assert.equal(set["aloTextScale"], "xxl");
  assert.equal(set["aloMotion"], "reduced");
  assert.equal(set["aloContrast"], "hoch");
  assert.equal(set["aloEffects"], "reduced");
  for (const value of ["{", "null", "[]", '{"motion":"x","effects":"x","textScale":"\\"><b>"}']) {
    const plain = look(value);
    for (const name of ["aloTextScale", "aloMotion", "aloContrast", "aloEffects"])
      assert.equal(plain[name], undefined, value);
  }
});

test("a weak device starts with fewer effects, unless the person wants all of them", () => {
  const effects = (device: object, slow: string | null, wish?: string) => {
    const page = fakePage(
      wish ? { "alo-local:a11y-prefs": JSON.stringify({ effects: wish }) } : {},
    );
    vm.runInNewContext(startScript(PAGE, LOGIN), {
      ...page,
      navigator: device,
      sessionStorage: { getItem: () => slow },
    });
    return (page.look() as Record<string, string>)["aloEffects"];
  };
  assert.equal(effects({ deviceMemory: 8, hardwareConcurrency: 8 }, null), undefined);
  assert.equal(effects({}, null), undefined);
  assert.equal(effects({ deviceMemory: 2, hardwareConcurrency: 8 }, null), "reduced");
  assert.equal(effects({ hardwareConcurrency: 2 }, null), "reduced");
  assert.equal(effects({ deviceMemory: 8 }, "1"), "reduced");
  assert.equal(effects({ deviceMemory: 1 }, "1", "full"), undefined);
});
