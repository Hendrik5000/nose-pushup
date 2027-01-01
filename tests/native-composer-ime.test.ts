import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";
import {
  composerKeyboardAvoidanceEnabled,
  observeAndroidKeyboardVisibility,
} from "../expo/composer-keyboard.ts";

const text = readFileSync(new URL("../expo/index.js", import.meta.url), "utf8");
const source = ts.createSourceFile(
  "index.js",
  text,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.JSX,
);
type Component = ts.JsxElement | ts.JsxSelfClosingElement;
function elements(root: ts.Node): Component[] {
  const found: Component[] = [];
  function visit(node: ts.Node) {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) found.push(node);
    ts.forEachChild(node, visit);
  }
  visit(root);
  return found;
}
function opening(node: Component) {
  return ts.isJsxElement(node) ? node.openingElement : node;
}
function tag(node: Component) {
  return opening(node).tagName.getText(source);
}
function attr(node: Component, name: string) {
  const item = opening(node).attributes.properties.find(
    (part): part is ts.JsxAttribute =>
      ts.isJsxAttribute(part) && part.name.getText(source) === name,
  );
  return item?.initializer?.getText(source);
}
const shell = source.statements.find(
  (node): node is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(node) && node.name?.text === "Shell",
);
assert(shell);

test("native Shell's IME frame surrounds both controlled chat composers and dock without remounting", () => {
  const frames = elements(shell).filter((node) => tag(node) === "KeyboardAvoidingView");
  assert.equal(frames.length, 1);
  const frame = frames[0];
  assert(ts.isJsxElement(frame));
  assert(ts.isJsxElement(frame.parent));
  assert.equal(tag(frame.parent), "SafeAreaView");
  assert.equal(attr(frame, "style"), "{{ flex: 1 }}");
  assert.equal(attr(frame, "behavior"), '"padding"');
  assert.match(
    attr(frame, "enabled") ?? "",
    /composerKeyboardAvoidanceEnabled\(\s*ai \|\| \(chat && writable\(peer\)\),\s*Platform\.OS,\s*androidKeyboardVisible,?\s*\)/,
  );
  assert.match(
    shell.getText(source),
    /useState\(\s*\(\) => Platform\.OS === "android" && Keyboard\.isVisible\(\),?\s*\)/,
  );
  assert.match(
    shell.getText(source),
    /useEffect\(\(\) => \{\s*if \(Platform\.OS === "android"\)\s*return observeAndroidKeyboardVisibility\(Keyboard, setAndroidKeyboardVisible\);\s*\}, \[\]\)/,
  );
  assert.equal(attr(frame, "key"), undefined);
  assert.equal(attr(frame, "keyboardVerticalOffset"), undefined);

  const contained = elements(frame);
  const composer = contained.find(
    (node) => tag(node) === "View" && attr(node, "ref") === "{composer}",
  );
  assert(composer, "the native composer itself must be inside the IME frame");
  const input = elements(composer).find((node) => tag(node) === "TextInput");
  assert(input);
  assert.equal(attr(input, "value"), '{ai ? (request.current ? "" : prompt) : draft}');
  assert.equal(attr(input, "onChangeText"), "{ai ? P : A}");
  const send = elements(composer).find(
    (node) => tag(node) === "Icon" && attr(node, "label")?.includes('"Senden"'),
  );
  assert(send, "Send must be inside the same frame as the input");
  assert.equal(
    attr(send, "onPress"),
    "{ai && request.current ? () => request.current?.abort() : send}",
  );
  assert(contained.some((node) => tag(node) === "Dock"));
  assert(contained.some((node) => tag(node) === "Horizon"));
  assert(
    contained.some(
      (node) => tag(node) === "View" && attr(node, "style") === "{{ flex: 1, minHeight: 0 }}",
    ),
  );
});

test("Expo keeps adjustResize configuration and review overlay preserves the launcher's soft input mode", () => {
  const app = JSON.parse(readFileSync(new URL("../expo/app.json", import.meta.url), "utf8"));
  assert.equal(app.expo.android.softwareKeyboardLayoutMode, "resize");
  const require = createRequire(import.meta.url);
  const { isolateEmulatorManifest } = require("../expo/prepare-emulator.cjs");
  const manifest = {
    manifest: {
      application: [
        {
          activity: [
            {
              $: { "android:name": ".MainActivity", "android:windowSoftInputMode": "adjustResize" },
              "intent-filter": [
                {
                  action: [{ $: { "android:name": "android.intent.action.MAIN" } }],
                  category: [{ $: { "android:name": "android.intent.category.LAUNCHER" } }],
                },
                {
                  action: [{ $: { "android:name": "android.intent.action.VIEW" } }],
                  category: [{ $: { "android:name": "android.intent.category.BROWSABLE" } }],
                },
              ],
            },
          ],
        },
      ],
    },
  };
  const reviewed = isolateEmulatorManifest(manifest);
  const launch = reviewed.manifest.application[0].activity[0];
  assert.equal(launch.$["android:windowSoftInputMode"], "adjustResize");
  assert.equal(launch["intent-filter"].length, 1);
});

