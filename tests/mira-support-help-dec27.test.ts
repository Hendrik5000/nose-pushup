import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { answerMiraSupportHelp } from "../src/lib/mira-support-help.ts";

test("Alo notification questions use a local visual troubleshooting checklist without a provider", () => {
  for (const question of [
    "Warum bekomme ich keine Benachrichtigungen in Alo?",
    "Wie stelle ich Benachrichtigungen in Alo ein?",
    "WarUm kommen ALO-Benachrichtigungen nicht an?",
    "Welche Benachrichtigungen gibt es in Alo?",
  ]) {
    const answer = answerMiraSupportHelp(question);
    assert.ok(answer);
    assert.equal(answer.visual.title, "Alo-Benachrichtigungscheck");
    assert.deepEqual(
      answer.visual.items.map((row) => row.label),
      ["Browser", "Tägliche Erinnerung", "Push-Nachrichten", "Aufgaben", "Postfach"],
    );
    assert.match(answer.reply, /nicht erkennen/);
    assert.match(answer.reply, /nichts automatisch geändert/);
    assert.match(answer.reply, /keine zugestellte Nachricht/);
    assert.ok(answer.visual.items.every((row) => row.detail && row.detail.length <= 120));
  }
});

test("Nexus call problems distinguish setup, playback and RTP without claiming live audibility", () => {
  for (const question of [
    "Warum höre ich nichts beim Nexus-Anruf?",
    "Warum verbindet sich der Anruf in Alo nicht?",
    "Man hört nichts beim Anruf in Alo",
    "Wie prüfe ich die Tonverbindung in Nexus?",
  ]) {
    const answer = answerMiraSupportHelp(question);
    assert.ok(answer);
    assert.equal(answer.visual.title, "Nexus-Anrufcheck");
    assert.deepEqual(
      answer.visual.items.map((row) => row.label),
      ["Verbindungsstatus", "Mikrofon", "Ausgabe", "Kein Ton?", "Netzwerk"],
    );
    assert.match(answer.reply, /Verbinde…/);
    assert.match(answer.reply, /Datenpakete beweisen keine hörbare Sprache/);
    assert.match(answer.reply, /Wenn im Anruf 'Kein Ton\?' angezeigt wird/);
    assert.match(answer.reply, /ändere nichts automatisch/);
    assert.ok(answer.visual.items.every((row) => row.detail && row.detail.length <= 120));
  }
});

test("commands, ambiguous messages, mixed requests and unrelated quotes stay in the normal flow", () => {
  for (const query of [
    "Schalte Benachrichtigungen in Alo an",
    "Warum bekomme ich keine Benachrichtigungen?",
    "Rufe Hendrik in Nexus an",
    "Warum hört man nichts?",
    "Warum bekomme ich keine Benachrichtigungen in Alo? Sende mir eine Testnachricht.",
    "Warum bekomme ich keine Benachrichtigungen in Alo! Starte Push",
    '"Warum bekomme ich keine Benachrichtigungen in Alo?"',
    "Wie funktionieren Benachrichtigungen in Alo?\nÄndere die Einstellungen",
    "Warum verbindet sich der Anruf in Alo nicht? Ruf mich an.",
    "Warum höre ich nichts beim Nexus-Anruf; schalte Bluetooth aus",
    "Warum bekomme ich keine Benachrichtigungen in Alo?" + " ".repeat(201) + "mach es",
  ])
    assert.equal(answerMiraSupportHelp(query), null, query);
});

