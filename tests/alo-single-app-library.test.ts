import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file: string) => readFileSync(`src/${file}`, "utf8");

test("plain and legacy app-library links share one shell, without the former directory", () => {
  const route = read("routes/_authenticated/areas.tsx");
  const layout = read("routes/_authenticated/route.tsx");
  const shell = read("components/alo/AloMobileShell.tsx");

  assert.match(route, /createFileRoute\("\/_authenticated\/areas"\)/);
  assert.match(route, /component: \(\) => null/);
  assert.doesNotMatch(route, /HomeAppMenuLayout|studio-areas/);
  assert.match(layout, /const library = pathname === "\/areas";/);
  assert.match(layout, /pathname === "\/ai"\s*\|\|\s*library/);
  assert.doesNotMatch(layout, /get\("view"\) === "library"/);
  assert.match(shell, /Alle Alo-Apps/);
  assert.match(shell, /HOME_OTHER_AREAS\.map/);
  assert.match(shell, /href: "\/exercises"/);
  assert.match(shell, /title=\{app.description\}/);
});

test("the private Leitstelle is linked from the catalog, dock and folders without changing access", () => {
  const shell = readFileSync(
    new URL("../src/components/alo/AloMobileShell.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    shell,
    /id: "leitstelle"[\s\S]*?href: "https:\/\/alo-leitstelle\.steadymast129\.chatgpt\.site"[\s\S]*?external: true/,
  );
  assert.match(shell, /target: "_blank", rel: "noopener noreferrer"/);
  assert.equal((shell.match(/\{\.\.\.externalAppAttributes\(app\)\}/g) ?? []).length, 3);
  assert.doesNotMatch(shell, /iframe[^\n]*chatgpt\.site/);
});
