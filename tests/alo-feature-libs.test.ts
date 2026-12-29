import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildWeeklyReview,
  clampHours,
  formatSleepEntryLine,
  formatWeeklyReviewLines,
  setSleepLogEntry,
} from "../src/lib/sleep-log";
import {
  addHabit,
  formatHabitLine,
  habitHeatmap,
  habitStreak,
  normalizeHabitStore,
  removeHabit,
  toggleHabitDay,
} from "../src/lib/habits";
import {
  addRepTest,
  formatRepTestLine,
  formatWeightGoalLine,
  repTestProgress,
  setWeightGoal,
  weightGoalProgress,
} from "../src/lib/personal-tests";
import {
  addBookmark,
  addToReadingList,
  isBookmarked,
  normalizeBrowserExtras,
  removeReadingItem,
} from "../src/lib/browser-extras";
import {
  countAppOpen,
  formatLastPlayed,
  formatOpenCount,
  formatSessionCount,
  startGameSession,
  toggleWatchlist,
} from "../src/lib/extras-stores";
import {
  a11yDataAttributes,
  normalizeA11yPrefs,
  normalizeUsageStore,
  topApps,
  trackAppOpen,
} from "../src/lib/alo-preferences";
import {
  focusExpired,
  focusRemainingMs,
  formatFocusRemaining,
  startFocus,
} from "../src/lib/focus-mode";
import { buildMarkdownExport } from "../src/lib/alo-markdown-export";
import {
  exportLocalData,
  importLocalData,
  readLocal,
  writeLocal,
  type StorageLike,
} from "../src/lib/local-store";

// ——— Schlaf-Log (Alo 1.212) ———

test("Schlaf-Log: Clamp, Setzen, Löschen und ehrliche Zeilen", () => {
  assert.equal(clampHours(7.35), 7.25);
  assert.equal(clampHours(30), 24);
  assert.equal(clampHours("x"), null);

  let store = setSleepLogEntry({}, "2026-12-01", 7.5, 4);
  assert.equal(store["2026-12-01"]?.hours, 7.5);
  assert.equal(formatSleepEntryLine(store["2026-12-01"]), "7.5 h · 0.5 h unter Ziel · Gut");

  // Nur Qualität geändert: Stunden bleiben erhalten
  store = setSleepLogEntry(store, "2026-12-01", null, 2);
  assert.equal(store["2026-12-01"]?.hours, 7.5);
  assert.equal(store["2026-12-01"]?.quality, 2);

  // Beides null: Eintrag verschwindet
  store = setSleepLogEntry(store, "2026-12-01", null, null);
  assert.equal(store["2026-12-01"], undefined);
});

// ——— Wochenrückblick (Alo 1.213) ———

test("Wochenrueckblick: fehlende Tage bleiben fehlend, nichts wird erfunden", () => {
  const now = new Date(2026, 11, 1); // 2026-12-01
  const sleep = setSleepLogEntry({}, "2026-12-01", 8, 5);
  const review = buildWeeklyReview(
    sleep,
    { "2026-11-30": 500, "2026-12-01": 250 },
    { "2026-12-01": 4 },
    now,
  );
  assert.equal(review.missingDays, 5);
  assert.equal(review.sleepAverage, 8);
  assert.equal(review.waterTotalMl, 750);
  assert.equal(review.moodAverage, 4);
  const lines = formatWeeklyReviewLines(review);
  assert.ok(lines.some((l) => l.includes("5 Tage ohne Eintrag")));
});

test("Wochenrueckblick: leerer Zustand ehrlich benannt", () => {
  const lines = formatWeeklyReviewLines(buildWeeklyReview({}, {}, {}, new Date(2026, 11, 1)));
  assert.deepEqual(lines, ["Noch keine Einträge in den letzten 7 Tagen."]);
});

// ——— Gewohnheiten (Alo 1.214 + 1.230) ———

test("Gewohnheiten: anlegen, Duplikat ablehnen, Haken und Streak", () => {
  let store = normalizeHabitStore(undefined);
  const now = new Date(2026, 11, 1, 12);
  const added = addHabit(store, "Vitamin D", now);
  assert.ok(typeof added !== "string");
  store = added;
  const duplicate = addHabit(store, "vitamin d", now);
  assert.equal(duplicate, "Gewohnheit existiert bereits");

  const h0 = store.habits[0].id;
  store = toggleHabitDay(store, h0, "2026-11-29", now);
  store = toggleHabitDay(store, h0, "2026-11-30", now);
  store = toggleHabitDay(store, h0, "2026-12-01", now);
  assert.equal(habitStreak(store.checks[h0], now), 3);
  assert.equal(
    formatHabitLine(store.habits[0], store, now),
    "Vitamin D: heute erledigt · Streak 3",
  );

  store = toggleHabitDay(store, h0, "2026-12-01", now);
  assert.equal(habitStreak(store.checks[h0], now), 2);

  store = removeHabit(store, h0);
  assert.equal(store.habits.length, 0);
  assert.equal(store.checks[h0], undefined);
});

