import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DEFAULT_PROVIDERS } from "../src/lib/ai-providers";
import {
  buildMarketplaceMiraRequest,
  buildMarketplaceMiraSystemInstructions,
  generateMarketplaceManifestDraft,
  validateMarketplaceAuthoredManifest,
} from "../src/lib/marketplace-authoring";
import { classifyMarketplaceChatIntent } from "../src/lib/marketplace-chat-intent";
import {
  buildMiraMarketplaceAppCreationReply,
  presentMiraMarketplaceReply,
} from "../src/lib/mira-marketplace-reply";
import { isExplicitMiraCodeRequest } from "../src/lib/mira-response-policy";

const manifest = {
  schemaVersion: 1,
  name: "Trainingsstart",
  description: "Öffnet den vorhandenen Trainingsbereich.",
  icon: "training",
  blocks: [
    { type: "heading", text: "Los geht's" },
    { type: "paragraph", text: "Öffne eine vorhandene Alo-Seite." },
    { type: "action", label: "Trainingsprogramme", actionId: "route:/programs" },
  ],
};
const inventedFootballApp = JSON.stringify({
  alo_app: {
    version: "1.0.1",
    manifest: {
      metadata: { title: "FotMob Style Bundesliga", icon: "LayoutDashboard" },
      screens: [
        { id: "scores_view", components: [{ type: "data_list", data_source: "bundesliga_live" }] },
      ],
    },
  },
});
const page = readFileSync(
  new URL("../src/components/mira/SuperAiPage.tsx", import.meta.url),
  "utf8",
);

test("app-creation replies explain the actual v1-v4 capabilities without promising unsupported publishing", () => {
  const personalLog = validateMarketplaceAuthoredManifest({
    schemaVersion: 4,
    name: "Trainingsjournal",
    description: "Erfasst persönliche Trainingseinheiten.",
    icon: "training",
    blocks: [
      { type: "heading", text: "Einheit festhalten" },
      {
        type: "entry-log",
        title: "Trainingseinheit",
        submitLabel: "Speichern",
        fields: [
          { type: "date", label: "Datum" },
          { type: "number", label: "Dauer", unit: "Minuten" },
        ],
      },
    ],
  });
  const personalReply = buildMiraMarketplaceAppCreationReply(personalLog, true);
  assert.match(personalReply, /persönliches Eingabeprotokoll/);
  assert.match(
    personalReply,
    /Pro Eingabeprotokoll bis zu 30 Einträge lokal auf diesem Gerät speichern/,
  );
  assert.match(personalReply, /Keine Konto- oder Gerätesynchronisierung/);
  assert.match(
    personalReply,
    /gemeinsame Veröffentlichung wird für diesen App-Typ derzeit nicht unterstützt/,
  );
  assert.match(personalReply, /Dateien wurden für diesen Entwurf nicht gesendet/);
  assert.doesNotMatch(personalReply, /keine eigenen Formulare/);
  assert.doesNotMatch(personalReply, /Zum Veröffentlichen brauchst du anschließend/);

  const quickLinkReply = buildMiraMarketplaceAppCreationReply(
    validateMarketplaceAuthoredManifest(manifest),
  );
  assert.match(quickLinkReply, /Alo-Schnellzugriff/);
  assert.match(quickLinkReply, /keine eigenen Formulare/);
  assert.match(
    quickLinkReply,
    /nur mit bestätigtem Admin-Zugriff und deiner ausdrücklichen Bestätigung/,
  );
});

test("natural football app wishes enter existing authoring rather than ordinary chat", () => {
  for (const request of [
    "Fußball App wie FotMob",
    "Eine Fußball Ergebnisse App so wie FotMob",
    "Ich hätte gerne eine Fußballapp wie FotMob",
    "Mach mir eine Fußball-App wie FotMob",
    "Programmiere mir eine Fußball App",
    "Erstelle eine App mit einer Funktion für meine Planung",
    "Ich möchte eine Fußball App ohne Code",
  ])
    assert.equal(classifyMarketplaceChatIntent(request), "create", request);
});

