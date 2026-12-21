import assert from "node:assert/strict";
import test from "node:test";
import {
  formatMiraActionAmount,
  formatMiraActionDate,
} from "../src/lib/mira-action-display";

test("a calendar date renders with no timezone conversion", () => {
  assert.equal(formatMiraActionDate("2027-01-03"), "03.01.2027");
  assert.equal(formatMiraActionDate("2028-02-29"), "29.02.2028");
});

test("German currency presentation preserves cents from the validated amount", () => {
  assert.equal(formatMiraActionAmount(1234.5, "EUR"), "1.234,50\u00a0€");
  assert.match(formatMiraActionAmount(1234.56, "JPY"), /^1\.234,56\s/u);
});
