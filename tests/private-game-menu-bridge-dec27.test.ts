import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { PRIVATE_GAME_IDS } from "../src/lib/private-game-policy";
import {
  INITIAL_RESTORE_GATE_READY,
  INITIAL_RESTORE_GATE_RELEASE,
  RESTORE_TIMEOUT_MS,
} from "../src/lib/neonhain-autosave";
import {
  gameMenuCloseMessage,
  gameMenuPreferencesMessage,
  preparePrivateGameMenuDocument,
  readGameMenuEvent,
  readNeonhainMenuOption,
} from "../src/lib/private-game-menu-bridge";

type TestMessage = { type: string; game: string; [key: string]: unknown };
type TestMessageEvent = { source: object; data: unknown };
type TestMessageListener = (event: TestMessageEvent) => void;
type TestButton = { textContent: string; click: () => void };

test("the parent only accepts ready/open from the current opaque authenticated game frame", () => {
  const frame = {} as Window;
  const other = {} as Window;
  const event = {
    origin: "null",
    source: frame,
    data: { type: "alo:game-menu:open:v1", game: "chess" },
  };
  assert.equal(readGameMenuEvent(event, frame, "chess"), "open");
  assert.equal(readGameMenuEvent({ ...event, source: other }, frame, "chess"), null);
  assert.equal(
    readGameMenuEvent({ ...event, origin: "https://other.invalid" }, frame, "chess"),
    null,
  );
  assert.equal(readGameMenuEvent(event, frame, "grid-defense"), null);
  assert.equal(
    readGameMenuEvent({ ...event, data: { ...event.data, type: "delete" } }, frame, "chess"),
    null,
  );
  assert.deepEqual(
    gameMenuPreferencesMessage("chess", { showHints: false, reduceMenuMotion: true }),
    {
      type: "alo:game-menu:preferences:v1",
      game: "chess",
      showHints: false,
      reduceMenuMotion: true,
    },
  );
});

for (const game of PRIVATE_GAME_IDS) {
  test(
    game +
      " settings button opens the common menu only; preferences and back do not resume a match",
    () => {
      const input = readFileSync("private-game-preview/" + game + ".html", "utf8");
      const rendered = preparePrivateGameMenuDocument(game, input);
      assert.notEqual(rendered, input);
      assert.equal(preparePrivateGameMenuDocument(game, rendered), rendered);
      const script = rendered.match(/<script id="alo-game-menu-bridge">([\s\S]*?)<\/script>/)?.[1];
      assert.ok(script);
      const children: TestButton[] = [];
      const dataset: Record<string, string> = {};
      let focus = 0;
      let resume = 0;
      let marked = 0;
      let listener: TestMessageListener = () => {
        throw new Error("message listener was not installed");
      };
      const posts: TestMessage[] = [];
      const parent = { postMessage: (msg: TestMessage) => posts.push(msg) };
      const surface = {
        hidden: false,
        classList: { add: () => {} },
        appendChild: (node: TestButton) => children.push(node),
      };
      const document = {
        querySelector: (selector: string) =>
          selector === "#pause"
            ? {
                click: () => {
                  resume++;
                },
              }
            : surface,
        querySelectorAll: () => [
          {
            setAttribute: () => {
              marked++;
            },
          },
        ],
        createElement: () => ({
          type: "",
          textContent: "",
          setAttribute: () => {},
          addEventListener(_type: string, fn: () => void) {
            this.click = fn;
          },
          click: () => {},
          focus: () => {
            focus++;
          },
        }),
        documentElement: { dataset },
      };
      const window = {
        parent,
        addEventListener: (_type: string, fn: TestMessageListener) => {
          listener = fn;
        },
      };
      vm.runInNewContext(script, { document, window });
      assert.equal(posts[0].type, "alo:game-menu:ready:v1");
      assert.equal(posts[0].game, game);
      assert.equal(marked, 1);
      const settings = children.find((node) => node.textContent === "Einstellungen");
      assert.ok(settings);
      settings.click();
      assert.equal(posts[1].type, "alo:game-menu:open:v1");
      assert.equal(resume, 0);
      const value = gameMenuPreferencesMessage(game, { showHints: false, reduceMenuMotion: true });
      listener({ source: {}, data: value });
      assert.equal(dataset.aloMenuHints, undefined);
      listener({ source: parent, data: { ...value, showHints: "false" } });
      assert.equal(dataset.aloMenuHints, undefined);
      listener({ source: parent, data: value });
      assert.equal(dataset.aloMenuHints, "false");
      assert.equal(dataset.aloMenuMotion, "reduced");
      listener({ source: parent, data: gameMenuCloseMessage(game) });
      assert.equal(focus, 1);
      assert.equal(resume, 0);
      if (game === "neon-starfighter") {
        const resumeButton = children.find((node) => node.textContent === "Fortsetzen");
        assert.ok(resumeButton);
        resumeButton.click();
        assert.equal(resume, 1);
      }
    },
  );
}