test("clear app-like product wishes enter authoring even when they omit the word app", () => {
  for (const request of [
    "Baue mir einen Trainings-Tracker",
    "Erstelle ein Trainingstagebuch",
    "Ich möchte ein Trainingsjournal",
    "I wish I had a habit tracker",
    "Ich wünschte, ich hätte einen Gewohnheitstracker",
    "I could use a habit tracker.",
    "I could really use a habit tracker!",
    "Mira, I could really use a habit tracker!",
    "Ich könnte einen Habit-Tracker gebrauchen.",
    "Mira, ich könnte wirklich einen Habit-Tracker gebrauchen!",
    "Ich könnte eine App gebrauchen.",
    "Ich könnte eine Wochenplaner-App gebrauchen.",
    "Mach mir einen Trainingsplaner",
    "Baue mir einen Habit-Tracker",
    "Erstelle ein Lesetagebuch",
    "Ich möchte einen Budget-Planer",
    "Mach mir ein Reisejournal",
    "Ich möchte ein Rezeptbuch",
    "Mach mir ein Kochbuch",
    "Mach mir einen Habit-Tracker, nicht einen Budget-Planer",
    "Erstelle keinen Budget-Planer, sondern einen Habit-Tracker",
    "Ich möchte nicht unbedingt einen Budget-Planer, aber einen Habit-Tracker",
    "Ich möchte keine App, sondern einen Habit-Tracker",
    "Erstelle keine App, sondern einen Habit-Tracker",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), "create", request);
  }
});

test("explicit tool-purpose wishes enter authoring while questions, negations and lists stay in chat", () => {
  for (const request of [
    "Ich möchte ein Tool, mit dem ich meine Ausgaben erfasse",
    "Ich brauche ein Werkzeug, um meine Aufgaben zu planen",
    "Erstelle mir ein Tool für meine Wochenplanung",
    "Ich möchte nicht nur ein Tool für meine Wochenplanung",
    "Ich möchte kein Tool für meine Wochenplanung. Erstelle mir stattdessen eine Fußball-App.",
    "Ich möchte kein Tool für meine Wochenplanung, aber erstelle mir stattdessen eine Fußball-App.",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), "create", request);
  }

  for (const request of [
    "Was ist ein Tool, mit dem ich Ausgaben erfasse?",
    "Ich möchte kein Tool, mit dem ich meine Ausgaben erfasse",
    "Ich möchte nicht, dass du ein Tool für meine Wochenplanung baust",
    "Ich möchte eine Liste mit Tools für die Wochenplanung",
    "Ich möchte wissen, ob du ein Tool für Ausgaben erstellen kannst",
    "Kannst du mir ein Tool empfehlen?",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), null, request);
  }
});

test("explicit personal value-recording wishes enter authoring without misclassifying questions, lists or negations", () => {
  for (const request of [
    "Ich möchte täglich Ausgaben festhalten",
    "Ich will meine Einnahmen regelmäßig notieren",
    "Ich möchte mein Gewicht tracken",
    "Ich möchte meine Ausgaben nicht nur erfassen, sondern täglich ergänzen",
    "I want to track my expenses",
    "I need to track my work hours",
    "I would like to track my weight",
    "I want to track my habits",
    "I want to record my expenses",
    "I want to log my expenses",
    "I want to know how to track my expenses, and I want to track my expenses",
    "I would like tips for tracking my expenses, and I want to track my expenses",
    "I want to track my expenses, not only my income",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), "create", request);
  }

  for (const request of [
    "Wie kann ich meine Ausgaben festhalten?",
    "Ich möchte wissen, wie ich meine Ausgaben erfasse",
    "Ich möchte nicht, dass du meine Ausgaben festhältst",
    "Ich möchte meine Ausgaben nicht festhalten",
    "How can I track my expenses?",
    "I want to know how to track my expenses",
    "I would like to know how to track my expenses",
    "I don't want to track my expenses",
    "I want to not track my expenses",
    "I would like not to track my expenses",
    "I want to choose not to track my expenses",
    "I want to never track my expenses",
    "I want to stop tracking my expenses",
    "I want to avoid tracking my expenses",
    "I want to stop logging my expenses",
    "I want to avoid logging my expenses",
    "I want suggestions for tracking my expenses",
    "I want some suggestions on how to track my expenses",
    "I want guidance on tracking my expenses",
    "I want strategies for tracking my expenses",
    "I want a list of ways to track my expenses",
    "I want a list of apps for tracking expenses",
    "I would like tips for tracking my expenses",
    "Erstelle eine Liste mit Kategorien, in denen ich Ausgaben erfasse",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), null, request);
  }
});

