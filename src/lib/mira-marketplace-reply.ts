import {
  MARKETPLACE_MANIFEST_SCHEMA_VERSION,
  parseMarketplaceMiraManifestReply,
  type MarketplaceAuthoredManifest,
} from "./marketplace-authoring";
import { isExplicitMiraCodeRequest } from "./mira-response-policy";
import { describeMarketplaceFunctionality } from "./marketplace-runtime";

export type MiraMarketplacePresentation = {
  reply: string;
  manifest?: MarketplaceAuthoredManifest;
};

/** Explain what the validated app actually does and where it can be used. */
export function buildMiraMarketplaceAppCreationReply(
  manifest: MarketplaceAuthoredManifest,
  attachmentsNotSent = false,
) {
  const functionality = describeMarketplaceFunctionality(manifest);
  const sharingNote =
    manifest.schemaVersion <= MARKETPLACE_MANIFEST_SCHEMA_VERSION
      ? "Du kannst sie persönlich installieren. Eine gemeinsame Veröffentlichung ist nur mit bestätigtem Admin-Zugriff und deiner ausdrücklichen Bestätigung möglich."
      : "Du kannst sie persönlich installieren. Eine gemeinsame Veröffentlichung wird für diesen App-Typ derzeit nicht unterstützt.";
  const sentenceLabel = functionality.label.startsWith("Alo-")
    ? functionality.label
    : functionality.label.replace(/^\p{Lu}/u, (letter) => letter.toLocaleLowerCase("de-DE"));
  const lines = [
    `„${manifest.name}“ ist als ${sentenceLabel} fertig.`,
    functionality.detail,
    "Probiere die Vorschau direkt aus und sag Mira im Chat, was sie am Entwurf ändern soll.",
    sharingNote,
  ];
  if (attachmentsNotSent) {
    lines.push(
      "Deine angehängten Dateien wurden für diesen Entwurf nicht gesendet; sie bleiben im Composer.",
    );
  }
  return lines.join("\n\n");
}

/** Presentation only: no requests, persistence, permissions, or host actions. */
export function presentMiraMarketplaceReply(
  raw: string,
  userRequest: string,
): MiraMarketplacePresentation {
  if (isExplicitMiraCodeRequest(userRequest)) return { reply: raw };
  const source = raw.replace(/\\"/g, '"');
  const appEnvelope = /"(?:alo_app|manifest)"\s*:\s*\{/i.test(source);
  const directManifest = /"schemaVersion"\s*:/.test(source) && /"blocks"\s*:\s*\[/.test(source);
  if (!appEnvelope && !directManifest) return { reply: raw };

  try {
    const manifest = parseMarketplaceMiraManifestReply(raw);
    return {
      reply: `Lokale Vorschau für „${manifest.name}“. Nicht veröffentlicht; nur diese geprüften Alo-Aktionen sind enthalten. Externe Live-Datenquellen und nicht registrierte Aktionen wurden nicht eingerichtet.`,
      manifest,
    };
  } catch {
    return {
      reply:
        "Der App-Entwurf hat ein nicht unterstütztes Format und kann deshalb nicht sicher als App angezeigt werden. Es wurde keine App gespeichert oder veröffentlicht.",
    };
  }
}