test("Gewohnheiten: Heatmap liefert exakt weeks*7 Tage", () => {
  const map = habitHeatmap(["2026-12-01"], 2, new Date(2026, 11, 1, 12));
  assert.equal(map.length, 14);
  assert.equal(map.filter((d) => d.done).length, 1);
});

// ——— Gewichtsziel (Alo 1.216) ———

test("Gewichtsziel: setzen, Fortschritt ehrlich ohne Startwert", () => {
  const now = new Date(2026, 11, 1, 12);
  const goal = setWeightGoal(null, 80, "down", 90, now);
  assert.ok(typeof goal !== "string");
  const progress = weightGoalProgress(goal, 85);
  assert.ok(typeof progress !== "string");
  assert.equal(progress.doneKg, 5);
  assert.equal(progress.remainingKg, 5);
  assert.equal(formatWeightGoalLine(goal, 85), "Ziel 80 kg · 5 kg geschafft, noch 5 kg.");

  const noStart = setWeightGoal(null, 80, "down", null, now);
  assert.ok(typeof noStart !== "string");
  const p2 = weightGoalProgress(noStart, 85);
  assert.ok(typeof p2 !== "string");
  assert.equal(p2.doneKg, null);
  assert.equal(formatWeightGoalLine(noStart, 85), "Ziel 80 kg · noch 5 kg.");

  const goalUp = setWeightGoal(null, 70, "up", 65, now);
  assert.ok(typeof goalUp !== "string");
  assert.ok(weightGoalProgress(goalUp, 70).reached);
  assert.equal(
    setWeightGoal(null, 80, "down", 80, now),
    "Ausgangs- und Zielgewicht sind identisch",
  );
});

// ——— Push-Up-Tests (Alo 1.217) ———

test("Push-Up-Tests: Protokoll, Bestwert und ehrlicher Delta-Vergleich", () => {
  const t1 = addRepTest([], "2026-11-01", 30, "", "t1");
  assert.ok(Array.isArray(t1));
  const t2 = addRepTest(t1, "2026-12-01", 35, "gutes Gefühl", "t2");
  assert.ok(Array.isArray(t2));
  const t3 = addRepTest(t2, "2026-12-15", 33, "", "t3");
  assert.ok(Array.isArray(t3));
  const list = t3;

  const p = repTestProgress(list);
  assert.equal(p.best?.maxReps, 35);
  assert.equal(p.latest?.maxReps, 33);
  assert.equal(p.deltaLatestVsBest, -2);
  assert.ok(formatRepTestLine(list)?.includes("Bestwert: 35"));

  assert.equal(
    addRepTest(list, "2026-12-01", 40, "", "t4"),
    "Für dieses Datum gibt es schon einen Test",
  );
  assert.equal(addRepTest(list, "2026-12-20", 0, "", "t5"), "Ungültige Wiederholungszahl");
});

// ——— Browser-Extras (Alo 1.218 + 1.219) ———

test("Browser: Lesezeichen und Leseliste validieren URLs und Deduplizieren", () => {
  let store = normalizeBrowserExtras(undefined);
  const now = new Date(2026, 11, 1, 12);
  const b1 = addBookmark(store, "https://alo-web.lovable.app", "Alo", "b1", now);
  assert.ok(typeof b1 !== "string");
  store = b1;
  assert.equal(isBookmarked(store, "https://alo-web.lovable.app"), true);
  assert.equal(
    addBookmark(store, "https://alo-web.lovable.app", "Alo", "b2", now),
    "Bereits gespeichert",
  );
  assert.equal(addBookmark(store, "javascript:alert(1)", "x", "b3", now), "Ungültige URL");

  const r1 = addToReadingList(store, "https://example.com/artikel", "Artikel", "r1", now);
  assert.ok(typeof r1 !== "string");
  store = r1;
  assert.equal(store.readingList.length, 1);
  store = removeReadingItem(store, "r1");
  assert.equal(store.readingList.length, 0);

  const cleaned = normalizeBrowserExtras({
    bookmarks: [
      { id: "x", url: "ftp://nope", title: "nope" },
      { id: "y", url: "https://ok.example.com", title: "ok" },
    ],
    readingList: [],
  });
  assert.equal(cleaned.bookmarks.length, 1);
  assert.equal(cleaned.bookmarks[0].url, "https://ok.example.com");
});

// ——— Marketplace + Games (Alo 1.220-1.223) ———

test("Marketplace: Merkliste und Nutzungszähler ehrlich gezählt", () => {
  let store = { watchlist: [] as string[], openCounts: {} as Record<string, number> };
  const added = toggleWatchlist(store, "app-a");
  assert.ok(typeof added !== "string");
  store = added;
  assert.deepEqual(store.watchlist, ["app-a"]);
  const removed = toggleWatchlist(store, "app-a");
  assert.ok(typeof removed !== "string");
  store = removed;
  assert.deepEqual(store.watchlist, []);
  const readded = toggleWatchlist(store, "app-a");
  assert.ok(typeof readded !== "string");
  store = readded;

  store = countAppOpen(store, "app-a");
  store = countAppOpen(store, "app-a");
  assert.equal(formatOpenCount(store, "app-a"), "2× geöffnet");
  assert.equal(formatOpenCount(store, "app-b"), null);
});