test("Haushaltsbuch- und Medikamentenplan-Wünsche werden sicher klassifiziert", () => {
  for (const request of [
    "Erstelle mir ein digitales Haushaltsbuch mit Einnahmen und Ausgaben",
    "Ich möchte einen Medikamentenplan, der mich an die Einnahme erinnert",
    "Ich brauche einen Medikamenten-Plan zur Einnahmeerinnerung",
    "Kannst du mir ein digitales Haushaltsbuch erstellen?",
    "Kannst du mir einen Medikamentenplan bauen?",
    "Erstelle keinen Medikamentenplan, sondern ein Haushaltsbuch",
    "Ich möchte meine Medikamentenpläne übersichtlich verwalten",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), "create", request);
  }

  for (const request of [
    "Ich möchte kein Haushaltsbuch",
    "Erstelle keine Haushaltsbücher",
    "Erstelle keinen Medikamentenplan",
    "Erstelle keine Medikamentenpläne",
    "Was ist ein Haushaltsbuch?",
    "Wie funktioniert ein Medikamentenplan?",
    "Kannst du mir erklären, wie ein Haushaltsbuch funktioniert?",
    "Erstelle eine Liste mit Haushaltsbuch-Ideen",
    "Erstelle eine Liste mit Medikamentenplan-Vorlagen",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), null, request);
  }

  assert.equal(classifyMarketplaceChatIntent("Ändere mein Haushaltsbuch", true), "edit-draft");
  assert.equal(classifyMarketplaceChatIntent("Ändere meinen Medikamentenplan", true), "edit-draft");
  assert.equal(classifyMarketplaceChatIntent("Replace my medication plan", true), "edit-draft");
  for (const request of [
    "Ändere diese App nicht",
    "Bitte bearbeite den Entwurf nicht",
    "Bitte nicht den Entwurf bearbeiten",
    "Don't change this app",
    "Do not edit this app",
    "Bitte ändere diese App nicht, danke",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request, true), null, request);
  }
  assert.equal(
    classifyMarketplaceChatIntent("Ändere diese App, nicht ihre Farbe", true),
    "edit-draft",
  );
  assert.equal(classifyMarketplaceChatIntent("Ändere diese App nicht", false), null);
});

test("first-person app-building questions stay informational while direct requests enter authoring", () => {
  for (const request of [
    "Kann ich eine App bauen?",
    "Kann ich eine App bauen",
    "Kann ich einen Habit-Tracker erstellen?",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), null, request);
  }

  for (const request of [
    "Kannst du mir eine App bauen?",
    "Kannst du mir einen Habit-Tracker erstellen?",
    "Kann ich eine App bauen und kannst du mir eine erstellen?",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), "create", request);
  }
});

