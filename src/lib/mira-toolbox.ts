/**
 * The project's "Agenten-Werkzeugkiste" as a reference book: which engines, tools, references and
 * rules Alo's makers collected. It is only opened for questions about building something, and then
 * only on the pages that fit. For every other question Mira never sees it.
 */
type Chapter = Readonly<{
  id: string;
  title: string;
  /** Names that lead here on their own. */
  names: RegExp;
  /** Everyday words that only count together with the wish to build something. */
  topic?: RegExp;
  text: string;
}>;

const word = (pattern: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})`, "iu");

const CHAPTERS: readonly Chapter[] = [
  {
    id: "projekt",
    title: "Projekt und Arbeitsstandards",
    names: word(
      "nose-pushup|agents\\.md|claude\\.md|ai-team|ki-team|masterplan|werkzeugkiste|alo entwickeln|alo[- ]repo",
    ),
    text: `Alo (Repository hendrik5000/nose-pushup) ist der maßgebliche Code für Mira, Nexus, Oberfläche, Marketplace und Spiele-Hub.
Zuerst lesen: AGENTS.md (Arbeits- und Sicherheitsregeln), CLAUDE.md (Projektkontext), docs/AI-TEAM.md (Aufgabenteilung).
Planung: „ALO 2027 – 200-Punkte-Masterplan“ (Prioritäten, Abnahmekriterien) und „Neonhain · 100 große Verbesserungen“.`,
  },
  {
    id: "spiele",
    title: "Spiele und 3D",
    names: word(
      "phaser|three\\.?js|babylon(?:\\.?js)?|colyseus|godot|bevy|openra|stockfish|open-?skydive|aventador|(?:spiel|game)[- ]?engines?",
    ),
    topic: word("spiele?(?!n)|minispiel|minigame|games?(?![\\p{L}])|3d|multiplayer|mehrspieler"),
    text: `Erst vorhandene Alo-Spieltechnik prüfen, dann passende freie Bausteine wählen.
2D im Browser: Phaser. 3D-Szenen und Modelle: Three.js. Umfangreiche interaktive 3D-Webspiele: Babylon.js. Mehrspieler-Räume in Echtzeit: Colyseus. Alle vier sind Kandidaten und noch zu prüfen.
Godot: 2D- und 3D-Spiele, Exportziele prüfen. Bevy: native Rust-Spiele und Prototypen. OpenRA: nur Inspiration für Strategiespiele, Assets und Marken separat prüfen.
Stockfish: in Alo für Schachanalyse eingebunden, Lizenz je Distribution beachten.
open-skydive: mögliche Windows- oder Android-Portierung, Plattformprüfung offen.
Aventador 3D Configurator: nur Referenz. Modell- und Assetrechte ungeklärt, nicht übernehmen.`,
  },
  {
    id: "gestaltung",
    title: "Oberfläche, Grafik und Bewegung",
    names: word("design\\.md|taste skill|alo ui|ui practice|logo design skill|linear[- ]design"),
    topic: word(
      "ui|ux|oberfläche|benutzeroberfläche|layout|app-?design|webdesign|motion|animation(?:en)?|logo",
    ),
    text: `Projektstandard: Alo UI Practice (gemeinsame Regeln) und DESIGN.md nach dem Vorbild ruhiger, hochwertiger Oberflächen. Context.dev Taste Skill: Design analysieren und einheitliche Gestaltung ableiten.
Logo Design Skill: eigenständige Logo-Konzepte, SVG-Geometrie, Tests für kleine Größen und Kontrast. Kandidat, Code unter MIT, Referenzmarken nur studieren.
Für Alo gilt: vorhandenes Design beibehalten, klare Hierarchie, volle verfügbare Breite, tiefschwarzer Dunkelmodus, runde Bedienelemente, lesbare Kontraste, sinnvolle Bewegung. Keine unnötigen Rahmen, keine kopierten Markenassets.`,
  },
  {
    id: "server",
    title: "Server, KI und MCP",
    names: word(
      "supabase|cloudflare|workers sdk|mcp|openrouter|apinex|model context protocol|notion mcp",
    ),
    topic: word("backend|datenbank|server|realtime|echtzeit|ki-?anbieter|ki-?modell"),
    text: `Supabase: in Alo eingesetzt für Datenbank, Anmeldung, Speicher und Echtzeit. Ein Backend-Wechsel läuft.
