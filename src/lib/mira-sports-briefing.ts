/** Baut den streng begrenzten Kontext fuer Mira-Fazits auf der Alo Sports-Seite. */

export const MIRA_SPORTS_BRIEFING_SYSTEM = [
  "Du erstellst ein kurzes Sport-Fazit für die Alo Sports-Seite.",
  "Verwende ausschließlich die Zahlen und Fakten aus dem bereitgestellten Kontext; erfinde keine Spiele, Ergebnisse, Tabellenplätze oder Spieler.",
  "Keine Wett-Tipps, keine Wettempfehlungen, keine Quoten, keine medizinischen Ratschläge.",
  "Fasse den aktuellen Tabellenstand und die letzten beziehungsweise nächsten Spiele zusammen, wenn sie im Kontext stehen.",
  "Die Daten kommen von OpenLigaDB oder TheSportsDB und können unvollständig sein; sage das kurz, wenn etwas fehlt.",
  "Antworte ausschließlich mit dem Fazit-Text: keine Einleitung, keine Anführungszeichen um den gesamten Text, keine Codeblöcke, kein JSON, keine Karten.",
  "Das Fazit ist höchstens 900 Zeichen lang, sachlich und freundlich.",
  "Ist keine sinnvolle Aussage möglich, antworte mit genau: KEIN_FAZIT",
].join(" ");

export type SportsBriefingTableRow = {
  position: number;
  name: string;
  matches: number;
  won: number;
  draw: number;
  lost: number;
  goals: number;
  opponentGoals: number;
  points: number;
};

export type SportsBriefingMatch = {
  home: string;
  away: string;
  kickOffUtc: string | null;
  finished: boolean;
  homeGoals: number | null;
  awayGoals: number | null;
};

export type SportsBriefingInput = {
  leagueName: string;
  table: readonly SportsBriefingTableRow[];
  matches: readonly SportsBriefingMatch[];
};

const MAX_TABLE_ROWS = 10;
const MAX_MATCHES_PER_GROUP = 5;
const MAX_CONTEXT_CHARS = 2500;

function stripControlChars(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    const isControl =
      (code >= 0 && code <= 9) ||
      (code >= 11 && code <= 31) ||
      code === 127;
    out += isControl ? " " : ch;
  }
  return out;
}

function cleanLine(value: unknown): string {
  if (typeof value !== "string") return "";
  return stripControlChars(value.replace(/[<>]/g, "")).trim();
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function tableLine(row: SportsBriefingTableRow): string {
  const name = cleanLine(row.name) || "Unbekannt";
  return (
    num(row.position) +
    ". " +
    name +
    " - " +
    num(row.matches) +
    " Spiele, " +
    num(row.won) +
    "/" +
    num(row.draw) +
    "/" +
    num(row.lost) +
    " (Siege/Unentschieden/Niederlagen), " +
    num(row.goals) +
    ":" +
    num(row.opponentGoals) +
    " Tore, " +
    num(row.points) +
    " Punkte"
  );
}

function matchLine(match: SportsBriefingMatch): string {
  const home = cleanLine(match.home) || "Unbekannt";
  const away = cleanLine(match.away) || "Unbekannt";
  const when = cleanLine(match.kickOffUtc) || "ohne Datum";
  if (match.finished) {
    return (
      "Ergebnis: " +
      home +
      " - " +
      away +
      " " +
      num(match.homeGoals) +
      ":" +
      num(match.awayGoals) +
      " (" +
      when +
      ")"
    );
  }
  return "Ansetzung: " + home + " - " + away + " am " + when;
}

/** Baut den Kontext-Block; null, wenn weder Tabelle noch Spiele vorliegen. */
export function buildSportsBriefingContext(input: SportsBriefingInput): string | null {
  const league = cleanLine(input.leagueName) || "Liga";
  const lines: string[] = ["Liga: " + league];
  let chars = lines[0].length;
  let hasData = false;

  const rows = (Array.isArray(input.table) ? input.table : []).filter(
    (row) => !!row && typeof row === "object",
  );
  if (rows.length) {
    hasData = true;
    lines.push("Tabelle (Platz 1 bis " + Math.min(rows.length, MAX_TABLE_ROWS) + "):");
    for (const row of rows.slice(0, MAX_TABLE_ROWS)) {
      const line = tableLine(row);
      if (chars + line.length > MAX_CONTEXT_CHARS) break;
      lines.push(line);
      chars += line.length;
    }
  }

  const matches = (Array.isArray(input.matches) ? input.matches : []).filter(
    (match) => !!match && typeof match === "object",
  );
  const finished = matches
    .filter((match) => !!match.finished)
    .sort((a, b) => String(b.kickOffUtc ?? "").localeCompare(String(a.kickOffUtc ?? "")))
    .slice(0, MAX_MATCHES_PER_GROUP);
  const upcoming = matches
    .filter((match) => !match.finished)
    .sort((a, b) => String(a.kickOffUtc ?? "").localeCompare(String(b.kickOffUtc ?? "")))
    .slice(0, MAX_MATCHES_PER_GROUP);
  if (finished.length) {
    hasData = true;
    lines.push("Letzte Ergebnisse (neueste zuerst):");
    for (const match of finished) {
      const line = matchLine(match);
      if (chars + line.length > MAX_CONTEXT_CHARS) break;
      lines.push(line);
      chars += line.length;
    }
  }
  if (upcoming.length) {
    hasData = true;
    lines.push("Naechste Ansetzungen:");
    for (const match of upcoming) {
      const line = matchLine(match);
      if (chars + line.length > MAX_CONTEXT_CHARS) break;
      lines.push(line);
      chars += line.length;
    }
  }

  return hasData ? lines.join("\n") : null;
}

export function buildSportsBriefingPrompt(leagueName: unknown, context: string): string {
  const league = cleanLine(leagueName) || "Liga";
  return (
    'Erstelle ein kurzes Sport-Fazit für die Alo Sports-Seite zur Liga "' +
    league +
    '".\n' +
    "Kontext (echte Daten von OpenLigaDB/TheSportsDB):\n" +
    context +
    "\n\nAntworte ausschließlich mit dem Fazit-Text."
  );
}

/** Entfernt Codezäune und umschließende Anführungszeichen; null, wenn nichts Verwertbares bleibt. */
export function cleanSportsBriefingText(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let text = raw.trim();
  text = text
    .replace(/^```(?:[a-zA-Z]*)\n?/, "")
    .replace(/\n?```$/, "")
    .trim();
  if (/^KEIN_FAZIT$/i.test(text)) return null;
  if (
    text.length >= 2 &&
    ((text.startsWith('"') && text.endsWith('"')) ||
      (text.startsWith("'") && text.endsWith("'")))
  ) {
    text = text.slice(1, -1).trim();
  }
  if (!text || text.length > 2000) return null;
  return text;
}