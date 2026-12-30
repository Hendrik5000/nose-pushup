/**
 * Alo 1.233: Sicherheitszentrum (Phase 4) — Kategorie, Verdrahtung und
 * ehrliche Grenzen als Quell-Regressionstest.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  PROFILE_SETTINGS_CATEGORIES,
  PROFILE_SETTINGS_GROUPS,
  isProfileSettingsCategory,
} from "../src/lib/profile-settings.ts";

const read = (path: string) => readFileSync(path, "utf8");

test("Alo 1.233: Sicherheitszentrum ist registrierte Einstellungs-Kategorie", () => {
  const category = PROFILE_SETTINGS_CATEGORIES.find((entry) => entry.id === "security");
  assert.ok(category, "Kategorie security fehlt");
  assert.equal(category.title, "Sicherheitszentrum");
  assert.ok(isProfileSettingsCategory("security"));
  const group = PROFILE_SETTINGS_GROUPS.find((entry) =>
    (entry.categories as readonly string[]).includes("security"),
  );
  assert.ok(group, "keine Gruppe führt zum Sicherheitszentrum");
  assert.equal(group.title, "Deine Daten und Hilfe");
});

test("Alo 1.233: Sicherheitszentrum verweist nur auf echte, vorhandene Funktionen", () => {
  const panel = read("src/components/settings/SecurityCenterPanel.tsx");
  // Verlinkte Bestandsfunktionen:
  assert.ok(panel.includes('params={{ appId: "mira" }}'), "Mira-Datenfreigaben-Link fehlt");
  assert.ok(panel.includes('params={{ category: "privacy" }}'), "Datenschutz-Link fehlt");
  assert.ok(panel.includes('to="/ai"'), "Mira-Einstellungen-Link fehlt");
  assert.ok(panel.includes('params={{ category: "alo-lokal" }}'), "Meine-Alo-Daten-Link fehlt");
  // Konto-Datenexport über die neue Lib:
  assert.ok(panel.includes("collectAccountData"), "Konto-Datenexport fehlt");
  assert.ok(panel.includes("@/integrations/supabase/client"), "Supabase-Client-Bindung fehlt");
  // Ehrliche Zustände:
  assert.ok(panel.includes('role="status"'), "Erfolgsmeldung ohne role=status");
  assert.ok(panel.includes('role="alert"'), "Fehlermeldung ohne role=alert");
  assert.ok(panel.includes("Export l\u00e4uft\u2026"), "Ladezustand fehlt");
  // Ehrliche Grenzen (keine simulierten Funktionen):
  assert.ok(panel.includes("nicht angeboten"), "Grenze Datenbankphase muss benannt sein");
  assert.ok(
    panel.includes("Eine Liste deiner angemeldeten Geräte gibt es noch nicht."),
    "Geräte-/Sitzungslücke muss benannt sein",
  );
});

test("Alo 1.233: Kategorie ist in der Profil-Seite verdrahtet", () => {
  const impl = read("src/routes/_authenticated/profile-page-impl.tsx");
  assert.ok(impl.includes('case "security":'), "case security fehlt");
  assert.ok(
    impl.includes("<SecurityCenterPanel userId={profile?.id ?? null} />"),
    "Panel bekommt keine userId",
  );
  assert.ok(impl.includes('from "@/components/settings/SecurityCenterPanel"'), "Import fehlt");
});
