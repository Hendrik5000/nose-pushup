import { normalizeProviderApiKey, safeGeminiError } from "./ai-provider-errors";
import { fetchAiProvider } from "./ai-provider-fetch";
import { isGeminiModelMode, resolveGeminiModelForTask } from "./gemini-models";
import { withMiraResponseDeadline } from "./mira-response-deadline";

/** A metadata-only check. Never generate text or return upstream response fields. */
export async function inspectGeminiModelAccess(
  apiKey: string,
  modelMode: string,
  fetcher: typeof fetch = fetch,
): Promise<{ available: boolean; message: string }> {
  if (!isGeminiModelMode(modelMode)) throw new Error("Gemini-Modell nicht freigegeben.");
  const key = normalizeProviderApiKey(apiKey);
  if (!key) throw new Error("Gemini-API-Key fehlt.");
  const model = resolveGeminiModelForTask("general", modelMode);
  const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + model;
  const unavailable = {
    available: false,
    message: "Die Gemini-Modellprüfung konnte nicht abgeschlossen werden.",
  };
  try {
    return await withMiraResponseDeadline(
      async (signal) => {
        const response = await fetchAiProvider(
          endpoint,
          {
            method: "GET",
            signal,
            headers: { "x-goog-api-key": key },
          },
          fetcher,
        );
        const data: unknown = await response.json().catch(() => undefined);
        if (!response.ok) {
          return {
            available: false,
            message: safeGeminiError({ status: response.status, body: data }).message,
          };
        }
        const metadata = data as {
          name?: unknown;
          baseModelId?: unknown;
          supportedGenerationMethods?: unknown;
        } | null;
        if (
          !metadata ||
          (metadata.name !== "models/" + model && metadata.baseModelId !== model) ||
          !Array.isArray(metadata.supportedGenerationMethods) ||
          !metadata.supportedGenerationMethods.includes("generateContent")
        ) {
          return {
            available: false,
            message: "Google hat den GenerateContent-Zugriff für " + model + " nicht bestätigt.",
          };
        }
        return {
          available: true,
          message:
            "Google bestätigt den Modellzugriff auf " +
            model +
            ". Keine KI-Antwort erzeugt; Tarif und Restkontingent wurden nicht geprüft.",
        };
      },
      10_000,
      "Gemini-Modellprüfung hat zu lange gedauert.",
    );
  } catch {
    // Includes redirects, transport errors, timeouts, and malformed provider replies.
    // Never return the raw cause, response, headers, or key.
    return unavailable;
  }
}
