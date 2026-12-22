import { cloudEnabled, getAloOwner, getMiraGrants, saveMiraGrants } from "./alo-store";

export type AloSecuritySummary = {
  userId: string;
  training: boolean;
  nexusRoomCount: number;
  workspaceSync: boolean;
};

/** Only locally effective settings, not a claim about other devices or remote sessions. */
export function readAloSecuritySummary(userId: string): AloSecuritySummary {
  if (!userId || getAloOwner() !== userId)
    throw new Error("Konto geändert. Bitte öffne die Einstellungen erneut.");
  const grants = getMiraGrants(userId);
  return {
    userId,
    training: grants.training,
    nexusRoomCount: new Set(grants.rooms).size,
    workspaceSync: cloudEnabled(userId),
  };
}
export function revokeAloMiraContext(userId: string): AloSecuritySummary {
  readAloSecuritySummary(userId);
  saveMiraGrants({ training: false, rooms: [] }, userId);
  const updated = readAloSecuritySummary(userId);
  if (updated.training || updated.nexusRoomCount)
    throw new Error("Widerruf konnte nicht bestätigt werden.");
  return updated;
}
