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

export function safeGeminiError(error: unknown): Error {
  let status: number | null = null;
  let transport: ReturnType<typeof transportKind> = null;
  try {
    status = statusFrom(error);
    transport = transportKind(error);
  } catch {
    // Untrusted error objects must not leak via property access or coercion.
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
      "Google Gemini hat die Anfrage abgelehnt. Prüfe das ausgewählte Modell und die Anhänge.",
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
