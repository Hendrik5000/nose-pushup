import { ALO_APP_REGISTRY } from "./app-registry";
import { ALO_GAMES } from "./games-catalog";
import { ALO_WORKSPACE_TOOLS } from "./home-app-menus";
import { ALO_TOOL_CATALOG } from "./alo-tool-catalog";
import { TOOL_GROUPS } from "./tool-groups";
import { PROFILE_SETTINGS_CATEGORIES } from "./profile-settings";
import { answerMiraSupportHelp } from "./mira-support-help";

type ProductArea = Readonly<{
  id: string;
  title: string;
  route: string;
  aliases: readonly string[];
  features: string;
  limits: string;
}>;

// Product-facing descriptions only. The central app/game/tool registries provide names and routes.
// These descriptions are not permissions, deployment assertions or a list of the current user's data.
const details: Readonly<
  Record<string, { features: string; limits: string; extraAliases?: string[] }>
> = {
  settings: {
    features:
      "Konto, Apps, Navigation, Design, Benachrichtigungen, Datenschutz, Sicherheit und Hilfe. Unter /settings/notifications: Browser-Berechtigung, tägliche Erinnerung, Push-Nachrichten für Nexus/Battle und Aufgaben-Erinnerungen.",
    limits:
      "Keine automatische Änderung oder Einsicht in Schlüssel. Browser-Berechtigung und aktive Push-Registrierung beweisen keine Zustellung.",
    extraAliases: [
      "kontoeinstellungen",
      "dunkelmodus",
      "design",
      "datenschutz",
      "konto",
      "sicherheit",
    ],
  },
  news: {
    features:
      "Offizielle Alo-Mitteilungen, belegte Änderungen, Verbesserungen und Alo-Events mit Suche und Kategorien.",
    limits:
      "In main aufgenommen heißt nicht live veröffentlicht; keine automatische KI-Recherche beim Öffnen.",
  },
  sports: {
    features: "Spieltag, Ansetzungen, Ergebnisdetails, Tabelle, Favoriten und Mira-Fazit.",
    limits:
      "Nur verfügbare Daten der Quelle; kein garantierter Echtzeit-Ticker, keine erfundenen Statistiken.",
    extraAliases: ["ballbesitz", "spieltag", "tabelle", "torschützen"],
  },
  football: {
    features: "Bundesliga-Ansetzungen, Ergebnisse, Tabelle, Favoriten und Match-Details.",
    limits:
      "OpenLigaDB; 'läuft' kann aus Ansetzungszeit abgeleitet sein, keine sekundengenauen Live-Daten.",
    extraAliases: ["bundesliga", "fußballergebnisse"],
  },
  gta6: {
    features:
      "Inoffizieller GTA VI Fan-Hub: alle 92 Story-Missionen in fünf Kapiteln zum Abhaken (spätere Namen verdeckt), 35 Punkte für 100 %, 55 Trophäen, Liste mit 230 Fahrzeugen, persönliche Garage mit Fotos und Garagenposter, Karte und Mira-Einstieg.",
    limits:
      "Manuell gepflegter Fortschritt auf diesem Gerät, kein direkter Zugriff auf Rockstar-Konto oder echte Spielstände.",
    extraAliases: [
      "garage",
      "missionen",
      "gta6",
      "leonida",
      "fahrzeuge",
      "fahrzeugfoto",
      "trophäen",
      "100 prozent",
    ],
  },
  health: {
    features:
      "Aktivität, Schritte, Schlaf, aktive kcal, Fitness, manuelle Einträge, Health Connect und Smartwatch-Quellen.",
    limits:
      "Daten nur bei tatsächlichen Einträgen und Freigabe; Geräteimport abhängig vom Gerät und der Verbindung; keine Diagnose.",
    extraAliases: ["schritte", "schlaf", "health connect", "smartwatch", "gesundheitsdaten"],
  },
  games: {
    features:
      "Spielekatalog mit eigener Spielansicht und Vollbild; registrierte Spiele können geöffnet werden.",
    limits:
      "Isolierter Spielbereich mit Sessionprüfung; kein Rockstar-Spiel, keine bestätigte Funktion außerhalb des Alo-Spiels.",
    extraAliases: [
      "schach",
      "neonhain city drive",
      "grid defense",
      "kupferkern",
      "neon starfighter",
    ],
  },
  marketplace: {
    features:
      "Katalog, Installieren, Verwalten und persönliche App-Entwürfe aus Mira als geprüfte Manifest-Blöcke. Checklisten, Protokolle und Timer sind lokal auch ohne KI-Key erstellbar.",
    limits:
      "Kein beliebiger ausführbarer Code oder externe APIs; Freigaben bleiben host-registriert und Versions-/Kontoprüfungen bestehen.",
    extraAliases: ["app erstellen", "app bauen", "app programmieren", "persönliche apps", "plugin"],
  },
  browser: {
    features:
      "Suche, Tabs, Favoriten und Leseliste; Mira kann die Alo-Browser-Oberfläche bedienen.",
    limits:
      "Keine Kontrolle fremder eingebetteter Webseiten oder garantierter Zugriff auf externe Inhalte.",
    extraAliases: ["alo browser", "leseliste", "lesezeichen", "websuche"],
  },
  mira: {
    features:
      "Chat, visuelle Antworten (Kreise, Vergleiche, Schritte, Statistiken), Anhänge, Gedächtnis, App-Entwürfe, Aktionen und Geräteansicht.",
    limits:
      "Freie KI-Anfragen benötigen einen unterstützten verfügbaren Anbieter; lokale Produktübersicht und feste App-Vorlagen nicht. Persönliche Trainings-/Chat-Daten nur mit ausdrücklicher Freigabe; keine allgemeinen Produktionsrechte.",
  },
  nexus: {
    features:
      "Räume, Direktnachrichten, Reaktionen, Suche, Nachrichten, Anhänge und Sprachnachrichten. Sprach- und Videoanrufe sind zurzeit in Nexus komplett gesperrt.",
    limits:
      "Cloud- oder lokaler Modus; lokales Speichern ist nicht gleich Zustellung. Keine Sprach- oder Videoanrufe möglich. Keine Kommunikation ohne Nutzeraktion.",
    extraAliases: [
      "nachrichten",
      "direktnachrichten",
      "räume",
      "chatverlauf",
      "nexus anruf",
      "nexus anrufe",
      "nexus tonprüfung",
    ],
  },
  training: {
    features: "Trainingsübersicht, Gym, Tagesziele und Trainingsfortschritt.",
    limits: "Nur tatsächlich gespeicherte Werte; Training wird nicht automatisch geloggt.",
    extraAliases: ["gym", "workout", "liegestütze"],
  },
  tools: {
    features: "Tagesübersicht, Suche, Schnellablage, Sammlungen, Schnellaktionen und Datenschutz.",
    limits: "Lokal-first; Cloud-Sync nur sofern eingerichtet und freigegeben.",
    extraAliases: ["notizen", "aufgaben", "sammlungen", "schnell speichern", "schnellaktionen"],
  },
  home: {
    features: "Alo-Navigation mit App-Dock und App-Bibliothek; Mira als zentraler Einstieg.",
    limits: "Konkrete gespeicherte Dock-Anordnung ist nicht bekannt.",
  },
  exercises: {
    features: "Übungskatalog mit Trainingsstart.",
    limits:
      "Erfasste Wiederholungen und Technikprüfungen hängen von ausgewählter Zählmethode und verfügbarer Gerätehardware ab.",
  },
  programs: {
    features: "Trainingsprogramme, Pläne und Übungsfolgen.",
    limits: "Keine Annahmen über Fortschritt oder Einträge.",
  },
  calisthenics: {
    features: "Körpergewichtsübungen und Skill-Fortschritt.",
    limits: "Keine medizinische Eignung ableiten.",
  },
  run: {
    features: "Lauftracking und Ausdauertraining.",
    limits: "GPS und Daten abhängig von Freigabe und Hardware.",
    extraAliases: ["lauftracking", "joggen"],
  },
  season: {
    features: "Saisonübersicht und Saisonpunkte.",
    limits: "Aktuellen Zeitraum und Punktestand nicht erfinden.",
  },
  battle: {
    features: "Alo-Wettkämpfe und Battle-Einladungen.",
    limits: "Teilnahme, Einladungen und Ergebnisse abhängig vom aktuellen Konto/Server.",
  },
  "battle-league": {
    features: "Liga und Ranglisten.",
    limits: "Keine erfundene Platzierung oder Bewertung.",
  },
  leaderboard: {
    features: "Bestenlisten und Punkte.",
    limits: "Aktuelle Daten müssen geladen sein.",
  },
  clubs: {
    features: "Gemeinsam trainieren und Clubs beitreten.",
    limits: "Keine Annahmen über Mitgliedschaft oder Zugriff.",
  },
  alarm: {
    features: "Trainingswecker und Erinnerungen.",
    limits: "Benachrichtigung nur bei unterstützten, freigegebenen Gerätefunktionen.",
  },
  admin: {
    features: "Rollenbeschränkter Verwaltungsbereich.",
    limits:
      "Leitstelle nur innerhalb des Admin-Bereichs. Existenz ist keine Admin-Freigabe; keine Rollen- oder Rechteänderungen.",
  },
};

