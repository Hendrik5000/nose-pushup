const OFFLINE = "Keine Verbindung zum Internet. Versuche es erneut, sobald du wieder online bist.";
const UNREACHABLE = "Alo ist gerade nicht erreichbar. Bitte versuche es gleich noch einmal.";
const SIGNED_OUT = "Deine Anmeldung ist abgelaufen. Bitte melde dich neu an.";

/** Only a clear "no" counts: on the server the browser value is missing. */
const isOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;

/** No answer from Alo's server, or one that does not come from Alo itself. */
export class ServerUnreachable extends Error {
  constructor(cause?: unknown) {
    super(isOnline() ? UNREACHABLE : OFFLINE, { cause });
    this.name = "ServerUnreachable";
  }
}

export const isSignedOutMessage = (message: string) => /^unauthori[sz]ed\b|\bjwt\b/i.test(message);

/** Browser, server and database report in English, with markup or as data. Alo itself does not. */
export const isTechnicalMessage = (message: string) =>
  !message ||
  message.length > 400 ||
  /[<{]/.test(message) ||
  /\b(fetch|network|load failed|internal server|gateway|unavailable|unexpected|invariant|status code|aborted|permission denied|violates|duplicate key|row-level|does not exist|cannot read|is not a|undefined|timed? ?out)\b/i.test(
    message,
  );

/** What went wrong, in words a person can use: Alo's own messages stay, the rest gets `fallback`. */
export function describeFailure(error: unknown, fallback: string): string {
  if (!isOnline()) return OFFLINE;
  const message = error instanceof Error ? error.message.trim() : "";
  if (isSignedOutMessage(message)) return SIGNED_OUT;
  return isTechnicalMessage(message) ? fallback : message;
}
