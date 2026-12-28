import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { addMiraMemoryNote, isMiraMemoryEnabled, loadMiraMemoryNotes } from "./mira-memory";

/** Only suggest narrowly worded user preferences or an explicit memory request. Never infer facts. */
export function memoryConsentCandidate(text: string): string | null {
  const raw = text.trim();
  if (
    raw.length < 5 ||
    raw.length > 280 ||
    /\n|\r|[<>]|https?:\/\/|www\.|\b(?:passwort|kennwort|pin|token|api[ -]?key|schlüssel|geheim|iban|kreditkarte|adresse|telefonnummer|e-mail|diagnose|krankheit|medikament)\b/i.test(
      raw,
    ) ||
    /\b\d{7,}\b/.test(raw) ||
    /\?$/.test(raw)
  )
    return null;
  const explicit = raw.match(/^(?:merke dir|bitte merke dir|remember):\s*(.+)$/i);
  if (explicit) return explicit[1].trim().length >= 5 ? explicit[1].trim() : null;
  if (
    /^(?:ich (?:bevorzuge|mag|liebe) (?:kurze|lange|ausführliche|knappe|klare|deutsche|englische|strukturierte|direkte|freundliche) antworten|ich (?:möchte|will) (?:immer )?(?:geduzt|gesiezt) werden|ich bevorzuge (?:deutsch|englisch) als antwortsprache)[.!]?$/i.test(
      raw,
    )
  )
    return raw;
  return null;
}
export function saveConsentedMemory(userId: string, epoch: number, text: string) {
  if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt.");
  if (!isMiraMemoryEnabled(userId)) throw Error("Gedächtnis ist ausgeschaltet.");
  if (!text.trim() || text.length > 280) throw Error("Ungültige Notiz.");
  const existing = loadMiraMemoryNotes(userId);
  if (
    existing.some(
      (note) =>
        typeof note.text === "string" &&
        note.text.trim().replace(/\s+/g, " ").toLowerCase() ===
          text.trim().replace(/\s+/g, " ").toLowerCase(),
    )
  )
    return "exists";
  if (existing.length >= 40) throw Error("Gedächtnis ist voll. Bitte verwalte deine Erinnerungen.");
  const saved = addMiraMemoryNote(text, userId, "suggested");
  if (!saved) throw Error("Nicht gespeichert.");
  return "saved";
}