test("general app-capability questions stay informational while direct personal creation requests and follow-ups enter authoring", () => {
  for (const request of [
    "Kannst du überhaupt Apps bauen?",
    "Kannst du Apps erstellen?",
    "Sag mir, ob du Apps bauen kannst.",
    "Erklär mir, ob du Apps erstellen kannst.",
    "Kannst du mir sagen, ob du überhaupt Apps bauen kannst?",
    "Kannst du mir sagen, ob du eine App bauen kannst?",
    "Kannst du mir erklären, wie du Apps baust?",
    "Kannst du mir eine App empfehlen?",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), null, request);
  }

  for (const request of [
    "Kannst du mir eine App bauen?",
    "Kannst du eine App bauen?",
    "Kannst du mir bitte eine App bauen?",
    "Kannst du mir sagen, ob du eine App erstellen kannst und erstelle mir bitte eine.",
    "Kannst du mir sagen, ob du eine App erstellen kannst und wenn ja, erstelle mir bitte eine.",
    "Kannst du mir sagen, ob du eine App erstellen kannst, erstelle mir bitte eine.",
    "Sag mir, ob du eine App erstellen kannst und erstelle mir bitte eine.",
    "Sag mir, ob du eine App erstellen kannst und wenn ja, erstelle mir bitte eine.",
    "Sag mir, ob du eine App erstellen kannst, erstelle mir bitte eine.",
    "Kannst du mir einen Habit-Tracker erstellen?",
    "Kannst du für mich eine App bauen?",
    "Kannst du eine App für mich bauen?",
    "Kannst du mir für meine Wochenplanung eine App erstellen?",
    "Kannst du Apps für mich erstellen?",
    "Kannst du meine App erstellen?",
    "Wie funktionieren Apps? Erstelle mir bitte eine App für meine Wochenplanung.",
    "Wie funktionieren Apps? Ich möchte eine App für meinen Trainingsplan.",
    "Wie funktionieren Apps? Erstelle eine Liste mit Apps für den Garten und danach eine App für meine Woche.",
    "Erstelle eine Liste mit Apps für den Garten und baue danach eine App für meine Wochenplanung.",
    "Erstelle eine Liste mit Apps für den Garten und baue mir danach eine App für meine Wochenplanung.",
    "Erstelle eine Liste mit Apps für den Garten; baue danach für mich eine App für meine Wochenplanung.",
    "Erstelle eine Liste mit Apps für den Garten; baue mir danach eine App für meine Wochenplanung.",
    "Erstelle eine Liste mit Apps für den Garten; danach baue für mich eine App für meine Wochenplanung.",
    "Erstelle eine Liste mit Apps für den Garten; danach baue mir eine App für meine Wochenplanung.",
    "Erstelle eine Liste mit Apps für den Garten, danach erstelle mir bitte eine App für meine Wochenplanung.",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), "create", request);
  }
});

test("ordinary list requests stay out of authoring without blocking explicit app or quiz requests", () => {
  for (const request of [
    "Erstelle eine Liste mit Spielen zum Thema Planeten",
    "Mach mir eine Liste mit Trainingstagebuch-Ideen",
    "Kannst du mir eine Liste mit Quiz-Ideen erstellen?",
    "Ich möchte eine Liste mit Habit-Tracker-Beispielen",
    "Erstelle eine Liste mit Apps für den Garten",
    "Wie funktionieren Apps? Erstelle eine Liste mit Apps für den Garten.",
    "Erstelle eine Liste mit Apps für den Garten und baue danach eine Liste mit Apps für die Wohnung.",
    "Erstelle eine Liste mit Apps für den Garten; baue danach für mich eine Liste mit Apps für die Wohnung.",
    "Erstelle eine Liste mit Apps für den Garten; danach baue für mich eine Liste mit Apps für die Wohnung.",
    "Kannst du mir sagen, ob du eine App erstellen kannst und wenn ja, erstelle mir bitte eine Liste mit Apps.",
    "Kannst du mir sagen, ob du eine App erstellen kannst und erstelle mir bitte eine Liste mit Apps.",
    "Erstelle eine Liste mit Apps für den Garten, danach baue eine Liste mit Apps für die Wohnung.",
    "Kannst du mir sagen, ob du eine App erstellen kannst und wenn ja, erstelle mir bitte eine To-do-Liste.",
    "Kannst du mir sagen, ob du eine App erstellen kannst und wenn ja, erstelle mir bitte eine Einkaufsliste.",
    "Sag mir, ob du Apps erstellen kannst und baue anschließend eine To-do-Liste.",
    "Sag mir, ob du eine App erstellen kannst und wenn ja, erstelle sie nicht.",
    "Sag mir, ob du eine App erstellen kannst, erstelle mir bitte keine.",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), null, request);
  }

  for (const request of [
    "Erstelle mir ein Quiz zum Thema Planeten",
    "Baue eine App mit einer Liste meiner Spiele",
    "Mach mir einen Tracker, der meine Spiele als Liste verwaltet",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), "create", request);
  }
});

