import assert from "node:assert/strict";
import test from "node:test";
import { getAloOwner, setAloOwner } from "../src/lib/alo-store.ts";
import {
  formatMiraDocumentAmount,
  formatMiraDocumentNote,
  MIRA_ACTION_INSTRUCTIONS,
  saveMiraActionEntry,
  validateMiraActionCard,
  type MiraDocumentActionCard,
} from "../src/lib/mira-action-cards.ts";
import { parseAiResponse } from "../src/lib/ai-plan.ts";

const validDocument: MiraDocumentActionCard = {
  type: "saveDocument",
  schemaVersion: 1,
  kind: "document",
  title: "Rechnung Elektro Mueller",
  text: "Wartung Heizung am 20.11.2026.",
  documentName: "rechnung-2026-11-20.pdf",
  documentDate: "2026-11-20",
  amount: 149.9,
  currency: "EUR",
};

function withWindow(run: () => void) {
  const store = new Map<string, string>();
  const fakeWindow = {
    localStorage: {
      getItem: (key: string) => (store.has(key) ? (store.get(key) as string) : null),
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    },
    dispatchEvent: () => undefined,
  };
  const original = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = fakeWindow;
  const previousOwner = getAloOwner();
  setAloOwner("user-1");
  try {
    run();
  } finally {
    setAloOwner(previousOwner);
    (globalThis as { window?: unknown }).window = original;
  }
}

test("validiert eine korrekte Belegkarte", () => {
  const parsed = validateMiraActionCard(validDocument);
  assert.ok(parsed);
  assert.equal(parsed.type, "saveDocument");
  assert.equal(parsed.kind, "document");
  if (parsed.kind === "document") {
    assert.equal(parsed.amount, 149.9);
    assert.equal(parsed.currency, "EUR");
    assert.equal(parsed.documentDate, "2026-11-20");
  }
});

test("akzeptiert Belegkarte ohne optionale Felder", () => {
  const parsed = validateMiraActionCard({
    type: "saveDocument",
    schemaVersion: 1,
    kind: "document",
    title: "Kita-Beitrag",
    text: "Monatsbeitrag November.",
    documentName: "kita.pdf",
  });
  assert.ok(parsed);
  if (parsed.kind === "document") {
    assert.equal(parsed.amount, undefined);
    assert.equal(parsed.currency, undefined);
  }
});

test("verwirft invalide Belegkarten", () => {
  assert.equal(validateMiraActionCard(null), null);
  assert.equal(validateMiraActionCard({ ...validDocument, schemaVersion: 2 }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, kind: "note" }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, type: "other" }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, documentName: "" }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, title: "" }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, unexpected: true }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, documentDate: "20.11.2026" }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, documentDate: "2026-02-30" }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, amount: NaN }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, amount: Infinity }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, amount: 0 }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, amount: -5 }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, amount: 2_000_000 }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, amount: "12" }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, amount: 149.999 }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, currency: "eur" }), null);
  assert.equal(validateMiraActionCard({ ...validDocument, currency: "EURO" }), null);
  assert.equal(
    validateMiraActionCard({
      type: "saveDocument",
      schemaVersion: 1,
      kind: "document",
      title: "T",
      text: "T",
      documentName: "a.pdf",
      amount: 5,
    }),
    null,
  );
});

test("parseAiResponse liest saveDocument aus vollstaendiger JSON-Antwort", () => {
  const raw = JSON.stringify({
    reply: "Ich habe den Beleg vorbereitet.",
    action: validDocument,
  });
  const parsed = parseAiResponse(raw);
  assert.equal(parsed.reply, "Ich habe den Beleg vorbereitet.");
  assert.ok(parsed.action);
  assert.equal(parsed.action.kind, "document");
});

test("saveMiraActionEntry legt einen Beleg als Schnellablage-Notiz ab", () => {
  withWindow(() => {
    const record = saveMiraActionEntry(validDocument, "user-1");
    assert.equal(record.kind, "capture");
    assert.equal(record.body.source, "Mira");
    assert.equal(record.body.title, validDocument.title);
    const text = String(record.body.text);
    assert.match(text, /Beleg: Rechnung Elektro Mueller/);
    assert.match(text, /Dokument: rechnung-2026-11-20\.pdf/);
    assert.match(text, /Datum: 2026-11-20/);
    assert.match(text, /Betrag: 149\.90 EUR/);
    assert.deepEqual(Object.keys(record.body).sort(), [
      "area",
      "collectionId",
      "source",
      "text",
      "title",
      "url",
    ]);
  });
});

test("saveMiraActionEntry ohne Anmeldung wirft ehrlich", () => {
  withWindow(() => {
    assert.throws(() => saveMiraActionEntry(validDocument, ""));
  });
});

test("Betraege werden deterministisch formatiert", () => {
  assert.equal(formatMiraDocumentAmount(42), "42.00");
  assert.equal(formatMiraDocumentAmount(42.5), "42.50");
  assert.equal(formatMiraDocumentAmount(0.07), "0.07");
});

test("formatMiraDocumentNote haelt Fakten und Freitext auseinander", () => {
  const note = formatMiraDocumentNote(validDocument);
  const lines = note.split("\n");
  assert.equal(lines[0], "Beleg: Rechnung Elektro Mueller");
  assert.equal(lines[1], "Dokument: rechnung-2026-11-20.pdf");
  assert.equal(lines[4], "");
  assert.equal(lines[5], validDocument.text);
  const minimal = formatMiraDocumentNote({
    type: "saveDocument",
    schemaVersion: 1,
    kind: "document",
    title: "T",
    text: "Freitext.",
    documentName: "a.pdf",
  });
  assert.equal(minimal, "Beleg: T\nDokument: a.pdf\n\nFreitext.");
});

test("Anweisungen beschreiben die Belegkarte und ihre Grenzen", () => {
  assert.match(MIRA_ACTION_INSTRUCTIONS, /saveDocument/);
  assert.match(MIRA_ACTION_INSTRUCTIONS, /PDF-Anhang/);
  assert.match(MIRA_ACTION_INSTRUCTIONS, /currency/);
  assert.match(MIRA_ACTION_INSTRUCTIONS, /createAloEntry/);
});