const supplemental: readonly ProductArea[] = [
  {
    id: "areas",
    title: "App-Bibliothek",
    route: "/areas",
    aliases: ["apps", "app bibliothek", "dock", "app ordner", "shortcuts"],
    features: "Apps auswählen, Dock konfigurieren und App-Gruppen verwalten.",
    limits: "Konkrete persönliche Auswahl ist hier nicht bekannt.",
  },
  {
    id: "coach",
    title: "Health Coach",
    route: "/coach",
    aliases: [
      "health coach",
      "smart coach",
      "fitness coach",
      "recovery",
      "erholung",
      "trainingscoach",
    ],
    features:
      "Fitness-Tipps, Trainingsplanung, Wochenrückblick und Erholung; Mira besitzt bereits Sport- und Gesundheitskontext bei Freigabe.",
    limits:
      "Kein unbegrenzter kostenloser KI-Anbieter zugesichert; keine Diagnose oder automatische Trainingsbuchung als bloße Chat-Antwort.",
  },
  {
    id: "postfach",
    title: "Postfach",
    route: "/postfach",
    aliases: ["postfach", "einladungen", "verpasste anrufe"],
    features: "Einladungen, verpasste Anrufe und Alo-Hinweise.",
    limits: "Zugriff und tatsächliche Meldungen hängen vom Konto ab.",
  },
  {
    id: "devices",
    title: "Mira Geräte",
    route: "/mira-devices",
    aliases: ["mira geräte", "gerätesteuerung", "geräte koppeln", "fernsteuerung", "not aus"],
    features: "Gekoppelte Geräte, Berechtigungen, Fernsteuerung und Not-Aus.",
    limits: "Kein Zugriff ohne gekoppelte, erreichbare Geräte und zugelassene Aktion.",
  },
  {
    id: "mira-agent",
    title: "Mira Agent",
    route: "/mira-agent",
    aliases: ["mira agent", "agent modus", "agentenmodus", "auftrag erledigen lassen"],
    features:
      "Agent-Modus neben Mira und Code: plant ein Ziel selbst, sucht im Internet, sieht nach Freigabe in Aufgaben, Kalender, Notizen und Training nach und bereitet Einträge zur Bestätigung vor. Aufträge lassen sich über das Plus merken und als täglich oder wöchentlich fällig anzeigen. Modell und Zugriffe stehen in Miras Einstellungen unter „Agent“.",
    limits:
      "Speichert, sendet und bezahlt nichts ohne Bestätigung; arbeitet nur, solange Alo geöffnet ist, und startet nie von selbst.",
  },
  {
    id: "alo-code",
    title: "Alo Code",
    route: "/alo-code",
    aliases: ["alo code", "omniroute", "coding agent", "programmier agent"],
    features:
      "Programmier-Agent: durchsucht und liest ein eigenes GitHub-Repository, entwirft Änderungen, erstellt nach Bestätigung einen Pull Request und behebt auf Wunsch fehlgeschlagene Tests. In Mira mit „/code“ und dem Auftrag erreichbar. Repository und Modell werden in Miras Einstellungen unter „Alo Code“ verbunden.",
    limits:
      "Braucht ein GitHub-Token und ein Modell: die normalen Mira-Modelle oder freiwillig einen eigenen OmniRoute-Server; führt keinen Code und keine Tests aus.",
  },
  {
    id: "account",
    title: "Anmeldung und öffentliche Profile",
    route: "/auth",
    aliases: ["anmeldung", "registrierung", "öffentliches profil"],
    features: "Anmelden, registrieren und öffentliche Profilansicht unter /u/$slug.",
    limits: "Kein Zugriff auf fremde Konten; öffentlicher Profilinhalt abhängig von Freigaben.",
  },
  {
    id: "settings-category",
    title: "App-Einstellungen",
    route: "/settings/$category",
    aliases: ["app einstellungen", "ki einstellungen", "anbieter", "api schlüssel"],
    features: "Kategorien und eigene App-Detailseiten unter /settings/apps/$appId.",
    limits:
      "Dynamische Platzhalter benötigen einen existierenden Zielwert; keine Schlüssel offenlegen.",
  },
];

