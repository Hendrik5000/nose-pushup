import { scopedStorageKey } from "@/integrations/supabase/backendScope";

export type TutorialStep = Readonly<{
  id: string;
  title: string;
  text: string;
  detail?: string;
  selector?: string;
  requireInteraction?: boolean;
}>;

export type Tutorial = Readonly<{
  id: string;
  title: string;
  description: string;
  route: string;
  steps: readonly TutorialStep[];
}>;

export const MAIN_TUTORIAL_ID = "main";

export const MAIN_TUTORIAL: Tutorial = {
  id: MAIN_TUTORIAL_ID,
  title: "Alo-Tour",
  description: "Finde deine Apps und lerne Mira, Dock und Aufgaben kennen.",
  route: "/ai",
  steps: [
    {
      id: "welcome",
      title: "Willkommen bei Alo",
      text: "Mit „Weiter“ lernst du die Startseite kennen. Bei „Jetzt du“ tippst du direkt auf die markierte Stelle.",
      detail:
        "Unter Einstellungen → Hilfe & Diagnose → Tutorials kannst du jede Tour neu starten. „Überspringen“ beendet die aktuelle Tour.",
    },
    {
      id: "composer",
      title: "Eine Frage vorbereiten",
      text: "Schreibe deine Frage ins Eingabefeld von Mira. Prüfe den Text, bevor du ihn mit dem Pfeil sendest.",
      detail:
        "Probiere später „Wie bearbeite ich das Dock?“. Mira kann dir die passende Tour anbieten.",
      selector: 'textarea[aria-label="Deine Frage an Mira"]',
    },
    {
      id: "voice",
      title: "Eine Frage diktieren",
      text: "Über das Mikrofon startest du die Spracheingabe. Übernimm das Diktat und prüfe den Text vor dem Senden.",
      selector: 'button[aria-label="Spracheingabe"]',
    },
    {
      id: "attachment",
      title: "Ein Foto ergänzen",
      text: "Öffne das Plus und wähle ein Foto aus. Prüfe in der Vorschau, ob es das richtige ist.",
      selector: 'summary[aria-label="Anhänge und Werkzeuge öffnen"]',
    },
    {
      id: "tasks",
      title: "Aufgaben organisieren",
      text: "Öffne in der Tagesübersicht „Aufgaben & Erinnerungen verwalten“. Gib eine Aufgabe ein und wähle „Aufgabe speichern“.",
      detail:
        "Die Tour „Aufgaben & Organisation“ führt dich direkt zur Tagesübersicht. Eine Fälligkeit ist optional.",
    },
    {
      id: "dock",
      title: "Zwischen Apps wechseln",
      text: "Im Dock findest du deine angehefteten Apps. Tippe später auf ein Symbol, um direkt zur App zu wechseln.",
      selector: 'nav[aria-label="Alo-Dock"]',
    },
    {
      id: "open-library",
      title: "Zur App-Bibliothek",
      text: "Tippe im Dock auf das Raster. In der App-Bibliothek kannst du nach Apps suchen und das Dock bearbeiten.",
      selector: 'a[aria-label="App-Bibliothek"]',
      requireInteraction: true,
    },
    {
      id: "search",
      title: "Eine App finden",
      text: "Suche unter „Apps suchen“ nach „Marketplace“ oder „Postfach“. Lösche den Suchtext, um wieder alle Apps zu sehen.",
      selector: 'input[aria-label="Apps suchen"]',
    },
    {
      id: "pin",
      title: "Eine App anheften",
      text: "Tippe auf „Bearbeiten“ neben der Suche und dann auf das Plus an einer App. Ist das Dock voll, wählst du aus, welcher Eintrag Platz macht.",
      selector: 'nav[aria-label="Alo-Dock"]',
    },
    {
      id: "settings",
      title: "Touren wiederfinden",
      text: "Über „Einstellungen“ gelangst du zu „Hilfe & Diagnose“. Unter „Tutorials“ findest du auch die Anleitung für Aufgaben.",
      selector: '.alo-shell-head a[aria-label="Einstellungen"]',
    },
    {
      id: "edit-dock",
      title: "Dock bearbeiten",
      text: "Tippe auf „Bearbeiten“ neben der Suche. Die Tour endet und du kannst die Reihenfolge mit den Pfeilen ändern.",
      detail:
        "Unter „Ordner, Profile und Standard“ kannst du mehrere Apps in einem Ordner zusammenfassen.",
      selector: 'button[aria-label="Dock bearbeiten"]',
      requireInteraction: true,
    },
  ],
};
export const APP_TUTORIALS: readonly Tutorial[] = [
  {
    id: "mira",
    title: "Mira-Tutorial",
    description: "Eine Frage stellen, nachfragen und Sprache nutzen.",
    route: "/ai",
    steps: [
      {
        id: "composer",
        title: "Eine Frage stellen",
        text: "Schreibe in „Deine Frage an Mira“, was du brauchst. Tippe auf „Nachricht senden“.",
        detail:
          "Zum Beispiel „Ich habe 20 Minuten Zeit. Wie teile ich sie zwischen Lernen und Pause auf?“",
        selector: 'textarea[aria-label="Deine Frage an Mira"]',
      },
      {
        id: "attachment",
        title: "Ein Foto oder eine Datei ergänzen",
        text: "Öffne das Plus am Eingabefeld und wähle ein Foto oder eine Datei aus. Prüfe die Vorschau, bevor du sendest.",
        detail:
          "Entferne einen falschen Anhang direkt in der Vorschau. Die verfügbaren Formate hängen vom Anbieter ab.",
      },
      {
        id: "follow",
        title: "Im Gespräch bleiben",
        text: "Ergänze im selben Chat eine Bedingung, etwa „Ich habe nur zehn Minuten“. Mira kann sich auf die vorige Antwort beziehen.",
      },
      {
        id: "voice",
        title: "Eine Frage diktieren",
        text: "Wähle „Spracheingabe“, sprich und übernimm das Diktat. Prüfe den Text vor dem Senden.",
        detail:
          "Mit „Diktat abbrechen“ verwirfst du die Aufnahme. Ein Freisprechgespräch ist eine eigene Funktion.",
        selector: 'button[aria-label="Spracheingabe"]',
      },
      {
        id: "context",
        title: "Daten auswählen",
        text: "Prüfe in Miras Einstellungen, welche Bereiche du für den Datenkontext freigeben möchtest.",
      },
      {
        id: "browser",
        title: "Eine Webseite besprechen",
        text: "Füge einen Link ein und frage Mira nach den wichtigsten Punkten. Öffne die Quelle im Alo-Browser, um die Antwort zu prüfen.",
      },
      {
        id: "apps",
        title: "Eine App entwerfen",
        text: "Beschreibe Mira eine kleine App und ihre wichtigste Funktion. Bitte zum Beispiel um eine Packliste mit abhakbaren Einträgen.",
      },
      {
        id: "help",
        title: "Eine Anleitung anfordern",
        text: "Frage „Wie erstelle ich eine Aufgabe?“ und wähle auf der vorgeschlagenen Karte „Tour starten“.",
        detail: "Für deine Apps öffnest du über das Raster im Dock die App-Bibliothek.",
        selector: 'a[aria-label="App-Bibliothek"]',
      },
    ],
  },
  {
    id: "library",
    title: "App-Bibliothek & Dock",
    description: "Apps finden, anheften und in Ordnern sortieren.",
    route: "/areas",
    steps: [
      {
        id: "search",
        title: "Eine App finden",
        text: "Gib unter „Apps suchen“ einen Teil des Namens ein. Lösche den Suchtext, um wieder alle Apps zu sehen.",
        detail:
          "Tippe auf eine Kachel, um die App zu öffnen. Über das Raster im Dock kommst du zurück.",
        selector: 'input[aria-label="Apps suchen"]',
      },
      {
        id: "pin",
        title: "Ins Dock legen",
        text: "Tippe auf „Bearbeiten“ neben der Suche und dann auf das Plus an der App. Im Dock erreichst du sie mit einem Tipp.",
        detail:
          "Ist das Dock voll, wählst du aus, welcher Eintrag Platz macht. Er bleibt in der Bibliothek.",
        selector: 'nav[aria-label="Alo-Dock"]',
      },
      {
        id: "edit",
        title: "Reihenfolge ändern",
        text: "Wähle „Bearbeiten“ neben der Suche. Verschiebe einen Eintrag mit den Pfeilen nach links oder rechts.",
        detail: "Über die Schaltfläche zum Entfernen löst du nur die Verknüpfung.",
        selector: 'button[aria-label="Dock bearbeiten"]',
      },
      {
        id: "folder",
        title: "Einen Ordner anlegen",
        text: "Öffne unter „Bearbeiten“ den Punkt „Ordner, Profile und Standard“ und dort „App-Ordner“. Wähle „Ordner erstellen“, gib einen Namen ein, markiere Apps und tippe auf „Speichern“.",
        detail:
          "Bei vollem Dock bleibt der Ordner gespeichert. Schaffe Platz und füge ihn anschließend hinzu.",
      },
    ],
  },
  {
    id: "tasks",
    title: "Aufgaben & Organisation",
    description: "Fälligkeit, Priorität und Zeitplanung in der Tagesübersicht.",
    route: "/ai",
    steps: [
      {
        id: "open",
        title: "Die Aufgabenliste öffnen",
        text: "Am Ende dieser Tour öffnest du die Tagesübersicht. Klappe dort „Aufgaben & Erinnerungen verwalten“ auf.",
      },
      {
        id: "add",
        title: "Eine Aufgabe erfassen",
        text: "Schreibe zum Beispiel „Rechnung prüfen“ in „Was steht an?“. Wähle bei Bedarf Datum und Uhrzeit und tippe auf „Aufgabe speichern“.",
        detail:
          "Die Zeit gilt in deiner Gerätezeitzone. Bei geschlossener App ist ein Gerätehinweis nicht garantiert.",
      },
      {
        id: "plan",
        title: "Den Tag planen",
        text: "Gib wichtigen Aufgaben eine hohe Priorität. Trage den Zeitaufwand ein und filtere die Liste nach deiner verfügbaren Zeit.",
        detail:
          "Wartende Aufgaben stehen separat. Wenn du eine Aufgabe vermisst, prüfe den Zeitfilter und die wartenden Aufgaben.",
      },
    ],
  },
  {
    id: "nexus",
    title: "Nexus-Chat-Tutorial",
    description: "Chats, Medien, Video-Links und Mira im Nexus.",
    route: "/chat",
    steps: [
      {
        id: "rooms",
        title: "Räume und Direktnachrichten",
        text: "Links wählst du Räume und Direktnachrichten. Lokale Chats bleiben nur auf diesem Gerät; mit Nexus-Verbindung werden sie in der Cloud synchronisiert.",
      },
      {
        id: "mira",
        title: "Mira direkt im Chat",
        text: "Der Mira-Eintrag oben in der Chatliste öffnet Miras Assistentin direkt in Nexus — mit eigenem Verlauf, wie ein ganz normaler Chat.",
      },
      {
        id: "actions",
        title: "Aktionen pro Raum",
        text: "Über die Chat-Aktionen favorisierst du Räume, stellst sie stumm, suchst im Verlauf oder exportierst ihn.",
      },
      {
        id: "history-scroll",
        title: "Ältere Nachrichten lesen",
        text: "Scrolle im Nachrichtenbereich nach oben, um ältere Beiträge zu lesen. Neue Nachrichten ändern deine Leseposition nicht.",
        detail: "Mit „Neueste Nachrichten“ springst du zum aktuellen Ende des Chats.",
      },
      {
        id: "video-links",
        title: "Videos direkt im Chat",
        text: "Teile einen öffentlichen TikTok-, YouTube- oder Vimeo-Link. Unterstützte Videos lassen sich direkt im Chat über den eingebetteten Player öffnen.",
        detail:
          "Die Wiedergabe startet nicht automatisch. Ist eine Einbettung nicht verfügbar, bleibt der Original-Link erreichbar.",
      },
    ],
  },
  {
    id: "health",
    title: "Alo-Health-Tutorial",
    description: "Messwerte, Fitness-Werkzeuge und Sportbereiche.",
    route: "/health",
    steps: [
      {
        id: "today",
        title: "Heute",
        text: "Oben siehst du deine Tageswerte: Schritte, aktive Kalorien und Schlaf — aus echten Messungen oder manuell erfasst.",
        selector: "#health-today",
      },
      {
        id: "fitness",
        title: "Fitness & Erholung",
        text: "Readiness, Erholungskalender, Wasser-Tracker und Pausen-Timer sind hier gebündelt.",
        selector: "#health-fitness",
      },
      {
        id: "entry",
        title: "Tag manuell erfassen",
        text: "Über „Tag manuell erfassen“ trägst du Datum, Schritte, Kalorien, Schlaf und Gewicht ein — auch ohne Uhr oder Health-Connect.",
        selector: "#health-entry",
      },
      {
        id: "sport",
        title: "Sport verbinden",
        text: "In der Seitenleiste („Sport verbinden“) erreichst du Alo Sports und die dazugehörigen Fußball-Spieltage sowie Training, Calisthenics, Übungen und Coach.",
      },
    ],
  },
  {
    id: "sports",
    title: "Alo-Sports-Tutorial",
    description: "Spiele nach Tagen, Ligen, Tabellen und Lieblingsteams.",
    route: "/sports",
    steps: [
      {
        id: "days",
        title: "Tag wählen",
        text: "Tippe oben auf Gestern, Heute, Morgen oder einen anderen Tag. Über das Kalendersymbol springst du zu einem beliebigen Datum.",
        selector: 'nav[aria-label="Tage"]',
      },
      {
        id: "live",
        title: "Spiele & Live",
        text: "Die Spiele stehen nach Liga geordnet, mit Anstoßzeit, Stand und Status. Ein Spiel ist nur dann grün als laufend markiert, wenn die Datenquelle das meldet.",
      },
      {
        id: "leagues",
        title: "Ligen, Spieltage und Tabellen öffnen",
        text: "Tippe auf den Namen einer Liga oder unten auf „Ligen“. Dort findest du Tabelle, Form der Teams und alle Spieltage.",
      },
      {
        id: "favorites",
        title: "Lieblingsteams",
        text: "Tippe in einer Tabelle oder bei einem Spiel auf den Stern. Die Spiele deiner Lieblingsteams stehen dann ganz oben.",
      },
    ],
  },
  {
    id: "football",
    title: "Alo Sports · Fußball-Spieltage",
    description: "Vertiefung: Tabellen, Spieltage und Nationalmannschaft in Alo Sports.",
    route: "/football",
    steps: [
      {
        id: "table",
        title: "Tabelle und Spieltage",
        text: "Wähle oben eine Liga und wechsle zwischen Tabelle und Spielen. Die Tabelle gibt es kurz, vollständig und als Form der letzten Spiele. Daten stammen aus OpenLigaDB und TheSportsDB; fehlende Werte werden nicht erfunden.",
        selector: 'nav[aria-label="Ligen"]',
      },
      {
        id: "national",
        title: "Nationalmannschaft",
        text: "Auch die deutsche Nationalmannschaft ist dabei: Länderspiele mit Terminen und Ergebnissen.",
      },
      {
        id: "sidebar",
        title: "Zurück zu allen Spielen",
        text: "Unten bringt dich „Spiele“ zurück zur Tagesansicht. Gemerkte Lieblingsteams bleiben auf diesem Gerät und in deinem Konto in beiden Ansichten verfügbar.",
      },
    ],
  },
  {
    id: "games",
    title: "Spiele-Tutorial",
    description: "Grid Defense, Kupferkern, Neon Starfighter, Schach und Neonhain.",
    route: "/games",
    steps: [
      {
        id: "selection",
        title: "Fünf Alo-Spiele",
        text: "In der Spiele-Übersicht findest du Grid Defense, Kupferkern, Neon Starfighter, Alo Schach und Neonhain. Was gespeichert wird, hängt vom jeweiligen Spiel ab.",
      },
      {
        id: "starfighter",
        title: "Neon Starfighter",
        text: "Neon Starfighter bietet einen Hangar mit Upgrades, Missionen und Kämpfen. Im Spiel findest du die passenden Bedienelemente.",
      },
      {
        id: "neonhain",
        title: "Neonhain entdecken",
        text: "Öffne Neonhain in der Spiele-Übersicht. Im Pausenmenü findest du unter anderem Spielziele, Karte und Einstellungen. Probiere die Steuerung aus, bevor du dich auf die Reise begibst.",
      },
      {
        id: "marketplace",
        title: "Mehr Spiele",
        text: "Installierte Spiele erscheinen zusätzlich als Home-Kacheln; neue Spiele findest du im Marketplace.",
      },
    ],
  },
  {
    id: "marketplace",
    title: "Marketplace-Tutorial",
    description: "Apps finden, installieren und verwalten.",
    route: "/marketplace",
    steps: [
      {
        id: "search",
        title: "Katalog mit Suche",
        text: "Der Marketplace ist der Alo App Store: Suche oben, Kategorien Offiziell, Empfohlen, Neu und Von Freunden.",
        selector: 'form[role="search"] input',
      },
      {
        id: "detail",
        title: "Detailseiten",
        text: "Jede App hat eine Detailseite mit Beschreibung, Vorschau, Berechtigungen und ähnlichen Apps — installieren und deinstallieren funktioniert dort wie im Play Store.",
      },
      {
        id: "installed",
        title: "Installiert = Home-Bildschirm",
        text: "Installierte Apps erscheinen als Kacheln auf dem Home-Bildschirm und werden aus dem Marketplace-Katalog ausgeblendet — nichts doppelt.",
      },
      {
        id: "own",
        title: "Eigene Apps veröffentlichen",
        text: "Apps, die du mit Mira gebaut hast, findest du unter „Meine App-Entwürfe“ und kannst du zur Veröffentlichung einreichen — nach Admin-Prüfung erscheinen sie im Marketplace.",
      },
    ],
  },
  {
    id: "browser",
    title: "Browser-Tutorial",
    description: "Echte Websites öffnen, Reader-Modus und Mira.",
    route: "/browser",
    steps: [
      {
        id: "address",
        title: "Alles öffnen",
        text: "Gib eine Adresse ein — der Alo-Browser lädt normale Websites schnell über mehrere parallele Wege und zeigt blockierte Seiten ehrlich als Lesetext statt weißem Kasten.",
      },
      {
        id: "mira",
        title: "Mira im Browser",
        text: "Das Mira-Panel im Browser zeigt dir, was Mira macht; sie kann Seiten lesen, Links folgen und auf der Website suchen — du siehst ihren virtuellen Zeiger.",
      },
      {
        id: "newtab",
        title: "Im neuen Tab öffnen",
        text: "Bei Seiten, die Einbetten blockieren, öffnest du sie per Knopfdruck in einem echten Browser-Tab.",
      },
    ],
  },
  {
    id: "settings",
    title: "Einstellungen-Tutorial",
    description: "Kategorien, Darstellung und Hilfe.",
    route: "/profile",
    steps: [
      {
        id: "categories",
        title: "Kategorien",
        text: "Die Einstellungen sind wie in iOS gruppiert: Konto & Apps, Darstellung, Alltag, Datenschutz und Unterstützung — jede Kategorie ist eine eigene Unterseite.",
        selector: '[data-settings-category-list="true"]',
      },
      {
        id: "design",
        title: "Design wählen",
        text: "Unter „Darstellung & Menüfarbe“ stellst du den Apple-HIG-Stil oder das klassische Design, Farbwelt, Navigation und Widgets ein.",
      },
      {
        id: "support",
        title: "Hilfe & Diagnose",
        text: "Hier startest du diese Tutorials jederzeit erneut, meldest Fehler und findest die Alo-Version.",
      },
    ],
  },
];

