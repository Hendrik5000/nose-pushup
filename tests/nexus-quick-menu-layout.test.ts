import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("../src/components/chat/nexus-chat.css", import.meta.url), "utf8");
const rule = (selector: string) => {
  const start = css.indexOf(`\n${selector} {`);
  assert.ok(start >= 0, selector);
  return css.slice(start, css.indexOf("\n}\n", start));
};

test("only the messages scroll; the opened plus menu owns its own scroll area", () => {
  assert.match(
    rule(".nx-thread"),
    /flex: 1 1 0;[\s\S]*min-height: 0;[\s\S]*overflow: hidden auto;/,
  );
  assert.match(rule(".nx-tray"), /max-height: min\(16rem, 42dvh\);[\s\S]*overflow-y: auto;/);
  assert.match(rule(".nx-tray"), /overscroll-behavior: contain;/);
});

test("quick replies wrap responsively with touch targets and no composer overlay", () => {
  assert.match(rule(".nx-quick"), /flex-wrap: wrap;[\s\S]*min-height: 44px;/);
  assert.match(rule(".nx-composer"), /flex: 0 0 auto;/);
  for (const selector of [".nx-composer", ".nx-composer-row", ".nx-tray", ".nx-quick"])
    assert.doesNotMatch(rule(selector), /position: (?:fixed|absolute|sticky)/, selector);
});