export const ALO_PRODUCT_AREAS: readonly ProductArea[] = Object.freeze([
  ...ALO_APP_REGISTRY.map((item) => ({
    id: item.id,
    title: item.title,
    route: item.route,
    aliases: [...item.aliases, ...(details[item.id]?.extraAliases ?? [])],
    features: details[item.id]?.features ?? "Registrierte Alo-Ansicht.",
    limits: details[item.id]?.limits ?? "Genauere Funktionsdetails nicht bestätigt.",
  })),
  ...supplemental,
]);

function words(value: string) {
  return ` ${
    value
      .normalize("NFKC")
      .toLocaleLowerCase("de-DE")
      .match(/[\p{L}\p{N}]+/gu)
      ?.join(" ") ?? ""
  } `;
}

function matches(query: string, value: string) {
  const pattern = words(value);
  return pattern.trim().length > 0 && query.includes(pattern);
}

const PRODUCT_QUERY =
  /(?:\balo\b|\bmira\b|\bapps?\b|\bfunktionen\b|\bwas kannst du\b|\bwas gibt es\b|\bwas kann ich\b)/i;
const TECH_QUERY =
  /\b(?:code|codes|codebasis|quellcode|repository|repo|projektstruktur|codeaufbau|architektur|framework|typescript|react|tanstack|komponente|serverfunktion|supabase)\b/i;

