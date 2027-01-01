// Actual JSX branches for the local Mira tool surface; no device/session or provider.
const { transformSync } = require("@babel/core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const React = {
  __esModule: true,
  createElement(type, props, ...children) {
    return { type, props, children };
  },
};
React.default = React;
const cache = {
  react: React,
  "react-native": { useWindowDimensions: () => ({ width: 390, fontScale: 1 }) },
  "./Theme": { View: "View", Text: "Text", Pressable: "Pressable" },
};
function load(name) {
  name = name.replace(/\.ts$/, "");
  if (cache[name]) return cache[name];
  const file = [".js", ".ts"]
    .map((extension) => path.join(__dirname, name + extension))
    .find((candidate) => fs.existsSync(candidate));
  assert.ok(file, name);
  const { code } = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: [
      ["@babel/plugin-transform-typescript", { isTSX: true }],
      "@babel/plugin-transform-react-jsx",
      "@babel/plugin-transform-modules-commonjs",
    ],
  });
  const api = {};
  new Function("exports", "require", code)(api, load);
  return (cache[name] = api);
}
const { NativeMiraLocalBadge, NativeMiraLocalExamples } = load("./NativeMiraLocalTools");
assert.match(JSON.stringify(NativeMiraLocalBadge()), /Keine KI-Anfrage/);
const picked = [];
const surface = NativeMiraLocalExamples({ pick: (value) => picked.push(value), disabled: false });
const disabled = NativeMiraLocalExamples({ pick: () => assert.fail("disabled"), disabled: true });
function buttons(node) {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!node || typeof node !== "object") return [];
  return [...(node.type === "Pressable" ? [node] : []), ...buttons(node.children)];
}
const actions = buttons(surface);
assert.equal(actions.length, 10);
assert.match(JSON.stringify(surface), /Direkt auf dem Gerät/);
assert.match(JSON.stringify(surface), /Text bearbeiten/);
assert.match(JSON.stringify(surface), /Lauf und Kraft auswerten/);
assert.match(JSON.stringify(surface), /Kraftwerte \(1RM\)/);
assert.match(JSON.stringify(surface), /Hantelscheiben: 70 kg mit 20 kg Stange/);
assert.match(JSON.stringify(surface), /Portionen umrechnen/);
actions.forEach((action) => action.props.onPress());
assert.equal(picked.length, 10);
assert.equal(picked[3], "Lauf und Kraft auswerten: ohne Geräte; 2:00, 0:45, 2:02");
assert.equal(picked[4], "1RM 100 kg x 5");
assert.equal(picked[5], "Rezept von 2 auf 4 Portionen:\n100 g Mehl\n200 ml Wasser");
assert.ok(buttons(disabled).every((action) => action.props.disabled));
const { answerNativeMiraLocal, nativeMiraDailyCommand } = load("./mira-local-turn");
assert.ok(picked.slice(0, 6).every((prompt) => answerNativeMiraLocal(prompt) !== null));
assert.deepEqual(picked.slice(6).map(nativeMiraDailyCommand), [
  "shopping-add",
  "shopping-read",
  "countdown-add",
  "countdown-read",
]);
// Verify the actual Shell uses the rendered local badge and turn outcome, not dead components.
const shell = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");
assert.match(shell, /<NativeMiraLocalExamples/);
assert.match(shell, /m\.localTool === true && <NativeMiraLocalBadge/);
assert.match(
  shell,
  /<NativeMiraLocalMetricCard\s+previous={history\[i - 1\]}\s+message={m}\s+account={spotlightAccount}\s+owner={uid}/,
);
assert.match(
  shell,
  /<NativeMiraLocalRecipeCard\s+previous={history\[i - 1\]}\s+message={m}\s+account={spotlightAccount}\s+owner={uid}/,
);
assert.equal(shell.match(/await runMira\(content, controller\)/g)?.length, 2);
assert.equal(shell.match(/await askMira\(/g)?.length ?? 0, 0);
assert.match(shell, /provider: \(text, providerHistory\) =>\s+askMira\(/);
assert.match(shell, /localAction:\s*\(command, text, current\) =>\s*runNativeMiraDailyAction\(/);
console.log("Native Mira local JSX, explicit example insertion and Shell wiring passed");

{
  const { NativeMiraTrainingCard } = load("./NativeMiraLocalTools");
  let current = true;
  const opened = [];
  const content = "Öffne das Glücksrad";
  const props = {
    previous: { role: "user", localTool: true, content },
    message: { role: "assistant", localTool: true, content: answerNativeMiraLocal(content) },
    owner: "alice",
    account: { owner: "alice", current: () => current },
    open: (id) => opened.push(id),
  };
  const card = NativeMiraTrainingCard(props);
  assert.equal(card.props.accessibilityLabel, "Glücksrad öffnen");
  assert.equal(NativeMiraTrainingCard({ ...props, owner: "other" }), null);
  assert.equal(
    NativeMiraTrainingCard({ ...props, message: { ...props.message, content: "Andere Antwort" } }),
    null,
  );
  assert.deepEqual(opened, []);
  card.props.onPress();
  current = false;
  card.props.onPress();
  assert.deepEqual(opened, ["wheel"]);
}
