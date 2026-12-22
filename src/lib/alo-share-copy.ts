import { getAloOwner, listAlo, putAlo, type AloBody } from "./alo-store";
import { readAttachment } from "./alo-attachments";
import { validateAiWorkoutPlan } from "./ai-plan";

export type AloShareCopyInput = {
  userId: string;
  title: string;
  text: string;
  source: string;
  collectionId?: string;
  attachment?: unknown;
  plan?: unknown;
  includeAttachment?: boolean;
  requestId: string;
};

/** A deliberate copy into the existing private workspace, never an external message. */
export function saveAloSharedCopy(input: AloShareCopyInput) {
  if (!input.userId || getAloOwner() !== input.userId)
    throw new Error("Konto geändert. Bitte öffne die Aktion erneut.");
  const attachment = input.includeAttachment ? readAttachment(input.attachment) : null;
  if (input.includeAttachment && !attachment)
    throw new Error("Datei ist nicht unterstützt oder ungültig. Es wurde nichts gespeichert.");
  if (!input.text.trim() && !attachment)
    throw new Error("Kein Text oder ausgewählter Anhang vorhanden.");
  if (input.text.length > 20_000)
    throw new Error("Text überschreitet das Limit der Schnellablage von 20.000 Zeichen.");
  const collectionId = input.collectionId ?? "";
  if (
    collectionId &&
    !listAlo("collection", input.userId).some((entry) => entry.id === collectionId)
  )
    throw new Error("Die gewählte Sammlung ist nicht mehr verfügbar.");
  if (!/^[a-zA-Z0-9-]{1,80}$/.test(input.requestId)) throw new Error("Ungültige Kopieraktion.");
  const plan = input.source === "Mira" && collectionId ? validateAiWorkoutPlan(input.plan) : null;
  const body: AloBody = {
    title: input.title.trim().slice(0, 200) || attachment?.name || "Schnellablage",
    text: input.text,
    source: input.source.slice(0, 80),
    area:
      input.source === "Mira"
        ? "mira"
        : input.source === "Nexus"
          ? "nexus"
          : input.source === "Training"
            ? "nose"
            : "all",
    collectionId,
    ...(attachment ? { attachment } : {}),
    ...(plan ? { plan } : {}),
  };
  const id = "share:" + input.requestId;
  const old = listAlo("capture", input.userId).find((entry) => entry.id === id);
  if (old) {
    if (JSON.stringify(old.body) !== JSON.stringify(body))
      throw new Error("Die Kopieraktion wurde bereits verwendet. Bitte erneut öffnen.");
    return old;
  }
  putAlo("capture", body, id, input.userId);
  const saved = listAlo("capture", input.userId).find((entry) => entry.id === id);
  if (!saved || JSON.stringify(saved.body) !== JSON.stringify(body))
    throw new Error("Kopie konnte nicht bestätigt werden.");
  return saved;
}
