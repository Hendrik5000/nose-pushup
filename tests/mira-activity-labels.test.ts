import assert from "node:assert/strict";
import test from "node:test";
import {
  formatMiraPointerActivityLabel,
  formatMiraWebActivityLabel,
  readMiraActivity,
  recordMiraActivity,
} from "../src/lib/mira-activity-log.ts";

test("Web-Aktivitaeten zeigen Schritte ohne Ziel, Pfad, Suchtext oder Schlüssel", () => {
  assert.equal(
    formatMiraWebActivityLabel(3, "https://name:secret@example.com/private?key=secret#token"),
    "Web-Abfrage: 3 Schritte",
  );
  assert.equal(formatMiraWebActivityLabel(0, null), "Web-Abfrage: 0 Schritte");
  assert.equal(formatMiraWebActivityLabel(1, "javascript:alert(1)"), "Web-Abfrage: 1 Schritt");
  for (const count of [NaN, -1, 1.5, Infinity, "3", Number.MAX_SAFE_INTEGER]) {
    assert.equal(formatMiraWebActivityLabel(count, null), "Web-Abfrage");
  }
});

test("Bedienungsprotokoll zählt gültige Schritte ohne private Texte", () => {
  assert.equal(
    formatMiraPointerActivityLabel(["Startseite geöffnet", "private Nachricht"]),
    "Bedienung: 2 Schritte",
  );
  assert.equal(formatMiraPointerActivityLabel(["x".repeat(200)]), "Bedienung: 1 Schritt");
  assert.equal(formatMiraPointerActivityLabel([42, null, " "]), "Bedienung: 0 Schritte");
});

test("Historische sensible Labels bleiben als Ereignis erhalten, neue Speicherung enthält nur Metadaten", () => {
  const values = new Map<string, string>();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      },
      dispatchEvent: () => undefined,
    },
  });
  const a = "alo-mira-activity-v1:a";
  const b = "alo-mira-activity-v1:b";
  try {
    const at = new Date(Date.now() - 3000).toISOString();
    const old = [
      {
        kind: "browser",
        label: "Web-Abfrage: https://example.com/private?key=secret (2 Schritte)",
        at,
      },
      { kind: "pointer", label: "Bedienung: private Nachricht", at },
      { kind: "entry", label: "Notiz: Einkaufsliste", at },
    ];
    values.set(a, JSON.stringify(old));
    values.set(b, JSON.stringify(old));
    assert.deepEqual(
      readMiraActivity("a").map((row) => row.label),
      ["Web-Abfrage", "Bedienung", "Notiz: Einkaufsliste"],
    );
    assert.equal(values.get(a), JSON.stringify(old)); // Lesen verändert keine Daten.
    recordMiraActivity({
      userId: "a",
      kind: "browser",
      label: formatMiraWebActivityLabel(3, "https://secret.test/token"),
    });
    recordMiraActivity({ userId: "a", kind: "pointer", label: "Bedienung: raw transcript" });
    const saved = values.get(a)!;
    for (const secret of ["private?key", "private Nachricht", "raw transcript", "secret.test"])
      assert.ok(!saved.includes(secret));
    assert.equal(readMiraActivity("a").length, 5);
    assert.ok(readMiraActivity("a").some((row) => row.label === "Web-Abfrage: 3 Schritte"));
    assert.ok(readMiraActivity("a").some((row) => row.label === "Notiz: Einkaufsliste"));
    assert.equal(values.get(b), JSON.stringify(old));
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