export const ALL_TUTORIALS: readonly Tutorial[] = [MAIN_TUTORIAL, ...APP_TUTORIALS];

export function getTutorial(id: string): Tutorial | null {
  return ALL_TUTORIALS.find((tutorial) => tutorial.id === id) ?? null;
}

export type TutorialActiveRun = Readonly<{ id: string; step: number }>;

export type TutorialState = Readonly<{
  completed: readonly string[];
  active: TutorialActiveRun | null;
}>;

export const EMPTY_TUTORIAL_STATE: TutorialState = Object.freeze({
  completed: Object.freeze([]),
  active: null,
});

const MAX_COMPLETED = 64;
const MAX_STATE_BYTES = 4_096;
const LEGACY_TOUR_KEY_PREFIX = "nose-push:tour-seen:";

export function tutorialStateStorageKey(userId: string) {
  if (!userId.trim()) throw new Error("Ein angemeldetes Alo-Konto ist erforderlich.");
  return scopedStorageKey("alo-tutorial-state-v1", userId);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseTutorialState(value: unknown): TutorialState {
  if (
    !isRecord(value) ||
    !Array.isArray(value.completed) ||
    value.completed.length > MAX_COMPLETED
  ) {
    throw new Error("Ungültiger Tutorial-Fortschritt.");
  }
  const completed: string[] = [];
  for (const entry of value.completed) {
    if (typeof entry !== "string" || !getTutorial(entry) || completed.includes(entry)) {
      throw new Error("Ungültiger Tutorial-Fortschritt.");
    }
    completed.push(entry);
  }
  let active: TutorialActiveRun | null = null;
  if (value.active !== null && value.active !== undefined) {
    if (
      !isRecord(value.active) ||
      typeof value.active.id !== "string" ||
      !getTutorial(value.active.id) ||
      typeof value.active.step !== "number" ||
      !Number.isInteger(value.active.step) ||
      value.active.step < 0 ||
      value.active.step >= (getTutorial(value.active.id)?.steps.length ?? 0)
    ) {
      throw new Error("Ungültiger Tutorial-Fortschritt.");
    }
    active = Object.freeze({ id: value.active.id, step: value.active.step });
  }
  return Object.freeze({
    completed: Object.freeze(completed),
    active,
  });
}

export function loadTutorialState(
  storage: Pick<Storage, "getItem">,
  userId: string,
): TutorialState {
  let state = EMPTY_TUTORIAL_STATE;
  try {
    const raw = storage.getItem(tutorialStateStorageKey(userId));
    if (raw !== null && raw.length <= MAX_STATE_BYTES) {
      state = parseTutorialState(JSON.parse(raw) as unknown);
    }
  } catch {
    state = EMPTY_TUTORIAL_STATE;
  }
  if (!state.completed.includes(MAIN_TUTORIAL_ID)) {
    for (const known of ALL_TUTORIALS) {
      try {
        if (storage.getItem(`${LEGACY_TOUR_KEY_PREFIX}${known.id}:${userId}`) === "1") {
          state = Object.freeze({
            ...state,
            completed: Object.freeze([...state.completed, known.id]),
          });
        }
      } catch {
        break;
      }
    }
    try {
      if (storage.getItem(`${LEGACY_TOUR_KEY_PREFIX}v2:${userId}`) === "1") {
        state = Object.freeze({
          ...state,
          completed: Object.freeze([...state.completed, MAIN_TUTORIAL_ID]),
        });
      }
    } catch {
      /* ignore legacy probe */
    }
  }
  return state;
}

export function saveTutorialState(
  storage: Pick<Storage, "setItem">,
  userId: string,
  state: TutorialState,
): void {
  const serialized = JSON.stringify(state);
  if (serialized.length > MAX_STATE_BYTES) {
    throw new Error("Tutorial-Fortschritt überschreitet das Speicherlimit.");
  }
  storage.setItem(tutorialStateStorageKey(userId), serialized);
}

export function startTutorial(state: TutorialState, id: string): TutorialState {
  if (!getTutorial(id)) throw new Error("Unbekanntes Tutorial.");
  return parseTutorialState({
    completed: state.completed,
    active: { id, step: 0 },
  });
}

export function advanceTutorial(state: TutorialState, id: string): TutorialState {
  const tutorial = getTutorial(id);
  if (!tutorial) throw new Error("Unbekanntes Tutorial.");
  if (state.active?.id !== id) return state;
  const next = state.active.step + 1;
  if (next >= tutorial.steps.length) {
    return parseTutorialState({
      completed: state.completed.includes(id) ? state.completed : [...state.completed, id],
      active: null,
    });
  }
  return parseTutorialState({ completed: state.completed, active: { id, step: next } });
}

export function completeTutorial(state: TutorialState, id: string): TutorialState {
  if (!getTutorial(id)) throw new Error("Unbekanntes Tutorial.");
  return parseTutorialState({
    completed: state.completed.includes(id) ? state.completed : [...state.completed, id],
    active: null,
  });
}

export function isTutorialCompleted(state: TutorialState, id: string): boolean {
  return state.completed.includes(id);
}

export function shouldAutoStartMainTour(
  state: TutorialState,
  storage: Pick<Storage, "getItem">,
  userId: string,
): boolean {
  if (state.active !== null || state.completed.includes(MAIN_TUTORIAL_ID)) return false;
  try {
    if (storage.getItem(`${LEGACY_TOUR_KEY_PREFIX}v2:${userId}`) === "1") return false;
  } catch {
    /* storage unavailable — start the tour */
  }
  return true;
}
