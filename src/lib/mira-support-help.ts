import type { MiraLocalProductAnswer } from "./mira-product-knowledge";
import { NEXUS_CALLS_DISABLED_MESSAGE, NEXUS_CALLS_ENABLED } from "./calls/nexus-call-policy";

const callQuestions = [
  "warum höre ich nichts beim nexus anruf",
  "warum höre ich nichts beim nexus-anruf",
  "warum höre ich beim anruf in alo nichts",
  "warum hört man mich bei einem nexus anruf nicht",
  "warum hört man mich beim alo-anruf nicht",
  "warum verbindet sich der anruf in alo nicht",
  "warum verbindet sich mein nexus anruf nicht",
  "der nexus anruf verbindet sich nicht",
  "der nexus-anruf hat keinen ton",
  "man hört nichts beim anruf in alo",
  "man hört nichts beim nexus anruf",
  "wie prüfe ich die tonverbindung in nexus",
  "wie kann ich den ton beim nexus anruf prüfen",
  "was kann ich tun wenn der anruf in alo keinen ton hat",
];

function callSupport(): MiraLocalProductAnswer {
  if (!NEXUS_CALLS_ENABLED)
    return {
      reply: `${NEXUS_CALLS_DISABLED_MESSAGE} Das gilt auch für eingehende Anrufe. Chats, Sprachnachrichten und Miras Sprachmodus bleiben unverändert.`,
      visual: {
        type: "list",
        schemaVersion: 1,
        title: "Nexus-Anrufe gesperrt",
        items: [
          { label: "Anrufe", detail: "Keine Sprach- oder Videoanrufe möglich." },
          { label: "Nachrichten", detail: "Chat und Sprachnachrichten bleiben verfügbar." },
          { label: "Mira", detail: "Miras Sprachmodus bleibt unverändert." },
        ],
      },
    };
  return {
    reply:
      "Öffne in Nexus den Direktchat und schau beim Anruf auf den tatsächlichen Status. Wenn er bei 'Verbinde…' hängen bleibt, wurde die Medienverbindung noch nicht bestätigt. Bei 'Verbunden' kann der Ton trotzdem fehlen. Prüfe Mikrofonfreigabe, Stummschaltung, Ausgabe und Bluetooth. Wenn im Anruf 'Kein Ton?' angezeigt wird, kannst du die Verbindung lokal auf gesendete und empfangene Tonpakete prüfen und die Wiedergabe erneut starten. Datenpakete beweisen keine hörbare Sprache. Ich kann weder dein aktuelles Netzwerk noch den Ton aus dieser Hilfe beurteilen und ändere nichts automatisch.",
    visual: {
      type: "list",
      schemaVersion: 1,
      title: "Nexus-Anrufcheck",
      items: [
        {
          label: "Verbindungsstatus",
          detail:
            "Klingelt oder verbindet: noch kein bestätigter Tonpfad. Verbunden: Wiedergabe separat prüfen.",
        },
        { label: "Mikrofon", detail: "Browser-Mikrofonfreigabe und Stummschaltung prüfen." },
        {
          label: "Ausgabe",
          detail: "Medienlautstärke, Bluetooth und ausgewähltes Audiogerät prüfen.",
        },
        {
          label: "Kein Ton?",
          detail:
            "Falls angezeigt: Tonverbindung prüfen, Empfang/Versand unterscheiden und Wiedergabe erneut starten.",
        },
        {
          label: "Netzwerk",
          detail:
            "Bei fehlender Verbindung kannst du bewusst ein anderes WLAN oder mobile Daten testen.",
        },
      ],
    },
  };
}

const leitstelleQuestions = [
  "warum ist der leitstellen chat nicht verfügbar",
  "warum ist der leitstellen-chat nicht verfügbar",
  "warum ist der chat in der leitstelle nicht verfügbar",
  "wie funktioniert der chat in der alo leitstelle",
  "wie funktioniert der leitstellen-chat",
  "wie verbinde ich einen agenten mit der alo leitstelle",
  "wie kann ich agenten in der alo leitstelle verbinden",
];