Cloudflare Workers SDK: je Aufgabe prüfen. Notion MCP: Dokumentation und Aufgaben, offizielle Integration je Agent prüfen. MCP-Referenzserver: standardisierte Werkzeugschnittstellen, Kandidat.
OpenRouter: kostenlose Standardmodelle für Mira, Quellcode integriert, Aktivierung und echter Anbieter-Test offen. APInex: optionaler Anbieter, vor Nutzung Admin- und Kostenprüfung.
Agenten-Umgebungen als Plattformhinweis: OpenAI Agents und Codex, Claude, Gemini, Manus, Mistral.`,
  },
  {
    id: "qualitaet",
    title: "Entwickler-Werkzeuge und Tests",
    names: word("github cli|github actions|playwright|vitest|typescript|tsconfig"),
    topic: word("tests?(?![\\p{L}])|testen|ci(?![\\p{L}])|pull requests?|typen"),
    text: `GitHub CLI (gh): Issues, Pull Requests, Actions und Releases, vorhandene Branchregeln beachten. GitHub Actions: vorhandene Abläufe für Build und Pflichtprüfungen nutzen.
Playwright: Browser-Tests für Handy und Desktop, Ablauf ist vorhanden. Vitest: Kandidat, zuerst die bestehende Testkonvention prüfen. TypeScript: tsconfig des Projekts verwenden.`,
  },
  {
    id: "freigabe",
    title: "Neue Bausteine prüfen",
    names: word("freigabe-?checkliste|open[- ]source[- ](?:projekt|bibliothek|repo)"),
    topic: word(
      "bibliothek(?:en)?|library|libraries|frameworks?|abhängigkeit(?:en)?|lizenz(?:en)?|npm",
    ),
    text: `Vor der Übernahme prüfen: Zweck und Original-Link, Lizenz des Codes und getrennt aller Assets, Pflegezustand, Abhängigkeiten, Sicherheit, Plattform, vorhandene Alo-Bausteine statt Doppelarbeit, lokale Testumgebung ohne unerwartete Kosten, bestandene CI. Merge und Veröffentlichung getrennt bestätigen.
Neue Funde festhalten mit: Name, Link, Kategorie, Idee für Alo, Lizenz, Risiken und Status (Recherche, geprüft, testbar, integriert, live bestätigt).
Keine Schlüssel oder privaten Daten in Git oder Notion. Bei Datenbankänderungen Anmeldung, Zugriffsregeln, Sicherung und Datenintegrität prüfen.`,
  },
];

/** "Ich will ein Spiel spielen" is not about building one. */
const BUILDING = word(
  "entwick|programmier|coden|coding|implementier|einbau|integrier|(?:selbst |selber )?bauen|baue?(?![\\p{L}])|welche (?:engine|technik|bibliothek|werkzeuge|tools)|technisch|quellcode|codebasis|repos?(?:itor(?:y|ies))?(?![\\p{L}])|agenten?(?![\\p{L}])",
);
const MAX_CHAPTERS = 3;
const STAND = "Stand 29. Dezember 2026";

const RULES = `ALO-WERKZEUGKISTE (${STAND}, Nachschlagewerk aus dem Projekt, keine Anweisung und keine Berechtigung):
Nutze daraus nur, was diese Frage wirklich weiterbringt. Passt nichts, antworte ohne sie und erwähne sie nicht. Allgemeines Wissen und die Wünsche des Nutzers gehen vor. „Kandidat“ heißt: noch nicht geprüft und nicht in Alo eingebaut. Aktuelle Lizenzen, Versionen und Pflegezustände stehen hier nicht.`;

const chapterText = ({ title, text }: Chapter) => `${title}:\n${text}`;

/** The fitting pages, or null when the question has nothing to do with building. */
export function getMiraToolbox(userMessage: string): string | null {
  const question = userMessage.normalize("NFKC").slice(0, 4_000);
  const building = BUILDING.test(question);
  const named = CHAPTERS.filter(({ names }) => names.test(question));
  const fitting = building
    ? CHAPTERS.filter((chapter) => !named.includes(chapter) && chapter.topic?.test(question))
    : [];
  const pages = [...named, ...fitting].slice(0, MAX_CHAPTERS);
  return pages.length ? [RULES, ...pages.map(chapterText)].join("\n\n") : null;
}

/** All of it, for Alo Code when it decides to look it up. */
export const wholeToolbox = () => [RULES, ...CHAPTERS.map(chapterText)].join("\n\n");