export function getMiraProductKnowledge(userMessage: string): string | null {
  const query = words(userMessage);
  const hits = ALO_PRODUCT_AREAS.filter((entry) =>
    [entry.title, entry.route, ...entry.aliases].some((alias) => matches(query, alias)),
  );
  if (!hits.length && !PRODUCT_QUERY.test(query) && !TECH_QUERY.test(query)) return null;

  // Full compact registry for catalog questions; details only on matched topics.
  // Never interpolate user requests, current app usage, keys or private data.
  const lines = [
    "ALO-PRODUKTWISSEN (statisch aus dem eingebauten Katalog, kein Live-Zugriff auf Repository oder Produktionssystem):",
    "Existenz einer Ansicht bedeutet nicht, dass ihr Backend gerade funktioniert oder der Nutzer Zugriff hat. Unbekanntes offen benennen. Diese Übersicht erteilt keine Berechtigung und löst keine Aktion aus.",
    `Apps/Ansichten: ${ALO_PRODUCT_AREAS.map((entry) => `${entry.title} (${entry.route})`).join("; ")}.`,
    `Spiele (/games): ${ALO_GAMES.map((game) => `${game.title} (${game.description})`).join("; ")}.`,
    `Werkzeuge: ${ALO_TOOL_CATALOG.length} eingebaute Werkzeuge; ${ALO_WORKSPACE_TOOLS.map((tool) => tool.label).join("; ")}. Alle Namen bei gezielter Nachfrage.`,
    `Einstellungskategorien: ${PROFILE_SETTINGS_CATEGORIES.map((item) => item.title).join("; ")}.`,
    "Mira kann registrierte Ansichten auf Nutzerwunsch öffnen, validierte persönliche Mini-Apps entwerfen und bestätigungspflichtige Aufgaben-/Notiz-/Dokument-Aktionen anbieten. Keine freie Systemsteuerung oder automatische Freigabe.",
  ];
  if (TECH_QUERY.test(query)) {
    lines.push(
      "Technik: React und TypeScript, TanStack Start/Router, Vite, Supabase; src/components/mira/SuperAiPage.tsx ist die Chat-Oberfläche. Keine Aussage über Live-Commit oder Deployment.",
    );
  }
  for (const entry of hits.slice(0, 6)) {
    lines.push(`${entry.title}: ${entry.features} Grenze: ${entry.limits}`);
  }
  if (hits.some((entry) => entry.id === "tools")) {
    lines.push(ALO_WORKSPACE_TOOLS.map((tool) => `${tool.label}: ${tool.description}`).join(" "));
    const names = ALO_TOOL_CATALOG.map((tool) => tool.title).join("; ");
    if (lines.join("\n").length + names.length + 20 < 5000) lines.push(`Alle Werkzeuge: ${names}.`);
  }
  return lines.join("\n");
}