test("interactive shopping-list wishes enter authoring but ordinary lists do not", () => {
  for (const request of [
    "Ich möchte eine Einkaufsliste, die ich abhaken kann",
    "Erstelle eine Einkaufsliste zum Abhaken",
    "Mach mir einen Einkaufszettel zum Abhaken",
    "Erstelle eine Einkaufsliste zum Abhaken und sag mir, ob ich keine Einkaufsliste brauche",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), "create", request);
  }

  for (const request of [
    "Erstelle eine Einkaufsliste",
    "Ich möchte eine Einkaufsliste",
    "Erstelle eine Liste mit Einkaufsartikeln",
    "Erstelle eine Liste zum Abhaken",
    "Ich möchte keine Einkaufsliste zum Abhaken",
    "Erstelle keine Einkaufsliste zum Abhaken",
    "Wie erstelle ich eine Einkaufsliste zum Abhaken?",
    "Erstelle eine Einkaufsliste und sag mir, ob Einkaufszettel zum Abhaken sinnvoll sind",
    "Erstelle eine Einkaufsliste. Und sag mir, ob Einkaufszettel zum Abhaken sinnvoll sind",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), null, request);
  }
});

test("explicitly interactive everyday checklists enter authoring while ordinary lists stay in chat", () => {
  for (const request of [
    "Erstelle mir eine To-do-Liste, die ich abhaken kann",
    "Baue mir eine Aufgabenliste, die ich abhaken kann",
    "Ich möchte eine Packliste zum Abhaken",
    "Erstelle einen Putzplan, den ich abhaken kann",
    "Mach mir eine Checkliste mit Kontrollkästchen für die Morgenroutine",
    "Erstelle Checklisten zum Abhaken",
    "Mach mir Putzlisten zum Abhaken",
    "Mach mir eine Putzroutine zum Abhaken",
    "Erstelle mir eine Putzroutine, die ich abhaken kann",
    "Baue mir eine Putz-Routine zum Abhaken",
    "Erstelle mir eine Liste mit Aufgaben zum Abhaken",
    "Erstelle einen Lernplan, den ich abhaken kann",
    "Mach mir einen Studienplan zum Abhaken",
    "Ich möchte eine Leseliste, die ich abhaken kann",
    "Erstelle einen Lernplan und eine Aufgabenliste zum Abhaken",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), "create", request);
  }

  for (const request of [
    "Erstelle mir eine Packliste",
    "Erstelle eine Checkliste für den Umzug",
    "Erstelle eine Liste mit Aufgaben",
    "Erstelle eine Liste zum Abhaken",
    "Erstelle eine Liste mit Einkaufsartikeln zum Abhaken",
    "Erstelle keine Liste mit Aufgaben zum Abhaken",
    "Ich möchte keine Liste mit Aufgaben, die ich abhaken kann",
    "Ich möchte keine Liste mit To-dos zum Abhaken",
    "Ich möchte keine Packliste zum Abhaken",
    "Erstelle keine Aufgabenliste zum Abhaken",
    "Erstelle keine Checklisten zum Abhaken",
    "Ich möchte keine Putzlisten zum Abhaken",
    "Erstelle eine Putzroutine",
    "Ich möchte eine Putzroutine",
    "Ich möchte keine Putzroutine zum Abhaken",
    "Erstelle eine Putzroutine, aber nicht zum Abhaken",
    "Erstelle eine Putzroutine, aber nicht mit Kontrollkästchen",
    "Erstelle eine Putzroutine, aber keine zum Abhaken",
    "Erstelle eine Packliste, aber nicht zum Abhaken",
    "Erstelle einen Lernplan",
    "Erstelle eine Leseliste",
    "Wie erstelle ich einen Lernplan zum Abhaken?",
    "Erstelle einen Lernplan und sag mir, ob Aufgabenlisten zum Abhaken sinnvoll sind",
    "Erstelle einen Lernplan. Und sag mir, ob Aufgabenlisten zum Abhaken sinnvoll sind",
    "Ich möchte keinen Studienplan zum Abhaken",
    "Erstelle einen Lernplan, aber nicht zum Abhaken",
    "Wie erstelle ich eine Putzroutine zum Abhaken?",
    "Wie erstelle ich eine Packliste zum Abhaken?",
    "Kannst du mir erklären, wie eine Checkliste funktioniert?",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), null, request);
  }
});

