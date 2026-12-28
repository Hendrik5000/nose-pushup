const OFFLINE =
  "Keine Verbindung zum Internet. Dein Text bleibt erhalten. Sende ihn erneut, sobald du wieder online bist.";
const UNREACHABLE =
  "Mira ist gerade nicht erreichbar. Dein Text bleibt erhalten. Bitte versuche es gleich noch einmal.";
const SIGNED_OUT = "Deine Anmeldung ist abgelaufen. Bitte melde dich neu an und sende dann erneut.";

/** Alo's own messages stay as they are; what browser and server say in English gets a clear sentence. */
export function describeMiraFailure(error: unknown, online = true): string {
  if (!online) return OFFLINE;
  const message = error instanceof Error ? error.message.trim() : "";
  if (/^unauthori[sz]ed\b|\bjwt\b/i.test(message)) return SIGNED_OUT;
  if (
    !message ||
    message.length > 400 ||
    /[<{]/.test(message) ||
    /\b(fetch|network|load failed|internal server|gateway|unavailable|unexpected|invariant|status code|aborted)\b/i.test(
      message,
    )
  )
    return UNREACHABLE;
  return message;
}

/** Sent by the server when the provider stopped in the middle; half an app cannot be used. */
export const MIRA_ANSWER_CUT_OFF =
  "Der Entwurf wurde zu lang und ist mittendrin abgebrochen. Beschreib die Idee etwas kleiner, zum Beispiel mit weniger Fragen, und versuche es noch einmal.";

/** The provider answered, but not with an app Alo can show. */
export class MiraDraftUnusable extends Error {
  constructor(cause: unknown) {
    super("Mira draft cannot be shown", { cause });
    this.name = "MiraDraftUnusable";
  }
}

/** Says what went wrong while building an app, so the person knows what helps. */
export function describeMiraBuildFailure(error: unknown, online = true): string {
  const reason =
    error instanceof MiraDraftUnusable
      ? "Die KI hat diesmal keinen brauchbaren Entwurf geliefert. Versuche es noch einmal oder beschreib die Idee etwas genauer."
      : describeMiraFailure(error, online);
  return `${reason}${/bleibt erhalten/.test(reason) ? "" : " Dein Text bleibt erhalten."} Es wurde nichts veröffentlicht.`;
}