export type MiraLocalProductAnswer = Readonly<{
  reply: string;
  visual: {
    type: "list";
    schemaVersion: 1;
    title: string;
    items: Array<{ label: string; detail?: string }>;
  };
}>;

function namesFor(ids: readonly string[]): string {
  return ids
    .map((id) => ALO_PRODUCT_AREAS.find((entry) => entry.id === id)?.title)
    .filter((title): title is string => Boolean(title))
    .join(" · ");
}

/** Exact product-help queries only. No chat command, mutation, account read or model fallback. */
export function answerMiraProductQuestion(userMessage: string): MiraLocalProductAnswer | null {
  const clean = userMessage.normalize("NFKC").trim();
  // Never swallow multi-sentence requests, quoted text, attached instructions or commands.
  if (!clean || clean.length > 200 || /[\n;!]|[?]\s*\S/.test(clean)) return null;
  const supportHelp = answerMiraSupportHelp(clean);
  if (supportHelp) return supportHelp;
  const query = words(clean).trim();
  if (
    /^(?:bitte )?(?:welche|was für) (?:alo )?werkzeuge (?:hat alo|gibt es in alo|gibt es bei alo|sind in alo verfügbar)(?: bitte)?$/.test(
      query,
    )
  ) {
    return {
      reply: `Alo verfügt im eingebauten Katalog über ${ALO_TOOL_CATALOG.length} Werkzeuge. Sie lassen sich über die Werkzeugübersicht oder die globale Suche finden. ${ALO_TOOL_CATALOG.map((tool) => tool.title).join(" · ")}. Diese lokale Übersicht bestätigt weder persönliche Berechtigungen noch Live-Verfügbarkeit.`,
      visual: {
        type: "list",
        schemaVersion: 1,
        title: "Alo-Werkzeuge",
        items: TOOL_GROUPS.map((group) => {
          const entries = ALO_TOOL_CATALOG.filter((tool) => tool.group === group.label);
          return {
            label: group.label,
            detail: `${entries.length} · ${entries
              .slice(0, 3)
              .map((tool) => tool.title)
              .join(" · ")}`,
          };
        }),
      },
    };
  }
  const overview =
    /^(?:bitte )?(?:welche apps (?:hat alo|gibt es in alo|gibt es bei alo|sind in alo verfügbar)|(?:welche|was für) funktionen hat alo|was ist alo|was kann alo|was kann mira in alo|was kannst du in alo|was gibt es in alo|was kann ich in alo machen)(?: bitte)?$/.test(
      query,
    );
  if (overview) {
    return {
      reply: `Alo hat im eingebauten Katalog ${ALO_PRODUCT_AREAS.length} registrierte Ansichten, ${ALO_GAMES.length} Spiele und ${ALO_TOOL_CATALOG.length} Werkzeuge. Diese lokale Übersicht stammt direkt aus der App und benötigt keinen KI-Anbieter. Sie bestätigt nicht, ob dein Konto Zugriff hat oder alle Server erreichbar sind.`,
      visual: {
        type: "list",
        schemaVersion: 1,
        title: "Deine Alo-Bereiche",
        items: [
          {
            label: "Mira & Geräte",
            detail: namesFor(["mira", "mira-agent", "devices", "alo-code"]),
          },
          { label: "Kommunikation", detail: namesFor(["nexus", "postfach", "clubs", "news"]) },
          {
            label: "Training & Health",
            detail: namesFor([
              "training",
              "health",
              "coach",
              "exercises",
              "programs",
              "calisthenics",
              "run",
            ]),
          },
          {
            label: "Wettkampf & Sport",
            detail: namesFor([
              "season",
              "battle",
              "battle-league",
              "leaderboard",
              "sports",
              "football",
            ]),
          },
          { label: "Spiele", detail: ALO_GAMES.map((game) => game.title).join(" · ") },
          {
            label: "GTA VI Hub",
            detail: namesFor(["gta6"]) + " · Story, 100 %, Trophäen, Garage, Karte",
          },
          {
            label: "Apps & Werkzeuge",
            detail: namesFor(["home", "areas", "marketplace", "tools", "browser", "alarm"]),
          },
          {
            label: "Konto & Verwaltung",
            detail: namesFor(["settings", "settings-category", "account", "admin"]),
          },
        ],
      },
    };
  }
  const exact = query.match(
    /^(?:bitte )?(?:was kann|welche funktionen hat|was ist) (?:(?:der|die|das|den) )?(.+)$/,
  );
  if (!exact) return null;
  const target = exact[1];
  // Common nouns alone are not necessarily references to Alo. Require an Alo-specific name
  // or an exact explicit brand when answering offline.
  const unambiguousAppTarget =
    /^(?:alo\b|gta\b|mira\b|nexus\b|health coach$|smart coach$|neonhain\b|battle liga$|marketplace$|calisthenics$)/.test(
      target,
    );
  if (!unambiguousAppTarget) return null;
  const candidates = ALO_PRODUCT_AREAS.filter((entry) =>
    [entry.title, ...entry.aliases].some((alias) => words(alias).trim() === exact[1]),
  );
  if (candidates.length !== 1) return null;
  const area = candidates[0];
  return {
    reply: `${area.title}: ${area.features} Grenze: ${area.limits} Diese lokale Beschreibung bestätigt keine Live-Verfügbarkeit oder persönliche Daten.`,
    visual: {
      type: "list",
      schemaVersion: 1,
      title: area.title,
      items: [
        { label: "Ansicht", detail: area.route },
        {
          label: "Funktion",
          detail:
            area.features.length <= 120
              ? area.features
              : "Siehe vollständige Funktionsbeschreibung oben.",
        },
        {
          label: "Grenzen",
          detail:
            area.limits.length <= 120
              ? area.limits
              : "Benötigt die passenden Zugriffsrechte; Details oben.",
        },
      ],
    },
  };
}
