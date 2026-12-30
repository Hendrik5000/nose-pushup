export function normalizeProviderApiKey(value: unknown): string {
  if (typeof value !== "string") return "";
  const key = value.trim();
  const hasControlCharacters = Array.from(key).some((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint <= 0x1f || codePoint === 0x7f;
  });
  if (key.length > 500 || hasControlCharacters) {
    throw new Error("API-Key ungültig oder zu lang.");
  }
  return key;
}

function statusFrom(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const candidate = error as {
    status?: unknown;
    statusCode?: unknown;
    code?: unknown;
    response?: { status?: unknown };
    cause?: { status?: unknown; statusCode?: unknown; code?: unknown };
  };
  const values = [
    candidate.status,
    candidate.statusCode,
    candidate.response?.status,
    candidate.cause?.status,
    candidate.cause?.statusCode,
    candidate.code,
    candidate.cause?.code,
  ];
  const namedStatuses: Record<string, number> = {
    UNAUTHENTICATED: 401,
    PERMISSION_DENIED: 403,
    INVALID_ARGUMENT: 400,
    FAILED_PRECONDITION: 400,
    NOT_FOUND: 404,
    RESOURCE_EXHAUSTED: 429,
    UNAVAILABLE: 503,
    INTERNAL: 500,
  };
  for (const value of values) {
    if (typeof value === "string" && namedStatuses[value.toUpperCase()]) {
      return namedStatuses[value.toUpperCase()];
    }
    const status =
      typeof value === "number"
        ? value
        : typeof value === "string" && /^\d{3}$/.test(value)
          ? Number(value)
          : NaN;
    if (Number.isInteger(status) && status >= 400 && status < 600) return status;
  }
  return null;
}

function transportKind(error: unknown): "timeout" | "network" | null {
  if (!error || typeof error !== "object") return null;
  const candidate = error as { name?: unknown; code?: unknown; cause?: { code?: unknown } };
  const codes = [candidate.code, candidate.cause?.code];
  if (
    candidate.name === "TimeoutError" ||
    codes.some(
      (code) =>
        code === "ETIMEDOUT" || code === "UND_ERR_CONNECT_TIMEOUT" || code === "DEADLINE_EXCEEDED",
    )
  )
    return "timeout";
  if (
    codes.some((code) =>
      [
        "ECONNRESET",
        "ECONNREFUSED",
        "ENOTFOUND",
        "EAI_AGAIN",
        "ENETUNREACH",
        "UND_ERR_SOCKET",
      ].includes(typeof code === "string" ? code : ""),
    )
  )
    return "network";
  return null;
}

/** Extract only known machine-readable Google error categories, never upstream text.
 * The SDK may wrap the REST error object in a JSON-encoded message.
 */
function googleErrorCategory(error: unknown): "key" | "access" | "precondition" | null {
  const knownKeyReasons = new Set(["API_KEY_INVALID", "API_KEY_EXPIRED"]);
  const knownAccessReasons = new Set([
    "API_KEY_SERVICE_BLOCKED",
    "API_KEY_HTTP_REFERRER_BLOCKED",
    "API_KEY_IP_ADDRESS_BLOCKED",
    "API_KEY_ANDROID_APP_BLOCKED",
    "API_KEY_IOS_APP_BLOCKED",
    "SERVICE_DISABLED",
    "CONSUMER_INVALID",
  ]);
  const knownPreconditions = new Set(["BILLING_DISABLED", "LOCATION_POLICY_VIOLATED"]);
  const queue: unknown[] = [error];
  const seen = new Set<unknown>();
  for (let i = 0; i < queue.length && i < 32; i++) {
    const value = queue[i];
    if (typeof value === "string" && value.length <= 16_384 && value.trimStart().startsWith("{")) {
      try {
        queue.push(JSON.parse(value) as unknown);
      } catch {
        // Non-JSON upstream messages are never returned.
      }
      continue;
    }
    if (!value || typeof value !== "object" || seen.has(value)) continue;
    seen.add(value);
    const item = value as Record<string, unknown>;
    if (typeof item.reason === "string") {
      if (knownKeyReasons.has(item.reason)) return "key";
      if (knownAccessReasons.has(item.reason)) return "access";
      if (knownPreconditions.has(item.reason)) return "precondition";
    }
    if (item.status === "FAILED_PRECONDITION" || item.code === "FAILED_PRECONDITION")
      return "precondition";
    queue.push(item.error, item.body, item.message, item.cause);
    if (Array.isArray(item.details)) queue.push(...item.details.slice(0, 8));
  }
  return null;
}