test("information, negations, existing apps and requested source stay out of authoring", () => {
  for (const request of [
    "Kennst du eine App wie FotMob?",
    "Welche App ist wie FotMob?",
    "Die App wie FotMob gefällt mir",
    "Ich möchte keine Fußballapp",
    "Ich möchte keine App, sondern eine Liste mit Habit-Tracker-Ideen",
    "Ich möchte Tipps für einen Habit-Tracker",
    "Ich möchte Beispiele für einen Habit-Tracker",
    "Ich möchte mehr über einen Habit-Tracker wissen",
    "I wish there were a habit tracker",
    "I wish I knew whether a habit tracker exists",
    "I wish I had known whether a habit tracker exists",
    "I wish I had a better understanding of habit trackers",
    "Ich wünschte, es gäbe einen Gewohnheitstracker",
    "Ich wünschte, ich hätte gewusst, ob es einen Gewohnheitstracker gibt",
    "Ich möchte keinen Trainings-Tracker",
    "Ich möchte keinen Habit-Tracker",
    "Könnte ich einen Habit-Tracker gebrauchen?",
    "Ich könnte keinen Habit-Tracker gebrauchen.",
    "Wenn ich einen Habit-Tracker gebrauchen könnte, würde ich dich fragen.",
    "Ich könnte ein Kochbuch gebrauchen.",
    "Ich könnte ein Rezeptbuch gebrauchen.",
    "Ich könnte ein Tagebuch gebrauchen.",
    "Ich könnte einen Wochenplaner gebrauchen.",
    "Ich könnte einen Papierplaner gebrauchen.",
    "Kennst du ein Trainingstagebuch?",
    "Kennst du ein Lesetagebuch?",
    "Wie funktioniert ein Trainingsjournal?",
    "Wie funktioniert ein Budget-Planer?",
    "Ich möchte kein Rezeptbuch",
    "Ich möchte kein Kochbuch",
    "Ich möchte nicht, dass du ein Rezeptbuch erstellst",
    "Ich möchte nicht, dass du mir ein Kochbuch machst",
    "Ich möchte nicht unbedingt einen Budget-Planer",
    "Mach mir nicht noch einen Habit-Tracker",
    "Ich möchte nicht, dass du ein Rezeptbuch erstellst, aber mein Habit-Tracker funktioniert",
    "Ich möchte nicht, dass du ein Rezeptbuch erstellst, aber wie funktioniert ein Habit-Tracker?",
    "Wie funktioniert ein Kochbuch?",
    "Erstelle eine Liste mit Rezepten",
    "Erstelle eine Rezeptsammlung",
    "Ich möchte wissen, wie ich einen Habit-Tracker erstelle",
    "Kannst du mir erklären, wie ein Budget-Planer funktioniert?",
    "Erstelle eine Trainingsliste",
    "Ich möchte WhatsApp öffnen",
    "Erkläre mir eine Fußball-App",
    "Zeige mir das JSON-Manifest der App",
    "Erstelle JSON für die App",
  ])
    assert.equal(classifyMarketplaceChatIntent(request), null, request);
  assert.equal(classifyMarketplaceChatIntent("Mach den Button kürzer", true), "edit-draft");
  assert.equal(
    classifyMarketplaceChatIntent("Bitte den Trainings-Tracker kürzer machen", true),
    "edit-draft",
  );
  assert.equal(classifyMarketplaceChatIntent("Ändere meine App Trainingsstart"), "edit-published");
});

