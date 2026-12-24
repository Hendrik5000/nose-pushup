import {
  MARKETPLACE_FLEX_MANIFEST_SCHEMA_VERSION,
  MARKETPLACE_PERSONAL_DATA_MANIFEST_SCHEMA_VERSION,
  validateMarketplaceAuthoredManifest,
  type MarketplaceAuthoredManifest,
} from "./marketplace-authoring";

import { buildLocalMiraGameStarter } from "./mira-local-game-starter";

export const MIRA_LOCAL_APP_TEMPLATE_LABEL = "lokaler Vorlage (ohne KI-Anbieter)";
export const MIRA_LOCAL_APP_TEMPLATE_EXAMPLE =
  "Erstelle eine Checklisten-App namens Reise mit Punkten: Ausweis; Wasser; Ladekabel";

// Only the explicitly specified template grammar may build a draft without a model.
// A generic game request selects the explicit, fixed playable quiz starter. No arbitrary scripts, host actions, data access or network calls.
export function buildLocalMiraAppTemplate(text: string): MarketplaceAuthoredManifest | null {
  if (text.length > 2000) return null;
  const game = buildLocalMiraGameStarter(text);
  if (game) return game;
  const checklist = text
    .trim()
    .match(
      /^(?:Erstelle|Baue)(?: mir)? eine (?:Checklisten|Checkliste)-App namens ([^:;\r\n]+) mit Punkten:\s*(.+)$/iu,
    );
  const log = text
    .trim()
    .match(
      /^(?:Erstelle|Baue)(?: mir)? eine Protokoll-App namens ([^:;\r\n]+) mit Feldern:\s*(.+)$/iu,
    );
  const timer = text
    .trim()
    .match(
      /^(?:Erstelle|Baue)(?: mir)? eine Timer-App namens ([^:;\r\n]+) mit (\d{1,4}) (Minuten?|Sekunden?)\.?$/iu,
    );
  if (!checklist && !log && !timer) return null;
  try {
    if (checklist) {
      const [, name, rawItems] = checklist;
      const items = rawItems.split(";").map((item) => item.trim());
      return validateMarketplaceAuthoredManifest({
        schemaVersion: MARKETPLACE_FLEX_MANIFEST_SCHEMA_VERSION,
        name: name.trim(),
        description: "Persönliche Checkliste · Abhakstand nur auf diesem Gerät.",
        icon: "today",
        blocks: [{ type: "checklist", title: name.trim(), items }],
      });
    }
    if (timer) {
      const [, name, count, unit] = timer;
      const seconds = Number(count) * (/^min/i.test(unit) ? 60 : 1);
      return validateMarketplaceAuthoredManifest({
        schemaVersion: MARKETPLACE_FLEX_MANIFEST_SCHEMA_VERSION,
        name: name.trim(),
        description: "Persönlicher Fokus-Timer · läuft nur in der geöffneten Ansicht.",
        icon: "alarm",
        blocks: [{ type: "timer", title: name.trim(), seconds }],
      });
    }
    const [, name, rawFields] = log!;
    const fields = rawFields.split(";").map((field) => {
      const match = field.trim().match(/^(Text|Zahl|Datum) ([^:;\r\n]+)$/iu);
      if (!match) throw new Error("Unbekannter Feldtyp");
      const type = { text: "text", zahl: "number", datum: "date" }[
        match[1].toLocaleLowerCase("de-DE")
      ];
      return { type, label: match[2].trim() };
    });
    return validateMarketplaceAuthoredManifest({
      schemaVersion: MARKETPLACE_PERSONAL_DATA_MANIFEST_SCHEMA_VERSION,
      name: name.trim(),
      description: "Persönliches Protokoll · Einträge nur auf diesem Gerät.",
      icon: "capture",
      blocks: [{ type: "entry-log", title: name.trim(), submitLabel: "Eintrag speichern", fields }],
    });
  } catch {
    return null;
  }
}
