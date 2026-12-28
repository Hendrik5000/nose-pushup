import { validateMarketplaceAuthoredManifest } from "./marketplace-authoring";
export const icons = {
  today: "Kalender",
  collections: "Stapel",
  alarm: "Glocke",
  shortcuts: "Blitz",
};
export const colors = { mint: "#007664", blue: "#2753a6", plum: "#814177" };
export const types = {
  heading: "Überschrift",
  paragraph: "Text",
  list: "Liste",
  checklist: "Checkliste",
  timer: "Timer",
};
export type Block = { type: keyof typeof types; text: string; seconds: number };
export type LocalApp = {
  id: string;
  name: string;
  icon: keyof typeof icons;
  color: keyof typeof colors;
  blocks: Block[];
};
export function buildApp(app: LocalApp) {
  if (
    !app ||
    typeof app.name !== "string" ||
    !app.name.trim() ||
    typeof app.id !== "string" ||
    !app.id ||
    !Object.hasOwn(icons, app.icon) ||
    !Object.hasOwn(colors, app.color) ||
    !Array.isArray(app.blocks) ||
    !app.blocks.length ||
    app.blocks.length > 12
  )
    throw Error("Name, Symbol und 1 bis 12 Bausteine erforderlich.");
  return validateMarketplaceAuthoredManifest({
    schemaVersion: 3,
    name: app.name,
    icon: app.icon,
    description: "Meine persönliche App auf diesem Gerät.",
    blocks: app.blocks.map((block) => {
      if (!block || typeof block.text !== "string" || !Object.hasOwn(types, block.type))
        throw Error("Unbekannter Baustein.");
      const { type, text, seconds } = block;
      if (type === "timer") return { type, title: text, seconds };
      if (type === "list" || type === "checklist") {
        const items = text
          .split("\n")
          .map((v) => v.trim())
          .filter(Boolean);
        return type === "list" ? { type, items } : { type, items, title: "Checkliste" };
      }
      return { type, text };
    }),
  });
}
export function validApp(value: unknown): value is LocalApp {
  try {
    buildApp(value as LocalApp);
    return true;
  } catch {
    return false;
  }
}