function leitstelleSupport(): MiraLocalProductAnswer {
  return {
    reply:
      "Die Alo Leitstelle unterscheidet zwischen geplanten Zuständigkeiten und einer bestätigten Chat-Verbindung. Eine Zuweisung im Plan verbindet keinen Agenten. Wenn der Chat angezeigt wird, benötigt jeder Teilnehmer einen eigenen freigegebenen Zugang. Zugangscodes gehören ausschließlich in eine geschützte Zugangsspeicherung, nie in GitHub, Chats oder Logs. Die Meldung 'Chat in dieser Umgebung nicht verfügbar' bedeutet, dass die Chat-Laufzeit noch nicht bestätigt ist. Ich kann weder deine aktuellen Rechte noch die Verbindung eines konkreten Agenten aus dieser lokalen Hilfe prüfen. Es wird nichts automatisch freigegeben oder gesendet.",
    visual: {
      type: "list",
      schemaVersion: 1,
      title: "Alo-Leitstellencheck",
      items: [
        {
          label: "Zugriff",
          detail: "Admin-Zugang und Chat-Mitgliedschaft sind getrennte Berechtigungen.",
        },
        {
          label: "Planer",
          detail: "Manuelle Zuständigkeitswahl ist keine echte Verbindung oder Zustellung.",
        },
        {
          label: "Chat",
          detail: "Nicht verfügbar: keine bestätigte Chat-Laufzeit, keine Verbindung voraussetzen.",
        },
        {
          label: "Agentenzugang",
          detail: "Je Agent eigener, ausdrücklich freigegebener und widerrufbarer Zugang.",
        },
        {
          label: "Datenschutz",
          detail: "Zugangscodes nur geschützt speichern. Keine Codes in Git, Chats oder Logs.",
        },
      ],
    },
  };
}

const dockFolderQuestions = [
  "wie erstelle ich einen app ordner in alo",
  "wie erstelle ich einen app-ordner in alo",
  "wie erstelle ich ordner im alo dock",
  "wie erstelle ich ordner im alo-dock",
  "wie gruppiere ich sport und spiele im alo dock",
  "wie verwalte ich app-ordner in alo",
  "wie erstelle ich themenordner in alo",
];

function dockFolderSupport(): MiraLocalProductAnswer {
  return {
    reply:
      "Öffne die App-Bibliothek, tippe neben der Suche auf Bearbeiten und öffne unter „Ordner, Profile und Standard“ den Bereich App-Ordner. Wähle einen der vorgeschlagenen Themenordner, falls angezeigt, oder Ordner erstellen. Gib dem Ordner einen Namen, wähle deine Apps aus und speichere. Über die Plus-Aktion kannst du den gespeicherten Ordner anschließend ins Dock aufnehmen. Wenn das Dock voll ist, bearbeite zuerst die vorhandene Belegung. Das Löschen eines Ordners entfernt nicht deine Apps. Ich kenne deine aktuelle Dock-Belegung nicht und ändere sie nicht automatisch.",
    visual: {
      type: "list",
      schemaVersion: 1,
      title: "Dein Alo-Dock organisieren",
      items: [
        { label: "App-Bibliothek", detail: "Apps öffnen und App-Ordner aufklappen." },
        { label: "Thema", detail: "Vorgeschlagenen Ordner auswählen oder Ordner erstellen." },
        {
          label: "Apps auswählen",
          detail: "Sport, Spiele und andere Apps nach Bedarf zusammenfassen.",
        },
        { label: "Speichern", detail: "Ordnername und Auswahl prüfen, dann speichern." },
        {
          label: "Ins Dock",
          detail: "Gespeicherten Ordner hinzufügen; bei vollem Dock zuerst bearbeiten.",
        },
      ],
    },
  };
}

const marketplaceQuestions = [
  "wo finde ich meine installierten apps im alo marketplace",
  "wo finde ich installierte apps im marketplace",
  "warum fehlen installierte apps im marketplace",
  "warum sehe ich meine installierten apps nicht im marketplace",
  "warum ist eine installierte app im marketplace nicht sichtbar",
  "wie verwalte ich installierte apps in alo",
  "wie verwalte ich installierte apps im marketplace",
];

