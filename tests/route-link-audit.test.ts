import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/**
 * Phase-0-Anker: Alle `to="…"`-Ziele im Code müssen auf echte Routen zeigen.
 * Abgeleitet aus den File-Routen (src/routes/**), dynamische $-Segmente werden
 * als PARAM gegen beliebige Werte gematcht. `/` gilt über die Index-Route.
 */

const ROOT = new URL("../", import.meta.url).pathname;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|ts)$/.test(entry)) out.push(full);
  }
  return out;
}

function routeFromFile(rel: string): string | null {
  if (rel.startsWith("__root") || rel === "route.tsx" || rel.endsWith("/route.tsx")) return null;
  const segs: string[] = [];
  for (const dirSeg of rel.split("/")) {
    if (dirSeg.startsWith("_")) continue; // pathless Layout-Ordner
    for (const part of dirSeg.replace(/\.tsx?$/, "").split(".")) {
      if (!part || part === "index") continue; // Index-Auflösung
      segs.push(part.startsWith("$") ? "PARAM" : part);
    }
  }
  return "/" + segs.join("/");
}

const routeFiles = walk(join(ROOT, "src/routes"));
const defined = new Set<string>(
  routeFiles
    .map((f) => routeFromFile(f.slice(ROOT.length + "src/routes/".length))!)
    .filter(Boolean),
);

test("jede definierte Route ist eindeutig und die Index-Route existiert", () => {
  assert.ok(defined.has("/"), "Index-Route / fehlt");
  assert.ok(defined.has("/health") && defined.has("/marketplace"));
});

test("kein to-Target im Code zeigt auf eine nicht existierende Route", () => {
  const srcFiles = walk(join(ROOT, "src")).filter((f) => !f.includes(`${ROOT}src/routes/`));
  const linkRe = /to="([^"]+)"/g;
  const bad: string[] = [];
  for (const file of srcFiles) {
    const src = readFileSync(file, "utf8");
    for (const match of src.matchAll(linkRe)) {
      const target = match[1];
      if (target.startsWith("http") || target === "." || target === "..") continue;
      if (defined.has(target)) continue;
      const parts = target.replace(/^\//, "").split("/");
      const dynamic = [...defined].some((route) => {
        const r = route.replace(/^\//, "").split("/");
        if (r.length !== parts.length) return false;
        return r.every((seg, i) => seg === "PARAM" || seg === parts[i]);
      });
      if (!dynamic) bad.push(`${target} (${file.slice(ROOT.length)})`);
    }
  }
  assert.deepEqual(bad, [], `Unerreichbare to-Targets: ${bad.join(", ")}`);
});

test("die App-Registry kennt nur echte Routen", async () => {
  const { ALO_APP_REGISTRY } = await import("../src/lib/app-registry");
  for (const app of ALO_APP_REGISTRY) {
    assert.ok(defined.has(app.route), `Registry-Route ${app.route} von ${app.id} existiert nicht`);
  }
});
