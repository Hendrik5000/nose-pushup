const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
module.exports = function checkNativeAppSettings({ load, theme, width }) {
  const { NativeAppSettingsResults, nativeAppSettingsResults } = load("./NativeAppSettingsResults");
  const { filterAppSettingsSearch } = load("./app-settings");
  const { NativeSettingsSearchField } = load("./NativeSettingsSearchField");
  assert.equal(
    fs.readFileSync(path.join(__dirname, "app-settings.ts"), "utf8"),
    fs.readFileSync(path.join(__dirname, "../src/lib/app-settings.ts"), "utf8"),
  );
  for (const [query, expected] of [
    ["Gemini API", ["mira"]],
    ["Modell", ["mira"]],
    ["Smartwatch", ["health"]],
    ["Schritte", ["health"]],
    ["Weckton", ["alarm"]],
    ["Grafik Steuerung", ["games"]],
    ["Sprache Datenfreigaben", ["mira"]],
    ["", []],
    ["privater-key-wert-123", []],
    ["x".repeat(201), []],
  ]) {
    assert.deepEqual(filterAppSettingsSearch(query), expected);
    assert.deepEqual(
      nativeAppSettingsResults(query).map((entry) => entry.id),
      expected,
    );
  }
  assert.deepEqual(
    nativeAppSettingsResults("", true).map((entry) => entry.id),
    ["mira", "health", "alarm", "games"],
  );
  function button(node, label) {
    if (Array.isArray(node)) {
      for (const child of node) {
        const match = button(child, label);
        if (match) return match;
      }
    } else if (node && typeof node === "object") {
      if (node.props?.accessibilityLabel === label) return node;
      return button(node.children?.length ? node.children : node.props?.children, label);
    }
    return null;
  }
  for (const light of [false, true]) {
    theme(light);
    for (const w of [320, 390, 768]) {
      width(w);
      const queries = [];
      const blank = NativeSettingsSearchField({ query: "", filter: (v) => queries.push(v) });
      assert(!button(blank, "Einstellungssuche zurücksetzen"));
      const search = NativeSettingsSearchField({
        query: "Gemini API",
        resultCount: 1,
        filter: (v) => queries.push(v),
      });
      const field = button(search, "In Einstellungen suchen");
      assert.equal(field.props.submitBehavior, "blurAndSubmit");
      assert.equal(field.props.accessibilityHint, "Ein Treffer gefunden");
      assert.equal(field.props.autoComplete, "off");
      assert.equal(field.props.autoCorrect, false);
      assert.equal(
        button(blank, "In Einstellungen suchen").props.accessibilityHint,
        "Suche nach Einstellung, App oder Kurzbeschreibung.",
      );
      field.props.onSubmitEditing();
      const clear = button(search, "Einstellungssuche zurücksetzen");
      assert.equal(clear.props.style.minWidth, 44);
      clear.props.onPress();
      assert.deepEqual(queries, [""]);
      const visits = [];
      const results = NativeAppSettingsResults({ all: true, go: (p) => visits.push(p) });
      const json = JSON.stringify(results);
      assert(json.includes("API-Verwaltung fehlt"));
      assert(json.includes("Uhrauswahl lokal, kein direkter Sensorzugriff"));
      assert(json.includes("Hilfen je Spiel · auf diesem Gerät"));
      const alarm = button(results, "Wecker-Einstellungen öffnen");
      assert.equal(alarm.props.disabled, false);
      assert(json.includes("Alo-eigener Klingelton fehlt"));
      alarm.props.onPress();
      assert.deepEqual(visits.splice(0), ["Wecker"]);
      for (const [label, expected] of [
        ["Mira-Einstellungen öffnen", "Mira-Einstellungen"],
        ["Alo Health-Einstellungen öffnen", "Health-Einstellungen"],
        ["Spiele öffnen", "Spieleinstellungen"],
      ]) {
        const hit = button(results, label);
        assert.equal(hit.props.disabled, false);
        assert.equal(hit.props.style({ pressed: false }).minHeight, 64);
        hit.props.onPress();
        assert.equal(visits.pop(), expected);
      }
      const match = NativeAppSettingsResults({ query: "API Schlüssel", go: (p) => visits.push(p) });
      assert(button(match, "Mira-Einstellungen öffnen"));
      assert(!button(match, "Alo Health-Einstellungen öffnen"));
      assert.equal(NativeAppSettingsResults({ query: "" }), null);
    }
  }
  theme(false);
  console.log(
    "Settings app search: exact Web registry, keywords, actual native rows, real alarm route and partial routes verified in six width/theme combinations",
  );
};