test("Games: Zuletzt gespielt und Session-Zähler", () => {
  const now = new Date(2026, 11, 1, 18);
  let store = startGameSession({ lastPlayed: {}, sessionCounts: {} }, "chess", now);
  store = startGameSession(store, "chess", now);
  assert.equal(formatSessionCount(store, "chess"), "2 Sessions");
  assert.equal(formatLastPlayed(store, "chess", now), "Schach: heute gespielt");
  assert.equal(formatLastPlayed(store, "grid-defense", now), null);
  const yesterday = startGameSession(
    { lastPlayed: {}, sessionCounts: {} },
    "chess",
    new Date(2026, 10, 30, 10),
  );
  assert.equal(formatLastPlayed(yesterday, "chess", now), "Schach: gestern gespielt");
});

// ——— A11y-Einstellungen (Alo 1.226 + 1.227) ———

test("A11y: Daten-Attribute nur bei Abweichung vom Standard", () => {
  assert.deepEqual(a11yDataAttributes(normalizeA11yPrefs(undefined)), {});
  assert.deepEqual(
    a11yDataAttributes(normalizeA11yPrefs({ textScale: "xxl", motion: "reduced" })),
    {
      "data-alo-text-scale": "xxl",
      "data-alo-motion": "reduced",
    },
  );
  assert.deepEqual(normalizeA11yPrefs({ textScale: "bogus", motion: "bogus" }), {
    textScale: "standard",
    motion: "system",
    contrast: "standard",
    effects: "auto",
  });
});

// ——— Nutzungsstatistik (Alo 1.228) ———

test("Nutzung: Oeffnungen zaehlen, Top-Liste sortiert, Unbekannte ignorieren", () => {
  let store = trackAppOpen(trackAppOpen({ opens: {}, firstOpenedAt: {} }, "nexus"), "nexus");
  store = trackAppOpen(store, "health");
  const top = topApps(store, 2);
  assert.equal(top[0].key, "nexus");
  assert.equal(top[0].opens, 2);
  assert.equal(top.length, 2);
  const dirty = normalizeUsageStore({ opens: { nexus: 3, hacker: 99 } });
  assert.deepEqual(dirty.opens, { nexus: 3 });
});

// ——— Fokus-Modus (Alo 1.229) ———

test("Fokus-Modus: 25 Minuten, Restzeit, Ablauf", () => {
  const start = 1_800_000_000_000;
  const state = startFocus(start);
  assert.equal(focusRemainingMs(state, start), 25 * 60_000);
  assert.equal(formatFocusRemaining(focusRemainingMs(state, start + 65_000)), "23:55");
  assert.equal(focusExpired(state, start + 25 * 60_000), true);
  assert.equal(focusExpired(startFocus(start), start), false);
});

// ——— Markdown-Export (Alo 1.231) ———

test("Markdown-Export: nur echte Bereiche, leere ehrlich benannt", () => {
  const md = buildMarkdownExport({
    notes: [{ date: "2026-12-01", text: "Gutes Tempo *gehalten*", exerciseId: "pushups" }],
    habits: {
      habits: [{ id: "h1", name: "Vitamin D", createdAt: "" }],
      checks: { h1: ["2026-12-01"] },
    },
    sleepLog: { "2026-12-01": { date: "2026-12-01", hours: 7.5, quality: 4 } },
    repTests: [{ id: "t1", date: "2026-11-01", maxReps: 30, note: "" }],
    now: new Date(2026, 11, 1, 12),
  });
  assert.ok(md.includes("## Trainings-Notizen"));
  assert.ok(md.includes("Gutes Tempo \\*gehalten\\*"));
  assert.ok(md.includes("**Vitamin D**: 1 erledigte Tage"));
  assert.ok(md.includes("7.5 h (Gut)"));
  assert.ok(md.includes("30 Wdh."));
});

// ——— Lokaler Speicher + Backup (Alo 1.224 + 1.225) ———

function fakeStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

test("Backup: Export erfasst nur alo-local-Keys, Import validiert und stellt her", () => {
  const storage = fakeStorage();
  writeLocal("a11y-prefs", { textScale: "gross" }, storage);
  writeLocal("workspace-last-tab", "notes", storage);
  storage.setItem("fremd-key", "bleibt-aussen-vor");

  const backup = exportLocalData(storage);
  assert.ok(Object.keys(backup.entries).includes("alo-local:a11y-prefs"));
  assert.ok(!JSON.stringify(backup).includes("fremd-key"));

  const storage2 = fakeStorage();
  const result = importLocalData(backup, storage2);
  assert.equal(result.error, null);
  assert.equal(result.imported, 2);
  assert.deepEqual(readLocal("a11y-prefs", {}, storage2), { textScale: "gross" });
  assert.equal(readLocal("workspace-last-tab", null, storage2), "notes");

  assert.ok(importLocalData("kein objekt", storage2).error);
  assert.ok(importLocalData({ nope: 1 }, storage2).error);
});
