import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const src = new URL("../src/", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(src, path), "utf8");
const files = (folder: string): string[] =>
  readdirSync(join(src, folder)).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(join(src, path)).isDirectory()) return files(path);
    return path.endsWith(".tsx") ? [path] : [];
  });

test("the shared page header always offers a way back and exactly one title", () => {
  const header = read("components/alo/AppPageHeader.tsx");
  assert.match(header, /\{back \?\? <AloHomeLink iconOnly \/>\}/);
  assert.equal((header.match(/<h1\b/g) ?? []).length, 1);
  const home = read("components/AloHomeLink.tsx");
  assert.match(home, /aria-label="Zur Alo-Startseite"/);
  assert.match(read("components/alo/alo-page-header.css"), /width: 2\.75rem;\s+height: 2\.75rem;/);
});

test("pages that bring their own way back give it a name", () => {
  const own = files("routes")
    .concat(files("components"))
    .filter((path) => /<AppPageHeader[^/]*?\sback=/.test(read(path)));
  assert.ok(own.length > 0);
  for (const path of own) {
    assert.match(read(path), /aria-label="Zurück zu |<AloHomeLink iconOnly/, path);
  }
});