function marketplaceSupport(): MiraLocalProductAnswer {
  return {
    reply:
      "Der Marketplace zeigt im Entdecken-Bereich noch nicht installierte Apps. Bereits installierte oder in Alo enthaltene Apps können deshalb dort fehlen. Wähle im Marketplace 'Installierte verwalten', um die installierten und enthaltenen Apps zu sehen; die Suche findet zuerst Apps im aktuell gewählten Bereich, darunter auch Apps, die schon in Alo sind. Zum Starten von Alo-Apps steht dir auch die App-Bibliothek zur Verfügung. Ich kenne deine aktuelle App-Auswahl nicht und installiere oder entferne aus dieser Hilfe nichts.",
    visual: {
      type: "list",
      schemaVersion: 1,
      title: "Apps im Marketplace finden",
      items: [
        { label: "Apps entdecken", detail: "Neue, noch nicht installierte Apps." },
        { label: "Installierte verwalten", detail: "Installierte und enthaltene Apps ansehen." },
        { label: "Suche", detail: "Findet neue Apps und darunter die, die schon in Alo sind." },
        { label: "App-Bibliothek", detail: "Vorhandene Alo-Apps öffnen und ins Dock aufnehmen." },
      ],
    },
  };
}

/** Narrow, read-only Alo help. Never infer settings, send a notification or intercept commands. */
export function answerMiraSupportHelp(raw: string): MiraLocalProductAnswer | null {
  const clean = raw.normalize("NFKC").trim().toLocaleLowerCase("de-DE");
  if (clean.length > 200 || /[\n\r]/.test(clean)) return null;
  const question = clean.replace(/\s*\?$/, "").replace(/ +/g, " ");
  const notificationQuestions = [
    "warum bekomme ich keine benachrichtigungen in alo",
    "warum bekomme ich keine alo benachrichtigungen",
    "warum kommen alo-benachrichtigungen nicht an",
    "warum kommen keine benachrichtigungen in alo an",
    "wie funktionieren benachrichtigungen in alo",
    "wie funktionieren alo-benachrichtigungen",
    "wo sind die benachrichtigungseinstellungen in alo",
    "wie stelle ich benachrichtigungen in alo ein",
    "welche benachrichtigungen gibt es in alo",
    "warum bekomme ich keine push-benachrichtigungen in alo",
  ];
  if (callQuestions.includes(question)) return callSupport();
  if (leitstelleQuestions.includes(question)) return leitstelleSupport();
  if (dockFolderQuestions.includes(question)) return dockFolderSupport();
  if (marketplaceQuestions.includes(question)) return marketplaceSupport();
  if (!notificationQuestions.includes(question)) return null;
  return {
    reply:
      "Öffne in Alo Einstellungen → Benachrichtigungen. Prüfe zuerst die Browser-Berechtigung, dann die drei getrennten Einstellungen. Eine aktive Push-Registrierung bestätigt noch keine zugestellte Nachricht. Ich kann aus dieser lokalen Hilfe nicht erkennen, welche Einstellungen bei dir aktiv sind oder ob eine einzelne Nachricht angekommen ist. Es wird nichts automatisch geändert.",
    visual: {
      type: "list",
      schemaVersion: 1,
      title: "Alo-Benachrichtigungscheck",
      items: [
        { label: "Browser", detail: "Benachrichtigungen in den Website-Einstellungen erlauben." },
        {
          label: "Tägliche Erinnerung",
          detail: "Kontogebunden, auf diesem Gerät und solange Alo läuft.",
        },
        {
          label: "Push-Nachrichten",
          detail: "Nexus und Battle-Hinweise; eingeschaltet heißt noch nicht zugestellt.",
        },
        { label: "Aufgaben", detail: "Fällige Aufgaben, solange Alo läuft." },
        {
          label: "Postfach",
          detail: "Einladungen, verpasste Anrufe und Hinweise direkt in Alo prüfen.",
        },
      ],
    },
  };
}
