import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const css = readFileSync(new URL("../src/alo-mobile-shell.css", import.meta.url), "utf8");
const packageCss = css.slice(css.indexOf("/* Keep the quick replies compact"));
test("collapsed quick options stay compact, expanded menu owns its scroll area", () => {
  assert.match(
    packageCss,
    /\.alo-chat-quick-options\s*\{[^}]*max-height:\s*44px;[^}]*overflow:\s*hidden;/,
  );
  assert.match(
    packageCss,
    /\.alo-chat-quick-options\[open\]\s*\{[^}]*overflow-y:\s*auto;[^}]*overscroll-behavior-y:\s*contain;/,
  );
  assert.match(
    packageCss,
    /\.alo-chat-quick-options\[open\]\s*> summary\s*\{[^}]*position:\s*sticky;[^}]*inset-block-start:\s*0;/,
  );
});
test("quick replies wrap responsively with touch targets and no composer overlay", () => {
  assert.match(
    packageCss,
    /grid-template-columns:\s*repeat\(auto-fit, minmax\(min\(100%, 8\.5rem\), 1fr\)\);/,
  );
  assert.match(packageCss, /min-height:\s*44px;/);
  assert.doesNotMatch(packageCss, /position:\s*(fixed|absolute)/);
  assert.match(
    css,
    /\.community-conversation > :is\(\.sport-chat-composer, \.community-chat-composer\)\s*\{\s*position:\s*static !important;/,
  );
  assert.match(css, /\.sport-chat-message-list\s*\{\s*flex:\s*1 1 0 !important;/);
});
