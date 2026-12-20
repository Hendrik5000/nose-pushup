import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Das Web-App-Manifest bereitet Alo auf den PC-Dashboard-Einsatz vor", () => {
  const manifest = JSON.parse(read("src/lib/alo-web-manifest.json"));
  assert.equal(manifest.display, "standalone");
  // PC-Fenster dürfen nicht in Hochformat gezwungen werden
  assert.equal(manifest.orientation, "any");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
  assert.equal(manifest.start_url, "/");
  assert.ok(manifest.shortcuts.length >= 5);
});

test("Alo ist per Tastatur bedienbar: '/' und Strg+K öffnen die Suche", () => {
  const workspace = read("src/components/alo/AloWorkspace.tsx");
  // Bestand: Strg/Cmd+K
  assert.match(workspace, /e\.key\.toLowerCase\(\) === "k"/);
  // Neu: "/" ohne Modifikator, aber nicht in Eingabefeldern
  assert.match(workspace, /e\.key === "\/" &&/);
  assert.match(
    workspace,
    /tag === "INPUT"[\s\S]{0,80}?tag === "TEXTAREA"[\s\S]{0,80}?tag === "SELECT"/,
  );
  assert.match(workspace, /target\?\.isContentEditable/);
  // Beide Wege öffnen denselben ehrlichen Launcher (keine zweite Suche)
  assert.ok(workspace.split("openLauncher()").length >= 3);
});

test("Die Such-Öffnung bleibt sitewide über das bestehende alo-open-Event", () => {
  const workspace = read("src/components/alo/AloWorkspace.tsx");
  assert.match(workspace, /addEventListener\("alo-open", launch\)/);
  const root = read("src/routes/__root.tsx");
  // Manifest + Service Worker sind verdrahtet (installierbares eigenes Fenster)
  assert.match(root, /rel: "manifest", href: "\/manifest\.webmanifest"/);
  assert.match(root, /navigator\.serviceWorker/);
});