test("ordinary valid manifest answers become validated read-only presentations", () => {
  for (const raw of [
    JSON.stringify(manifest),
    `\`\`\`json\n${JSON.stringify(manifest)}\n\`\`\``,
    JSON.stringify(JSON.stringify(manifest)),
    `Hier ist die Vorschau:\n${JSON.stringify({ manifest })}`,
  ]) {
    const result = presentMiraMarketplaceReply(raw, "Fußball App wie FotMob");
    assert.deepEqual(result.manifest, validateMarketplaceAuthoredManifest(manifest));
    assert.match(result.reply, /Lokale Vorschau/);
    assert.match(result.reply, /Nicht veröffentlicht/);
    assert.match(result.reply, /nur diese geprüften Alo-Aktionen/);
    assert.match(result.reply, /Externe Live-Datenquellen und nicht registrierte Aktionen/);
    assert.doesNotMatch(result.reply, /schemaVersion|actionId|blocks/);
  }
});

test("the observed unsupported alo_app/screens response never becomes ordinary visible JSON", () => {
  for (const raw of [
    inventedFootballApp,
    `\`\`\`json\n${inventedFootballApp}\n\`\`\``,
    JSON.stringify(inventedFootballApp),
  ]) {
    const result = presentMiraMarketplaceReply(raw, "Fußball App wie FotMob");
    assert.equal(result.manifest, undefined);
    assert.match(result.reply, /nicht unterstütztes Format/);
    assert.match(result.reply, /keine App gespeichert oder veröffentlicht/);
    assert.doesNotMatch(result.reply, /alo_app|screens|bundesliga_live/);
  }
});

test("unknown fields, executable content and truncated app payloads remain rejected", () => {
  for (const raw of [
    JSON.stringify({ ...manifest, screens: [] }),
    JSON.stringify({ ...manifest, blocks: [{ type: "html", text: "<script>bad()</script>" }] }),
    JSON.stringify({ ...manifest, icon: "https://invalid.test/logo.svg" }),
    '{"alo_app": {"manifest":',
    '{"schemaVersion": 1, "blocks": [',
  ]) {
    assert.equal(presentMiraMarketplaceReply(raw, "Erstelle eine App").manifest, undefined);
    assert.match(
      presentMiraMarketplaceReply(raw, "Erstelle eine App").reply,
      /nicht unterstütztes Format/,
    );
  }
});

test("explicit JSON/code survives while app function requests and no-code requests do not opt in", () => {
  for (const request of [
    "Zeige mir das JSON-Manifest der App",
    "Gib mir den Code der App",
    "Schreib mir den TypeScript-Code",
  ]) {
    assert.equal(isExplicitMiraCodeRequest(request), true, request);
    assert.deepEqual(presentMiraMarketplaceReply(inventedFootballApp, request), {
      reply: inventedFootballApp,
    });
  }
  for (const request of [
    "Erstelle eine App mit einer Funktion für Planung",
    "Zeige die App ohne Code",
    "Ich möchte keine JSON-Ausgabe",
  ]) {
    assert.equal(isExplicitMiraCodeRequest(request), false, request);
  }
  for (const text of [
    "Hier sind drei Ideen.",
    'Die Bezeichnung "alo_app" ist ein Formatname.',
    '{"reply":"Hallo","visual":{"schemaVersion":1}}',
  ]) {
    assert.deepEqual(presentMiraMarketplaceReply(text, "Erkläre mir das"), { reply: text });
  }
});

