import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { getAloOwner, getAloOwnerEpoch, listAlo, putAlo } from "@/lib/alo-store";
import {
  validateMarketplaceAuthoredManifest,
  type MarketplaceAuthoredManifest,
} from "@/lib/marketplace-authoring";
import { miraMarketplaceDraftRecordId } from "@/lib/mira-marketplace-drafts";

export type MiraPersonalTemplate = {
  id: string;
  name: string;
  manifest: MarketplaceAuthoredManifest;
};
export const MIRA_PERSONAL_TEMPLATE_LIMIT = 20;
const parts = new Set(["checklist", "entry-log", "calculator"]);
const key = (owner: string) => scopedStorageKey("alo-mira-personal-templates", owner);

function checkOwner(owner: string, epoch: number) {
  if (!owner || getAloOwner() !== owner || getAloOwnerEpoch() !== epoch)
    throw new Error("Konto gewechselt. Bitte öffne den Playground erneut.");
}

export function personalTemplateManifest(value: unknown): MarketplaceAuthoredManifest {
  const manifest = validateMarketplaceAuthoredManifest(value);
  if (
    manifest.game ||
    manifest.blocks.some((b) => b.type === "action") ||
    !manifest.blocks.some((b) => parts.has(b.type))
  )
    throw new Error(
      "Als persönliche Vorlage eignen sich Checklisten, Tracker und Rechner ohne Alo-Aktionen.",
    );
  return manifest;
}

export function readMiraPersonalTemplates(owner: string, epoch: number): MiraPersonalTemplate[] {
  checkOwner(owner, epoch);
  const raw: unknown = JSON.parse(window.localStorage.getItem(key(owner)) ?? "[]");
  if (!Array.isArray(raw) || raw.length > MIRA_PERSONAL_TEMPLATE_LIMIT)
    throw new Error("Vorlagen können nicht gelesen werden; vorhandene Daten bleiben erhalten.");
  const seen = new Set<string>();
  return raw.map((item) => {
    if (
      !item ||
      typeof item !== "object" ||
      typeof item.id !== "string" ||
      !item.id ||
      seen.has(item.id) ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      item.name.length > 48
    )
      throw new Error("Vorlagen können nicht gelesen werden; vorhandene Daten bleiben erhalten.");
    seen.add(item.id);
    return { id: item.id, name: item.name, manifest: personalTemplateManifest(item.manifest) };
  });
}
export function saveMiraPersonalTemplate(
  owner: string,
  epoch: number,
  name: string,
  value: unknown,
): MiraPersonalTemplate[] {
  const rows = readMiraPersonalTemplates(owner, epoch);
  const clean = name.trim();
  if (!clean || clean.length > 48) throw new Error("Gib der Vorlage einen Namen mit 1–48 Zeichen.");
  const manifest = personalTemplateManifest(value);
  if (
    rows.some(
      (row) => row.name === clean && JSON.stringify(row.manifest) === JSON.stringify(manifest),
    )
  )
    return rows;
  if (rows.length >= MIRA_PERSONAL_TEMPLATE_LIMIT)
    throw new Error("Höchstens 20 persönliche Vorlagen.");
  const next = [{ id: crypto.randomUUID(), name: clean, manifest }, ...rows];
  window.localStorage.setItem(key(owner), JSON.stringify(next));
  return next;
}
export function removeMiraPersonalTemplate(
  owner: string,
  epoch: number,
  id: string,
): MiraPersonalTemplate[] {
  const next = readMiraPersonalTemplates(owner, epoch).filter((row) => row.id !== id);
  window.localStorage.setItem(key(owner), JSON.stringify(next));
  return next;
}
/** Copies only the validated structure, never runtime inputs, action grants or an installation. */
export function createMiraDraftFromTemplate(
  owner: string,
  epoch: number,
  id: string,
  sessionId: string,
) {
  const template = readMiraPersonalTemplates(owner, epoch).find((row) => row.id === id);
  if (!template || !sessionId.trim())
    throw new Error("Vorlage oder Gespräch wurde nicht gefunden.");
  const existing = listAlo("draft", owner);
  if (existing.filter((row) => row.body.target === "mira-marketplace").length >= 100)
    throw new Error("Zu viele App-Entwürfe.");
  const draftId = crypto.randomUUID();
  const recordId = miraMarketplaceDraftRecordId(draftId);
  if (existing.some((row) => row.id === recordId))
    throw new Error("Entwurf konnte nicht eindeutig gespeichert werden.");
  const manifest = personalTemplateManifest(template.manifest);
  const providerLabel = "Persönliche Vorlage";
  putAlo(
    "draft",
    {
      target: "mira-marketplace",
      draftId,
      sessionId,
      targetApp: null,
      manifest,
      providerLabel,
      versions: [],
    },
    recordId,
    owner,
  );
  return { draftId, sessionId, manifest, target: null, providerLabel, versions: [] };
}
