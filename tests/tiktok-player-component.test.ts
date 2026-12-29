import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as helpers from "../src/lib/tiktok-player-state.ts";
import * as links from "../src/lib/link-embeds";

const script = ts.transpileModule(
  readFileSync("src/components/chat/MessageLinkEmbeds.tsx", "utf8") + "\nexport { TikTokEmbed };",
  { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } },
).outputText;

type Element = {
  type: unknown;
  props: Record<string, unknown> & { ref?: { current: unknown }; onClick?: () => void };
  key?: unknown;
};
type Slot = { value?: unknown; deps?: unknown[]; cleanup?: () => void };
function fixture(short = false) {
  const id = "7301234567890123456";
  const link = {
    videoId: short ? null : id,
    url: short ? "https://vm.tiktok.com/abc/" : `https://www.tiktok.com/@demo/video/${id}`,
  };
  const hooks: Slot[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  let tree: Element;
  let frame: { key: unknown; contentWindow: object } | undefined;
  let listener: ((e: unknown) => void) | undefined;
  let timeoutId = 0;
  const timers = new Map<number, () => void>();
  const pending: ((result: { videoId: string | null }) => void)[] = [];
  function slot() {
    return (hooks[cursor++] ??= {});
  }
  function same(a: unknown[] | undefined, b: unknown[]) {
    return a?.length === b.length && a.every((value, i) => Object.is(value, b[i]));
  }
  const react = {
    useState(initial: unknown) {
      const current = slot();
      if (!("value" in current)) current.value = initial;
      return [
        current.value,
        (value: unknown) => {
          current.value = typeof value === "function" ? value(current.value) : value;
        },
      ];
    },
    useRef(initial: unknown) {
      const current = slot();
      return (current.value ??= { current: initial });
    },
    useCallback(fn: unknown, deps: unknown[]) {
      const current = slot();
      if (!same(current.deps, deps)) {
        current.value = fn;
        current.deps = deps;
      }
      return current.value;
    },
    useEffect(effect: () => void | (() => void), deps: unknown[]) {
      const current = slot();
      if (same(current.deps, deps)) return;
      current.deps = deps;
      effects.push(() => {
        current.cleanup?.();
        current.cleanup = effect() || undefined;
      });
    },
  };
  const jsx = (type: unknown, props: Record<string, unknown>, key?: unknown) => ({
    type,
    props,
    key,
  });
  const resolver = () =>
    new Promise<{ videoId: string | null }>((resolve) => pending.push(resolve));
  const module = { exports: {} };
  const mocks: Record<string, unknown> = {
    react,
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@tanstack/react-start": { useServerFn: () => resolver },
    "lucide-react": {},
    "@/lib/link-embeds": links,
    "@/lib/nexus-video-embeds": {},
    "@/lib/tiktok-player-state": helpers,
    "@/lib/nexus-video-preview.functions": {},
    "@/hooks/useNexusVideoPreview": { useNexusVideoPreview: () => null },
  };
  runInNewContext(script, {
    exports: module.exports,
    module,
    require: (id: string) => {
      assert.ok(id in mocks, id);
      return mocks[id];
    },
    window: {
      addEventListener: (_: string, fn: (e: unknown) => void) => {
        listener = fn;
      },
      removeEventListener: () => {
        listener = undefined;
      },
      setTimeout: (fn: () => void, ms: number) => {
        assert.equal(ms, helpers.TIKTOK_PLAYER_TIMEOUT_MS);
        timers.set(++timeoutId, fn);
        return timeoutId;
      },
      clearTimeout: (id: number) => timers.delete(id),
    },
  });
  const sent: unknown[] = [];
  const component = (module.exports as { TikTokEmbed: (props: { link: typeof link }) => Element })
    .TikTokEmbed;
  const all = (node: unknown): Element[] =>
    !node || typeof node !== "object"
      ? []
      : Array.isArray(node)
        ? node.flatMap(all)
        : typeof (node as Element).type === "function"
          ? all(((node as Element).type as (props: unknown) => unknown)((node as Element).props))
          : [node as Element, ...all((node as Element).props?.children)];
  const find = (type: string, predicate = (_: Element) => true) =>
    all(tree).find((node) => node.type === type && predicate(node));
  const render = () => {
    cursor = 0;
    effects = [];
    tree = component({ link });
    const iframe = find("iframe");
    if (iframe) {
      if (!frame || frame.key !== iframe.key)
        frame = {
          key: iframe.key,
          contentWindow: { postMessage: (data: unknown, to: string) => sent.push([data, to]) },
        };
      iframe.props.ref!.current = frame;
    } else {
      if (frame) {
        for (const hook of hooks) {
          const value = hook.value as { current?: unknown } | null | undefined;
          if (value?.current === frame) value.current = null;
        }
      }
      frame = undefined;
    }
    for (const effect of effects) effect();
  };
  render();
  return {
    find,
    render,
    click: () => {
      find("button", (el) => !!el.props["aria-label"])!.props.onClick!();
      render();
    },
    close: () => {
      find("button", (el) => !el.props["aria-label"])!.props.onClick!();
      render();
    },
    send: (type: string, source = frame?.contentWindow, origin = "https://www.tiktok.com") => {
      listener?.({ origin, source, data: { "x-tiktok-player": true, type } });
      render();
    },
    frame: () => frame?.contentWindow,
    loaded: () => (find("iframe")!.props.onLoad as () => void)(),
    sent: () => sent.splice(0),
    timeout: () => {
      for (const fn of [...timers.values()]) fn();
      render();
    },
    pending,
    timers,
    id,
  };
}

test("a frame that never loads gives way to retry; a ready player starts by itself", () => {
  const f = fixture();
  assert.equal(f.find("iframe"), undefined);
  f.click();
  const oldFrame = f.frame();
  assert.equal(f.find("iframe")!.props["aria-hidden"], true);
  assert.equal(f.find("iframe")!.props.tabIndex, -1);
  f.timeout();
  assert.equal(f.find("iframe"), undefined);
  assert.equal(f.find("button")!.props["aria-label"], "TikTok erneut laden");
  assert.ok(f.find("a"));
  f.click();
  f.send("onPlayerReady", oldFrame);
  assert.equal(f.find("iframe")!.props["aria-hidden"], true);
  f.send("onPlayerReady", f.frame(), "https://fake.example");
  assert.equal(f.find("iframe")!.props["aria-hidden"], true);
  f.send("onPlayerReady");
  assert.equal(f.find("iframe")!.props["aria-hidden"], false);
  assert.equal(
    JSON.stringify(f.sent()),
    JSON.stringify([[{ type: "play", "x-tiktok-player": true }, "https://www.tiktok.com"]]),
  );
  assert.equal(f.timers.size, 0);
  f.send("onPlayerError");
  assert.equal(f.find("iframe"), undefined);
  assert.ok(f.find("a"));
});

test("a loaded player that never reports back is shown instead of being thrown away", () => {
  const f = fixture();
  f.click();
  f.loaded();
  f.timeout();
  assert.equal(f.find("iframe")!.props["aria-hidden"], false);
  assert.equal(f.timers.size, 0);
  assert.equal(f.sent().length, 0);
  f.send("onPlayerReady");
  assert.equal(f.sent().length, 1);
  f.send("onError");
  assert.equal(f.find("button")!.props["aria-label"], "TikTok erneut laden");
});

test("cancelled short-link response cannot open a player later", async () => {
  const f = fixture(true);
  f.click();
  assert.equal(f.pending.length, 1);
  assert.equal(f.find("iframe"), undefined);
  f.close();
  f.pending[0]({ videoId: f.id });
  for (let i = 0; i < 8; i++) await Promise.resolve();
  f.render();
  assert.equal(f.find("iframe"), undefined);
  f.click();
  f.pending[1]({ videoId: f.id });
  for (let i = 0; i < 8; i++) await Promise.resolve();
  f.render();
  assert.equal(f.find("iframe")!.props["aria-hidden"], true);
  f.send("onPlayerReady");
  assert.equal(f.find("iframe")!.props["aria-hidden"], false);
  f.close();
  assert.equal(f.find("iframe"), undefined);
  assert.equal(f.timers.size, 0);
});
