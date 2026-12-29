import assert from "node:assert/strict";
import test from "node:test";
import { getAloOwner, getAloOwnerEpoch, setAloOwner } from "../src/lib/alo-store.ts";
import {
  parseEuroCents,
  financeSummary,
  financeCsv,
  nextFlashcard,
  addFinance,
  readFinance,
  addFlashcard,
  readFlashcards,
  reviewFlashcard,
  type FinanceEntry,
} from "../src/lib/alo-personal-tools.ts";
test("money stored as integer cents, categories and export are exact", () => {
  assert.equal(parseEuroCents("12,50"), 1250);
  assert.equal(parseEuroCents("0.01"), 1);
  assert.equal(parseEuroCents("1e3"), null);
  assert.equal(parseEuroCents("-2"), null);
  assert.equal(parseEuroCents("1.234"), null);
  const row: FinanceEntry = {
    id: "a",
    title: "=FORMULA()",
    date: "2026-12-28",
    direction: "expense",
    cents: 105,
    category: "Essen",
  };
  const result = financeSummary(
    [
      row,
      { ...row, id: "b", direction: "income", cents: 200 },
      { ...row, id: "c", date: "2027-01-01" },
    ],
    "2026-12",
  );
  assert.equal(result.balance, 95);
  assert.equal(result.categories[0].cents, 105);
  assert.match(financeCsv([row]), /"'=FORMULA\(\)"/);
});
test("flashcard interval depends on chosen real review, not guessed progress", () => {
  const card = {
    id: "a",
    front: "Frage",
    back: "Antwort",
    deck: "Schule",
    due: "2026-12-28",
    intervalDays: 0,
    reviews: 0,
    lastReview: null,
  };
  const good = nextFlashcard(card, "good", "2026-12-28");
  assert.equal(good.due, "2026-12-29");
  assert.throws(() => nextFlashcard(good, "easy", "2026-12-28"));
  const easy = nextFlashcard(good, "easy", "2026-12-29");
  assert.equal(easy.due, "2027-01-01");
  assert.equal(easy.reviews, 2);
  assert.equal(nextFlashcard(easy, "again", "2027-01-01").due, "2027-01-01");
});
test("local tools isolate account, reject stale reviews and stale epoch", () => {
  const old = globalThis.window,
    owner = getAloOwner();
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
      dispatchEvent: () => true,
    },
    configurable: true,
    writable: true,
  });
  try {
    setAloOwner("one");
    const epoch = getAloOwnerEpoch();
    addFinance("one", epoch, {
      title: "Test",
      date: "2026-12-28",
      direction: "income",
      category: "Sonstiges",
      cents: 100,
    });
    addFlashcard("one", epoch, "Q", "A", "Schule", "2026-12-28");
    const card = readFlashcards("one", epoch)[0];
    reviewFlashcard("one", epoch, card, "good", "2026-12-28");
    assert.throws(() => reviewFlashcard("one", epoch, card, "good", "2026-12-28"));
    setAloOwner("two");
    assert.deepEqual(readFinance("two", getAloOwnerEpoch()), []);
    assert.deepEqual(readFlashcards("two", getAloOwnerEpoch()), []);
    setAloOwner("one");
    assert.throws(() => readFinance("one", epoch));
    assert.equal(readFinance("one", getAloOwnerEpoch()).length, 1);
  } finally {
    setAloOwner(owner);
    Object.defineProperty(globalThis, "window", { value: old, configurable: true, writable: true });
  }
});
