export type MiraConnectorId =
  | "github"
  | "notion"
  | "health"
  | "nexus"
  | "devices"
  | "providers"
  | "files";

type Availability = "not-implemented" | "unknown" | "granted" | "not-granted" | "available";
export type MiraConnectorEntry = Readonly<{
  id: MiraConnectorId;
  title: string;
  description: string;
  availability: Availability;
  status: string;
  detail: string;
}>;

export type MiraConnectorSnapshot = Readonly<{
  trainingGranted: boolean;
  nexusRoomCount: number;
  readyProviderCount?: number;
}>;

/** Static capabilities are distinct from user/device-dependent configuration. No keys or room IDs. */
export function getMiraConnectors(snapshot: MiraConnectorSnapshot): readonly MiraConnectorEntry[] {
  const count =
    Number.isSafeInteger(snapshot.nexusRoomCount) && snapshot.nexusRoomCount > 0
      ? snapshot.nexusRoomCount
      : 0;
  const providerCount = snapshot.readyProviderCount;
  const providersKnown =
    typeof providerCount === "number" && Number.isSafeInteger(providerCount) && providerCount >= 0;
  return [
    {
      id: "github",
      title: "GitHub",
      description: "Vorhandenes Alo-Repository",
      availability: "unknown",
      status: "Status nicht geprüft",
      detail:
        "Festes Repository, Dateiliste und ausgewählte Dateien nur nach Freigabe. Vor einer Modellanfrage wird der Kontext geprüft; PR-Erstellung ist ein separater bestätigungspflichtiger Schritt. Lovable-Modellaufrufe können Credits verbrauchen.",
    },
    {
      id: "notion",
      title: "Notion",
      description: "Seiten und Arbeitsbereiche",
      availability: "not-implemented",
      status: "Noch nicht verbunden",
      detail:
        "Alo besitzt noch keinen Notion-Konnektor. Eine zukünftige Verbindung benötigt eine serverseitige Autorisierung und die Auswahl der freigegebenen Seiten. Bis dahin kann Mira nur bewusst bereitgestellte Textauszüge oder Anhänge nutzen.",
    },
    {
      id: "health",
      title: "Training & Health",
      description: "Trainingsprofil, Einheiten und Gesundheitswerte",
      availability: snapshot.trainingGranted ? "granted" : "not-granted",
      status: snapshot.trainingGranted ? "Freigegeben" : "Nicht freigegeben",
      detail:
        "Diese bestehende Freigabe umfasst gemeinsam Training und Gesundheit. Relevante Daten werden beim Senden an den gewählten Anbieter übergeben; keine Diagnose und keine direkte Smartwatch-Verbindung.",
    },
    {
      id: "nexus",
      title: "Nexus",
      description: "Ausgewählte Alo-Chat-Räume",
      availability: count ? "granted" : "not-granted",
      status: count ? `${count} Raumfreigabe${count === 1 ? "" : "n"}` : "Nicht freigegeben",
      detail:
        "Nur freigegebene Räume, keine Direktnachrichten. Je Raum höchstens 20 und insgesamt höchstens 40 Nachrichten. Freigabe ist kein Beleg dafür, dass ein Raum noch erreichbar ist.",
    },
    {
      id: "devices",
      title: "Mira Geräte",
      description: "Android- und Windows-Geräte",
      availability: "unknown",
      status: "Status nicht geprüft",
      detail:
        "Kopplung, Berechtigungen und tatsächlicher Verbindungsstatus können in der Geräteverwaltung geprüft werden. Keine automatische Kopplung.",
    },
    {
      id: "providers",
      title: "KI-Anbieter",
      description: "Google Gemini und OpenRouter Free",
      availability: providersKnown ? (providerCount > 0 ? "available" : "not-granted") : "unknown",
      status: providersKnown
        ? providerCount > 0
          ? `${providerCount} konfiguriert`
          : "Kein aktiver Anbieter"
        : "Status in KI-Einstellungen",
      detail:
        "Diese Anbieter sind getrennt von Daten-Konnektoren. Ein konfigurierter Schlüssel beweist keine Erreichbarkeit, Kostenfreiheit oder verfügbare Nutzung. Keine Schlüssel hier anzeigen.",
    },
    {
      id: "files",
      title: "Dateien",
      description: "Anhänge in Mira",
      availability: "available",
      status: "Bei Bedarf",
      detail:
        "Dateien werden bewusst über das Plus-Menü ausgewählt. Welche Dateitypen gesendet werden können, hängt vom gewählten Anbieter ab. Keine dauerhafte allgemeine Dateifreigabe.",
    },
  ];
}
