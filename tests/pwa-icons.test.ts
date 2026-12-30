import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const root = new URL("../", import.meta.url);

function readProjectFile(path: string): string {
  return readFileSync(new URL(path, root), "utf8");
}

test("all Alo launcher and notification icons are valid square PNGs at their intended sizes", () => {
  for (const [path, size] of [
    ["public/alo-icon-512.png", 512],
    ["public/alo-icon-192.png", 192],
    ["public/alo-apple-touch-icon.png", 180],
    ["public/favicon.png", 128],
  ] as const) {
    const png = readFileSync(new URL(path, root));
    assert.ok(png.subarray(0, 8).equals(pngSignature), `${path} is a PNG`);
    assert.equal(png.readUInt32BE(16), size, `${path} width`);
    assert.equal(png.readUInt32BE(20), size, `${path} height`);
  }
});

test("the manifest, document head, service worker and notifications still point at existing icon paths", () => {
  const manifest = JSON.parse(readProjectFile("src/lib/alo-web-manifest.json")) as {
    icons: Array<{ src: string; sizes: string; purpose?: string }>;
  };
  assert.ok(
    manifest.icons.some((icon) => icon.src === "/alo-icon-192.png" && icon.sizes === "192x192"),
  );
  assert.ok(
    manifest.icons.some(
      (icon) =>
        icon.src === "/alo-icon-512.png" &&
        icon.sizes === "512x512" &&
        icon.purpose?.includes("maskable"),
    ),
  );
  assert.match(readProjectFile("src/routes/__root.tsx"), /href: "\/alo-icon-192\.png"/);
  assert.match(readProjectFile("src/routes/__root.tsx"), /href: "\/alo-apple-touch-icon\.png"/);
  assert.match(readProjectFile("public/sw.js"), /icon: "\/alo-icon-192\.png"/);
  assert.match(readProjectFile("src/lib/notifications.ts"), /icon: "\/favicon\.png"/);
});

test("the manifest exposes Android home-screen shortcuts for every main Alo app", () => {
  const manifest = JSON.parse(readProjectFile("src/lib/alo-web-manifest.json")) as {
    shortcuts: Array<{
      name: string;
      short_name: string;
      url: string;
      icons: Array<{ src: string }>;
    }>;
  };
  const expected = [
    ["Training", "/training"],
    ["Mira", "/ai"],
    ["Nexus", "/chat"],
    ["Alo Sports", "/sports"],
    ["Gesundheit", "/health"],
    ["Spiele", "/games"],
    ["Marketplace", "/marketplace"],
    ["Browser", "/browser"],
  ] as const;
  assert.equal(manifest.shortcuts.length, expected.length);
  assert.ok(!manifest.shortcuts.some((entry) => entry.url === "/football"));
  for (const [name, url] of expected) {
    const shortcut = manifest.shortcuts.find((entry) => entry.url === url);
    assert.ok(shortcut, `shortcut for ${url} should exist`);
    assert.equal(shortcut.name, name);
    assert.ok(shortcut.short_name.length > 0, `${url} needs a short_name`);
    assert.ok(
      shortcut.icons.some(
        (icon) =>
          icon.src.startsWith("/shortcut-icons/") &&
          readFileSync(new URL("public" + icon.src, root))
            .subarray(0, 8)
            .equals(pngSignature),
      ),
      `${url} shortcut needs an icon`,
    );
    // The launcher cuts its own shape out of a picture that reaches every edge.
    const mask = shortcut.icons.find((icon) => icon.purpose === "maskable");
    assert.ok(mask, `${url} shortcut needs a maskable icon`);
    const png = readFileSync(new URL("public" + mask.src, root));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, mask.sizes);
  }
});

test("the launcher manifest keeps stable identity and only serves caller-selected safe shortcuts", async () => {
  const { aloManifestForCookie, launcherShortcutCookie, renderAloManifest } =
    await import("../src/lib/alo-launcher-shortcuts.ts");
  const mixed =
    "session=not-a-preference; alo_launcher_shortcuts_v1=games,nexus,games,browser,health,sports,https://example.invalid";
  const config = aloManifestForCookie(mixed);
  assert.equal(config.id, "/");
  assert.deepEqual(
    config.shortcuts.map((x) => x.url),
    ["/games", "/chat", "/browser", "/health"],
  );
  assert.deepEqual(
    aloManifestForCookie("alo_launcher_shortcuts_v1=football,sports").shortcuts.map((x) => x.url),
    ["/sports"],
  );
  assert.deepEqual(aloManifestForCookie("alo_launcher_shortcuts_v1=none").shortcuts, []);
  assert.equal(aloManifestForCookie("").shortcuts[0].url, "/training");
  assert.match(launcherShortcutCookie(["mira"], true), /SameSite=Lax; Secure$/);
  const response = renderAloManifest(
    new Request("https://alo.invalid/manifest.webmanifest", { headers: { cookie: mixed } }),
  );
  assert.equal(response.headers.get("Vary"), "Cookie");
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.match(response.headers.get("Content-Type") ?? "", /application\/manifest\+json/);
  assert.deepEqual((await response.json()).shortcuts, config.shortcuts);
});