test("both layouts and answer actions consume presented text, not raw app artifacts", () => {
  assert.equal((page.match(/displayMessages\.map\(\(m, i\)/g) ?? []).length, 2);
  assert.equal(
    (page.match(/<MarketplaceManifestView manifest=\{m\.marketplaceManifest\} preview \/>/g) ?? [])
      .length,
    2,
  );
  assert.match(page, /content: presentation\.reply/);
  assert.match(
    page,
    /buildMiraMarketplaceAppCreationReply\(\s*manifest,\s*attachments\.length > 0,?\s*\)/,
  );
  assert.doesNotMatch(
    page,
    /eigene Formulare, Speicherung oder Live-Daten sind darin nicht enthalten/,
  );
  assert.match(page, /return assistantPresentation\.reply/);
  assert.match(page, /onSpeak=\{\(\) => speakMiraMessage\(i, m\.content\)\}/);
  assert.match(page, /copyStatus=\{copyStatusFor\(m\)\}/);
  assert.match(page, /onCopy=\{\(\) => void copyAnswer\(m\)\}/);
  assert.doesNotMatch(page, /\{messages\.map\(\(m, i\)/);
});

test("authoring progress follows the actual one-request flow without fake delays or exposed provider errors", () => {
  assert.equal((page.match(/label=\{marketplaceProgress \?\? undefined\}/g) ?? []).length, 2);
  assert.match(page, /App-Erstellung wird vorbereitet/);
  assert.match(page, /Mira erstellt den App-Entwurf/);
  assert.match(page, /App-Entwurf wird geprüft/);
  const flow = page.slice(page.indexOf("if (marketplaceIntent)"), page.indexOf("// Non-admins"));
  assert.equal((flow.match(/await generateMarketplaceManifestDraft\(/g) ?? []).length, 1);
  assert.doesNotMatch(flow, /setTimeout|setInterval|error\.message/);
  assert.match(flow, /restoreMiraComposerTextAfterFailure/);
});

test("one explicit request gets exact schema guidance and honest capability limits with no retry", async () => {
  const provider = DEFAULT_PROVIDERS.find((entry) => entry.id === "lovable");
  assert.ok(provider);
  const request = buildMarketplaceMiraRequest("Fußball App wie FotMob", provider);
  assert.equal(request.data.messages.length, 1);
  assert.equal(request.data.generationMode, "marketplace-authoring");
  assert.equal("systemExtra" in request.data, false);
  const systemInstructions = buildMarketplaceMiraSystemInstructions();
  assert.match(
    systemInstructions,
    /Kein alo_app-Wrapper, metadata, screens, components oder data_source/,
  );
  assert.match(systemInstructions, /keine Fußball-Ergebnisse oder Sportligen/);
  assert.match(systemInstructions, /statischer Inhalt ist nicht live/);
  assert.match(systemInstructions, /keine Übernahme fremder Marken/);
  assert.equal("attachments" in request.data, false);
  assert.match(
    systemInstructions,
    /ausdrücklich eine interaktive To-do-, Aufgaben-, Pack-, Haushalts- oder andere Checkliste verlangt/,
  );
  assert.match(
    systemInstructions,
    /schemaVersion 3 mit checklist-Blöcken statt einer statischen list/,
  );
  assert.match(systemInstructions, /Abhakstand lokal auf diesem Gerät bleibt/);
  assert.match(
    systemInstructions,
    /Abhaken vorgegebener Punkte eines v3-checklist-Blocks zählt nicht als persönlicher Eintrag/,
  );
  assert.match(
    systemInstructions,
    /v4 nur, wenn ein festes Eingabeprotokoll für selbst eingegebene persönliche Werte/,
  );
  let calls = 0;
  await assert.rejects(
    generateMarketplaceManifestDraft("Fußball App wie FotMob", provider, async () => {
      calls += 1;
      return { reply: inventedFootballApp, provider: "lovable", model: "test", task: "general" };
    }),
  );
  assert.equal(calls, 1);
});
