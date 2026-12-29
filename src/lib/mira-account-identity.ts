const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function expectedMiraAccount(input: unknown): string {
  if (typeof input !== "string" || !UUID.test(input)) {
    throw new Error("Dein Alo-Konto konnte nicht bestätigt werden.");
  }
  return input;
}

/** The claims must come from verified auth middleware, never the request body. */
export function assertMiraAccountIdentity(
  expected: unknown,
  userId: string,
  claims: unknown,
): string {
  if (expectedMiraAccount(expected) !== userId) {
    throw new Error("Das Alo-Konto hat sich geändert. Bitte versuche es erneut.");
  }
  const verified = claims as
    | { sub?: unknown; is_anonymous?: unknown; session_id?: unknown }
    | null
    | undefined;
  if (verified?.sub !== userId || verified.is_anonymous !== false) {
    throw new Error("Kontospeicherung ist nur mit einem bestätigten Alo-Konto möglich.");
  }
  return expectedMiraAccount(verified.session_id);
}