// Analytical check of RN 0.81.5 KeyboardAvoidingView's padding behavior; this is
// not an emulator measurement. Its independent on-device acceptance checks the
// actual focused input and Send touch target above the real IME.
function remainingBottom(frameTop: number, frameBottom: number, keyboardTop: number) {
  const overlap = Math.max(frameTop + (frameBottom - frameTop) - keyboardTop, 0);
  return { overlap, bottom: frameBottom - overlap };
}
test("IME inset model covers the #14 390×800 screenshot, smaller portrait, resize and dismissal", () => {
  // 780×1600 at density 320: the diagnostic IME starts around y=940 px =470 dp.
  assert.deepEqual(remainingBottom(24, 776, 470), { overlap: 306, bottom: 470 });
  assert.deepEqual(remainingBottom(24, 470, 470), { overlap: 0, bottom: 470 });
  assert.deepEqual(remainingBottom(24, 776, 800), { overlap: 0, bottom: 776 });
  // A 320×568 portrait frame still has room for header, 66 dp Dock and composer.
  const small = remainingBottom(24, 544, 327);
  assert.equal(small.bottom, 327);
  const composerBottom = small.bottom - 66;
  assert(composerBottom - 64 > 24 + 78);
});

type IMEEvent = "keyboardDidShow" | "keyboardDidHide";
function keyboardFixture(
  initial: boolean,
  afterSubscribe?: (event: IMEEvent, setVisible: (next: boolean) => void) => void,
) {
  let visible = initial;
  const callbacks = {
    keyboardDidShow: new Set<() => void>(),
    keyboardDidHide: new Set<() => void>(),
  };
  const removals: IMEEvent[] = [];
  const keyboard = {
    isVisible: () => visible,
    addListener(event: IMEEvent, callback: () => void) {
      callbacks[event].add(callback);
      afterSubscribe?.(event, (next) => (visible = next));
      return {
        remove() {
          callbacks[event].delete(callback);
          removals.push(event);
        },
      };
    },
  };
  return {
    keyboard,
    callbacks,
    removals,
    emit(event: IMEEvent) {
      visible = event === "keyboardDidShow";
      for (const callback of callbacks[event]) callback();
    },
  };
}

test("Android observer samples a keyboard already open, then records actual hide and reopening events", () => {
  const fixture = keyboardFixture(true);
  const seen: boolean[] = [];
  const stop = observeAndroidKeyboardVisibility(fixture.keyboard, (visible) => seen.push(visible));
  assert.deepEqual(seen, [true], "mount while open");
  fixture.emit("keyboardDidHide");
  fixture.emit("keyboardDidShow");
  fixture.emit("keyboardDidHide");
  assert.deepEqual(seen, [true, false, true, false]);
  stop();
  assert.deepEqual(fixture.removals, ["keyboardDidShow", "keyboardDidHide"]);
});

test("resampling after both subscriptions closes the render-to-effect visibility race", () => {
  const fixture = keyboardFixture(false, (event, update) => {
    // The IME became visible before the component finished subscribing.
    if (event === "keyboardDidHide") update(true);
  });
  const seen: boolean[] = [];
  const stop = observeAndroidKeyboardVisibility(fixture.keyboard, (visible) => seen.push(visible));
  assert.deepEqual(seen, [true]);
  fixture.emit("keyboardDidHide");
  assert.deepEqual(seen, [true, false]);
  stop();
});

test("observer cleanup rejects stale native callbacks after an account remount", () => {
  const fixture = keyboardFixture(false);
  const previous: boolean[] = [];
  const stop = observeAndroidKeyboardVisibility(fixture.keyboard, (visible) =>
    previous.push(visible),
  );
  const queuedShow = [...fixture.callbacks.keyboardDidShow][0];
  const queuedHide = [...fixture.callbacks.keyboardDidHide][0];
  stop();
  const next: boolean[] = [];
  const stopNext = observeAndroidKeyboardVisibility(fixture.keyboard, (visible) =>
    next.push(visible),
  );
  queuedShow();
  queuedHide();
  fixture.emit("keyboardDidShow");
  fixture.emit("keyboardDidHide");
  assert.deepEqual(previous, [false]);
  assert.deepEqual(next, [false, true, false]);
  stopNext();
});

test("route changes never reserve hidden Android IME space and iOS keeps native avoidance", () => {
  const fixture = keyboardFixture(true);
  let keyboardVisible = false;
  const stop = observeAndroidKeyboardVisibility(
    fixture.keyboard,
    (visible) => (keyboardVisible = visible),
  );
  assert.equal(composerKeyboardAvoidanceEnabled(true, "android", keyboardVisible), true);
  assert.equal(composerKeyboardAvoidanceEnabled(false, "android", keyboardVisible), false);
  assert.equal(composerKeyboardAvoidanceEnabled(true, "android", keyboardVisible), true);
  fixture.emit("keyboardDidHide");
  assert.equal(composerKeyboardAvoidanceEnabled(true, "android", keyboardVisible), false);
  assert.equal(composerKeyboardAvoidanceEnabled(false, "android", keyboardVisible), false);
  fixture.emit("keyboardDidShow");
  assert.equal(composerKeyboardAvoidanceEnabled(true, "android", keyboardVisible), true);
  stop();
  for (const visible of [true, false]) {
    assert.equal(composerKeyboardAvoidanceEnabled(true, "ios", visible), true);
    assert.equal(composerKeyboardAvoidanceEnabled(false, "ios", visible), false);
  }
});

test("hidden-frame residual of the observed #17 size cannot influence the Android layout", () => {
  // Analytical model only: #17 visually leaves a 32 dp gap before the system bar.
  // The actual hidden event's coordinates were not captured in that run.
  const baselineBottom = 752;
  const hiddenFrameModel = remainingBottom(24, baselineBottom, 720);
  assert.deepEqual(hiddenFrameModel, { overlap: 32, bottom: 720 });
  const enabled = composerKeyboardAvoidanceEnabled(true, "android", false);
  assert.equal(baselineBottom - (enabled ? hiddenFrameModel.overlap : 0), baselineBottom);
});
