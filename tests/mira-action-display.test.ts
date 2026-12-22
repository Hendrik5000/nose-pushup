import assert from "node:assert/strict";
import test from "node:test";
import {
  formatMiraActionAmount,
  formatMiraActionDate,
  miraEntryDestination,
  miraTourStepCountLabel,
} from "../src/lib/mira-action-display";

test("a calendar date renders with no timezone conversion", () => {
  assert.equal(formatMiraActionDate("2027-01-03"), "03.01.2027");
  assert.equal(formatMiraActionDate("2028-02-29"), "29.02.2028");
});

test("German currency presentation preserves cents from the validated amount", () => {
  assert.equal(formatMiraActionAmount(1234.5, "EUR"), "1.234,50\u00a0€");
  assert.match(formatMiraActionAmount(1234.56, "JPY"), /^1\.234,56\s/u);
});

test("entry previews name the storage area for each supported action", () => {
  assert.equal(miraEntryDestination("task"), "Aufgaben & Erinnerungen");
  assert.equal(miraEntryDestination("note"), "Schnellablage");
  assert.equal(miraEntryDestination("document"), "Schnellablage");
});

test("tour preview count describes all steps, not just the first three", () => {
  assert.equal(miraTourStepCountLabel(1), "1 Schritt");
  assert.equal(miraTourStepCountLabel(8), "8 Schritte");
});