test("missing or unrecognized document remains unchanged and original server auth remains in force", () => {
  assert.equal(preparePrivateGameMenuDocument("chess", "missing"), "missing");
  const server = readFileSync("src/lib/private-game.functions.ts", "utf8");
  const host = readFileSync("src/routes/_authenticated/games.tsx", "utf8");
  assert.match(server, /\.middleware\(\[requireSupabaseAuth\]\)/);
  assert.match(server, /withAuthenticatedGameAccess\([\s\S]*?preparePrivateGameMenuDocument/);
  assert.match(host, /sandbox="allow-scripts"/);
  assert.match(host, /currentDocument && hasAccess && currentLoad\?\.status === "loaded"/);
  assert.match(host, /<PrivateGameSettingsBridge/);
  assert.doesNotMatch(host, /allow-same-origin/);
});

test("Neonhain uses actual supported graphics/steering selectors in both directions", () => {
  const game = "neonhain-city-drive";
  const input = readFileSync("private-game-preview/neonhain-city-drive.html", "utf8");
  const script = preparePrivateGameMenuDocument(game, input).match(
    /<script id="alo-game-menu-bridge">([\s\S]*?)<\/script>/,
  )?.[1];
  assert.ok(script);
  const posts: TestMessage[] = [];
  const parent = { postMessage: (msg: TestMessage) => posts.push(msg) };
  const makeSelect = (value: string, values: string[]) => ({
    value,
    options: values.map((value) => ({ value })),
    tagName: "SELECT",
    changes: 0,
    onChange: (_e: { isTrusted: boolean }) => {},
    addEventListener(_type: string, fn: (event: { isTrusted: boolean }) => void) {
      this.onChange = fn;
    },
    dispatchEvent() {
      this.changes++;
      this.onChange({ isTrusted: false });
    },
  });
  const quality = makeSelect("0.85", ["auto", "0.6", "0.85", "1.25"]);
  const steering = makeSelect("balanced", ["precise", "balanced", "direct"]);
  let listener: TestMessageListener = () => {
    throw new Error("message listener was not installed");
  };
  const surface = { classList: { add: () => {} }, appendChild: () => {} };
  const document = {
    querySelector: (selector: string) =>
      selector === "#quality-select"
        ? quality
        : selector === "#steering-select"
          ? steering
          : surface,
    querySelectorAll: () => [],
    createElement: () => ({ setAttribute: () => {}, addEventListener: () => {}, focus: () => {} }),
    documentElement: { dataset: {} },
  };
  vm.runInNewContext(script, {
    document,
    window: {
      parent,
      addEventListener: (_type: string, fn: TestMessageListener) => {
        listener = fn;
      },
    },
    Event: class {
      constructor(_type: string, _options: object) {}
    },
  });
  const value = gameMenuPreferencesMessage(game, {
    showHints: true,
    reduceMenuMotion: false,
    neonhainQuality: "1.25",
    neonhainSteering: "direct",
  });
  listener({ source: parent, data: value });
  assert.equal(quality.value, "1.25");
  assert.equal(steering.value, "direct");
  assert.equal(quality.changes, 1);
  assert.equal(steering.changes, 1);
  assert.equal(posts.length, 1); // programmatic changes do not feed back
  listener({ source: parent, data: value });
  assert.equal(quality.changes, 1);
  listener({ source: parent, data: { ...value, neonhainQuality: "1000" } });
  assert.equal(quality.value, "1.25");
  steering.value = "precise";
  steering.onChange({ isTrusted: true });
  const frame = {} as Window;
  const last = posts.at(-1);
  assert.ok(last);
  const event = { source: frame, origin: "null", data: last };
  assert.deepEqual(readNeonhainMenuOption(event, frame, game), {
    key: "neonhainSteering",
    value: "precise",
  });
  assert.equal(readNeonhainMenuOption(event, frame, "chess"), null);
  assert.equal(
    readNeonhainMenuOption({ ...event, data: { ...event.data, value: "invalid" } }, frame, game),
    null,
  );
  assert.equal(readNeonhainMenuOption({ ...event, source: {} as Window }, frame, game), null);
  assert.equal(
    "neonhainQuality" in
      gameMenuPreferencesMessage("chess", {
        showHints: true,
        reduceMenuMotion: false,
        neonhainQuality: "1.25",
      }),
    false,
  );
});

test("Neonhain intro cannot start until its own parent resolves the initial restore", () => {
  const script = preparePrivateGameMenuDocument(
    "neonhain-city-drive",
    "<html><body></body></html>",
  ).match(/<script id="alo-game-menu-bridge">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  for (const variant of ["reply", "timeout", "paused"] as const) {
    const mode = variant === "paused" ? "paused" : "intro";
    const posts: { type: string }[] = [];
    const parent = { postMessage: (msg: { type: string }) => posts.push(msg) };
    const overlay = {
      inert: false,
      dataset: { mode } as Record<string, string>,
      classList: { add: () => {} },
      appendChild: () => {},
    };
    let message: TestMessageListener = () => {
      throw Error("missing message listener");
    };
    type KeyboardHandler = (event: {
      key: string;
      preventDefault(): void;
      stopImmediatePropagation(): void;
    }) => void;
    let keyboard: KeyboardHandler | null = null;
    let fallback: (() => void) | undefined;
    let duration = 0;
    const window = {
      parent,
      addEventListener(type: string, handler: TestMessageListener | KeyboardHandler) {
        if (type === "message") message = handler as TestMessageListener;
        if (type === "keydown") keyboard = handler as KeyboardHandler;
      },
      removeEventListener(type: string) {
        if (type === "keydown") keyboard = null;
      },
      setTimeout(handler: () => void, ms: number) {
        fallback = handler;
        duration = ms;
        return 1;
      },
      clearTimeout() {
        fallback = undefined;
      },
    };
    vm.runInNewContext(script, {
      document: {
        querySelector: () => overlay,
        querySelectorAll: () => [],
        createElement: () => ({ setAttribute: () => {}, addEventListener: () => {} }),
      },
      window,
    });
    if (mode === "paused") {
      assert.equal(overlay.inert, false);
      assert.equal(
        posts.some((p) => p.type === INITIAL_RESTORE_GATE_READY),
        false,
      );
      continue;
    }
    assert.equal(overlay.inert, true);
    assert.equal(overlay.dataset.aloRestorePending, "true");
    assert.ok(posts.some((p) => p.type === INITIAL_RESTORE_GATE_READY));
    assert.ok(duration > RESTORE_TIMEOUT_MS);
    let stopped = 0;
    const press = keyboard as unknown as KeyboardHandler;
    press({
      key: "Enter",
      preventDefault: () => stopped++,
      stopImmediatePropagation: () => stopped++,
    });
    assert.equal(stopped, 2);
    message({ source: {}, data: { type: INITIAL_RESTORE_GATE_RELEASE } });
    assert.equal(overlay.inert, true);
    if (variant === "reply")
      message({ source: parent, data: { type: INITIAL_RESTORE_GATE_RELEASE } });
    else {
      assert.ok(fallback);
      (fallback as () => void)();
    }
    assert.equal(overlay.inert, false);
    assert.equal(overlay.dataset.aloRestorePending, undefined);
    assert.equal(keyboard, null);
    assert.equal(fallback, undefined);
  }
});
