/**
 * Alo 1.233: Deployment-/Migrations-/Rollback-Doku und Security-Audit
 * (Phase 9) — verhindert Drift und falsche Abnahme-Claims.
 */
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(path, "utf8");

test("Alo 1.233: Deployment-Doku existiert und stimmt mit dem Repo überein", () => {
  assert.ok(existsSync("docs/DEPLOYMENT.md"), "docs/DEPLOYMENT.md fehlt");
  const doc = read("docs/DEPLOYMENT.md");
  const vercel = read("vercel.json");
  // Behauptete Fakten müssen im Repo gelten:
  assert.ok(
    vercel.includes('"buildCommand": "npm run build"'),
    "vercel.json buildCommand geändert",
  );
  assert.ok(doc.includes("manuell durch den Owner"), "Auto-Deploy-Pause muss dokumentiert bleiben");
  assert.ok(
    doc.includes("20261117150000_friend_app_shares.sql"),
    "offene Migration muss benannt sein",
  );
  assert.ok(existsSync("supabase/migrations"), "Migrations-Ordner fehlt");
  // Ehrliche Grenzen:
  assert.ok(
    doc.includes("kein automatisierter Rollback-Test"),
    "Rollback-Grenze muss ehrlich sein",
  );
  assert.ok(doc.includes("Datenbankphase"), "DB-Sperr-Reihenfolge muss referenziert sein");
});

test("Alo 1.233: Security-Audit bleibt ehrlich (kein Pentest-Claim)", () => {
  assert.ok(existsSync("docs/SECURITY-AUDIT.md"), "docs/SECURITY-AUDIT.md fehlt");
  const doc = read("docs/SECURITY-AUDIT.md");
  assert.ok(doc.includes("noopener,noreferrer"), "window.open-Befund muss dokumentiert sein");
  assert.ok(
    doc.includes("process.env.SUPABASE_SERVICE_ROLE_KEY"),
    "Service-Role-Key-Behandlung muss dokumentiert sein",
  );
  assert.ok(doc.includes("Kein Penetrationstest"), "Fehlender Pentest muss benannt sein");
  assert.ok(doc.includes("BYOK"), "BYOK-Handling muss dokumentiert sein");
  // Keine erfundenen Abschluss-Zertifikate:
  assert.ok(
    !/bestanden.*Penetrationstest|Penetrationstest.*bestanden/i.test(doc),
    "Kein Pentest-Erfolgs-Claim",
  );
});