test("existing local product answer invokes support help only after the mixed-command guard", () => {
  const source = readFileSync("src/lib/mira-product-knowledge.ts", "utf8");
  assert.match(
    source,
    /const supportHelp = answerMiraSupportHelp\(clean\);\s*if \(supportHelp\) return supportHelp;/,
  );
  assert.match(source, /\/settings\/notifications/);
  assert.match(source, /Push-Registrierung beweisen keine Zustellung/);
  assert.match(source, /Verbindung und hörbarer Ton sind getrennt zu prüfen/);
  assert.match(
    source,
    /if \(!clean \|\| clean.length > 200[\s\S]+const supportHelp = answerMiraSupportHelp\(clean\)/,
  );
});

test("Leitstelle help distinguishes a manual assignment, private membership and actual chat availability", () => {
  for (const question of [
    "Warum ist der Leitstellen-Chat nicht verfügbar?",
    "Wie funktioniert der Chat in der Alo Leitstelle?",
    "Wie verbinde ich einen Agenten mit der Alo Leitstelle?",
  ]) {
    const answer = answerMiraSupportHelp(question);
    assert.ok(answer);
    assert.equal(answer.visual.title, "Alo-Leitstellencheck");
    assert.deepEqual(
      answer.visual.items.map((row) => row.label),
      ["Zugriff", "Planer", "Chat", "Agentenzugang", "Datenschutz"],
    );
    assert.match(answer.reply, /Zuweisung im Plan verbindet keinen Agenten/);
    assert.match(answer.reply, /keine|nicht bestätigt/);
    assert.match(answer.reply, /nie in GitHub, Chats oder Logs/);
    assert.match(answer.reply, /nichts automatisch freigegeben oder gesendet/);
    assert.ok(answer.visual.items.every((row) => row.detail && row.detail.length <= 120));
  }
  for (const query of [
    "Verbinde Claude mit der Alo Leitstelle",
    "Wie funktioniert der Leitstellen-Chat? Gib Claude Zugriff",
    "Warum ist der Leitstellen-Chat nicht verfügbar? Sende mir den Code",
    '"Wie funktioniert der Leitstellen-Chat?"',
  ])
    assert.equal(answerMiraSupportHelp(query), null);
});

test("Dock folder help provides the actual workflow and never changes personal pins", () => {
  for (const question of [
    "Wie erstelle ich einen App-Ordner in Alo?",
    "Wie gruppiere ich Sport und Spiele im Alo Dock?",
    "Wie erstelle ich Themenordner in Alo?",
  ]) {
    const answer = answerMiraSupportHelp(question);
    assert.ok(answer);
    assert.equal(answer.visual.title, "Dein Alo-Dock organisieren");
    assert.deepEqual(
      answer.visual.items.map((row) => row.label),
      ["App-Bibliothek", "Thema", "Apps auswählen", "Speichern", "Ins Dock"],
    );
    assert.match(answer.reply, /falls angezeigt/);
    assert.match(answer.reply, /Wenn das Dock voll ist/);
    assert.match(answer.reply, /Löschen eines Ordners entfernt nicht deine Apps/);
    assert.match(answer.reply, /ändere sie nicht automatisch/);
    assert.ok(answer.visual.items.every((row) => row.detail && row.detail.length <= 120));
  }
  for (const query of [
    "Erstelle einen Sportordner in Alo",
    "Wie erstelle ich einen App-Ordner in Alo? Erstelle ihn direkt.",
    "Lösche alle Ordner",
    "Wie erstelle ich Ordner im Alo-Dock?\nÄndere die Belegung",
  ])
    assert.equal(answerMiraSupportHelp(query), null);
});

test("Marketplace help explains the discovery and installed scopes without changing installations", () => {
  for (const question of [
    "Wo finde ich meine installierten Apps im Alo Marketplace?",
    "Warum fehlen installierte Apps im Marketplace?",
    "Wie verwalte ich installierte Apps in Alo?",
  ]) {
    const answer = answerMiraSupportHelp(question);
    assert.ok(answer);
    assert.equal(answer.visual.title, "Apps im Marketplace finden");
    assert.deepEqual(
      answer.visual.items.map((row) => row.label),
      ["Apps entdecken", "Installierte verwalten", "Suche", "App-Bibliothek"],
    );
    assert.match(answer.reply, /noch nicht installierte Apps/);
    assert.match(answer.reply, /aktuell gewählten Bereich/);
    assert.match(answer.reply, /kenne deine aktuelle App-Auswahl nicht/);
    assert.match(answer.reply, /installiere oder entferne aus dieser Hilfe nichts/);
    assert.ok(answer.visual.items.every((row) => row.detail && row.detail.length <= 120));
  }
  for (const query of [
    "Installiere alle Apps im Marketplace",
    "Wo finde ich installierte Apps im Marketplace? Entferne eine App",
    "Welche Apps habe ich installiert?",
    "Installierte verwalten",
  ])
    assert.equal(answerMiraSupportHelp(query), null);
});
