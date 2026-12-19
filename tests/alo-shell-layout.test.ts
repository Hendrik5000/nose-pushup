import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const styles = readFileSync("src/alo-mobile-shell.css", "utf8");

test("Alo shell floating controls use layout centering, not transforms suppressed by Studio", () => {
  for (const selector of ["search", "dock", "edit", "notice"]) {
    const rule = styles.match(new RegExp(`\\.alo-shell-${selector} \\{([^}]+)\\}`))?.[1] ?? "";
    assert.match(rule, /position: fixed/);
    assert.match(rule, /inset-inline: 0/);
    assert.match(rule, /margin(?:-inline)?: (?:0 )?auto/);
    assert.doesNotMatch(rule, /(?:transform|translate|left: 50%)/);
  }
});

test("the Alo pilot allows narrow scrollable viewports to shrink below the site minimum", () => {
  assert.match(
    styles,
    /html\[data-alo-mobile-shell="true"\],\s*html\[data-alo-mobile-shell="true"\] body \{\s*min-width: 0;/,
  );
});

test("Nexus shares the Alo dock and reserves a separate row for it", () => {
  const route = readFileSync("src/routes/_authenticated/route.tsx", "utf8");
  const shell = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
  assert.match(route, /const useAloDock = .*pathname === "\/chat"/);
  assert.match(shell, /data-alo-nexus=\{pathname === "\/chat" \|\| undefined\}/);
  assert.match(styles, /\[data-alo-nexus\] \{[^}]*grid-template-rows: minmax\(0, 1fr\) auto/);
  assert.match(styles, /\[data-alo-nexus\] \.alo-shell-dock \{\s*position: relative/);
});