export function safeGeminiError(error: unknown): Error {
  let status: number | null = null;
  let transport: ReturnType<typeof transportKind> = null;
  let category: ReturnType<typeof googleErrorCategory> = null;
  try {
    status = statusFrom(error);
    transport = transportKind(error);
    category = googleErrorCategory(error);
  } catch {
    // Untrusted error objects must not leak via property access or coercion.
  }
  if (category === "key") {
    return new Error(
      "Google Gemini hat den API-Key als ungültig oder abgelaufen erkannt. Prüfe deinen Gemini-Key in Google AI Studio.",
    );
  }
  if (category === "access") {
    return new Error(
      "Google Gemini hat den API-Zugriff blockiert. Prüfe die Schlüsselbeschränkungen und die Gemini-API-Freigabe deines Google-Projekts.",
    );
  }
  if (category === "precondition") {
    return new Error(
      "Google Gemini meldet eine fehlende Kontovoraussetzung. Prüfe in Google AI Studio die Verfügbarkeit des Free-Tarifs und der Region. Alo stellt nicht automatisch auf einen bezahlten Tarif um.",
    );
  }
  if (status === 401 || status === 403) {
    return new Error("Google Gemini hat den API-Key abgelehnt oder der Key ist nicht berechtigt.");
  }
  if (status === 429) {
    return new Error(
      "Das Google-Gemini-Anfragelimit oder Kontingent ist erreicht. Bitte später erneut versuchen.",
    );
  }
  if (status === 400) {
    return new Error(
      "Google Gemini hat die Anfrage abgelehnt. Prüfe den API-Zugriff und das Modell in den Mira-Einstellungen sowie mögliche Anhänge.",
    );
  }
  if (status === 404) {
    return new Error(
      "Das gewählte Gemini-Modell ist aktuell nicht erreichbar oder für deinen API-Key nicht freigeschaltet.",
    );
  }
  if (status === 408 || status === 504 || transport === "timeout") {
    return new Error("Google Gemini hat nicht rechtzeitig geantwortet. Bitte versuche es erneut.");
  }
  if (transport === "network" && status === null) {
    return new Error(
      "Google Gemini konnte über das Netzwerk nicht erreicht werden. Bitte prüfe die Verbindung und versuche es erneut.",
    );
  }
  if (status !== null && status >= 500) {
    return new Error(
      "Der Google-Gemini-Dienst ist gerade nicht verfügbar. Bitte später erneut versuchen.",
    );
  }
  return new Error(
    "Die Gemini-Anfrage ist fehlgeschlagen. Providerdetails wurden zum Schutz deiner Daten ausgeblendet.",
  );
}

export function safeOpenRouterErrorMessage(status: number): string {
  if (status === 401 || status === 403) {
    return "OpenRouter hat den API-Key abgelehnt oder der Key ist nicht berechtigt.";
  }
  if (status === 429) {
    return "Das OpenRouter-Anfragelimit ist erreicht. Bitte später erneut versuchen.";
  }
  if (status === 402) {
    return "OpenRouter hat die Anfrage wegen des Kontozugangs oder Kontingents abgelehnt. Prüfe deinen Tarif; es wird kein anderer Anbieter automatisch gestartet.";
  }
  if (status === 408 || status === 504) {
    return "OpenRouter hat nicht rechtzeitig geantwortet. Bitte versuche es erneut.";
  }
  if (status === 400 || status === 422) {
    return "OpenRouter hat die Anfrage abgelehnt. Prüfe Modell und Eingabe.";
  }
  if (status === 404) {
    return "Das gewählte OpenRouter-Modell ist aktuell nicht erreichbar oder nicht freigeschaltet.";
  }
  if (Number.isInteger(status) && status >= 500 && status < 600) {
    return "Der OpenRouter-Dienst ist gerade nicht verfügbar. Bitte später erneut versuchen.";
  }
  return "Die OpenRouter-Anfrage ist fehlgeschlagen. Providerdetails wurden zum Schutz deiner Daten ausgeblendet.";
}
