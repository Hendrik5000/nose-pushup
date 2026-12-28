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
