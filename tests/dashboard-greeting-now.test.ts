import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  currentTimetableSlot,
  normalizeTimetableEntry,
  timeGreeting,
  type TimetableEntry,
} from "../src/lib/timetable";

const read = (path: string) => readFileSync(path, "utf-8");

const entry = (id: string, start: string, end: string, day = 0): TimetableEntry =>
  normalizeTimetableEntry({ id, day, start, end, title: `Fach ${id}` })!;

// 2024-01-01 war ein Montag
const monday = (hours: number, minutes: number) => new Date(2024, 0, 1, hours, minutes, 0);

test("Alo 1.272: currentTimetableSlot findet die laufende Stunde ehrlich (echte Gerätezeit)", () => {
  const entries = [entry("m-a1", "08:00", "09:00"), entry("m-b1", "10:00", "11:30")];
  // 08:30 → Stunde a läuft, b kommt als Nächstes
  const slot = currentTimetableSlot(entries, monday(8, 30));
  assert.equal(slot.current?.id, "m-a1");
  assert.equal(slot.next?.id, "m-b1");
  // 09:30 → Pause: nichts läuft, b kommt als Nächstes
  const pause = currentTimetableSlot(entries, monday(9, 30));
  assert.equal(pause.current, null);
  assert.equal(pause.next?.id, "m-b1");
  // 12:00 → Feierabend: beides null (nichts erfunden)
  const evening = currentTimetableSlot(entries, monday(12, 0));
  assert.equal(evening.current, null);
  assert.equal(evening.next, null);
  // 07:00 → vor der ersten Stunde
  const early = currentTimetableSlot(entries, monday(7, 0));
  assert.equal(early.current, null);
  assert.equal(early.next?.id, "m-a1");
});

test("Alo 1.272: currentTimetableSlot respektiert den Wochentag (Dienstag ≠ Montag)", () => {
  const entries = [entry("mo-1", "08:00", "09:00", 0), entry("di-1", "14:00", "15:00", 1)];
  // Dienstag 14:30 → Stunde c läuft (2024-01-02)
  const tuesday = currentTimetableSlot(entries, new Date(2024, 0, 2, 14, 30, 0));
  assert.equal(tuesday.current?.id, "di-1");
  assert.equal(tuesday.next, null);
  // Montag 14:30 → nichts (c ist dienstags)
  const mondayNoon = currentTimetableSlot(entries, new Date(2024, 0, 1, 14, 30, 0));
  assert.equal(mondayNoon.current, null);
  assert.equal(mondayNoon.next, null);
});

test("Alo 1.272: currentTimetableSlot mit leerem Plan bleibt ehrlich leer", () => {
  const slot = currentTimetableSlot([], monday(8, 30));
  assert.equal(slot.current, null);
  assert.equal(slot.next, null);
});

test("Alo 1.272: timeGreeting bildet echte Tageszeit ab (keine Zufallsgrüße)", () => {
  assert.equal(timeGreeting(new Date(2024, 0, 1, 7, 0, 0)), "Guten Morgen");
  assert.equal(timeGreeting(new Date(2024, 0, 1, 12, 0, 0)), "Guten Tag");
  assert.equal(timeGreeting(new Date(2024, 0, 1, 20, 0, 0)), "Guten Abend");
  assert.equal(timeGreeting(new Date(2024, 0, 1, 3, 0, 0)), "Gute Nacht");
});

test("Alo 1.272: Das Stundenplan-Widget markiert Jetzt/Als Nächstes mit Minuten-Ticker", () => {
  const card = read("src/components/DashboardTimetableCard.tsx");
  assert.match(card, /currentTimetableSlot/);
  assert.match(card, /"Jetzt"/);
  assert.match(card, /"Als Nächstes"/);
  // Echter Minuten-Ticker, sauber aufgeräumt
  assert.match(card, /setInterval\(\(\) => setNow\(new Date\(\)\), 30_000\)/);
  assert.match(card, /clearInterval\(timer\)/);
});

test("Der Home-Hero aktualisiert Gruß, Datum und Bild isoliert von den Widgets", () => {
  const home = read("src/components/home/HomeDashboard.tsx");
  const heroStart = home.indexOf("function HomeDashboardHero(");
  const dashboardStart = home.indexOf("export function HomeDashboard(");
  assert.ok(heroStart >= 0);
  assert.ok(dashboardStart > heroStart);

  const hero = home.slice(heroStart, dashboardStart);
  const dashboard = home.slice(dashboardStart);
  assert.match(hero, /const \[now, setNow\] = useState\(\(\) => new Date\(\)\)/);
  assert.match(hero, /window\.setInterval\(\(\) => setNow\(new Date\(\)\), 60_000\)/);
  assert.match(hero, /return \(\) => window\.clearInterval\(timer\)/);
  assert.match(hero, /heroImageForToday\(now\)/);
  assert.match(hero, /timeGreeting\(now\)/);
  assert.match(hero, /dateLabel\(now\)/);
  assert.doesNotMatch(hero, /DashboardGrid/);
  assert.match(
    dashboard,
    /<HomeDashboardHero displayName=\{displayName\} onOpenApps=\{onOpenApps\} space=\{space\} \/>/,
  );
  assert.doesNotMatch(dashboard, /useState|setInterval/);
});

test("Alo 1.272: Der Dashboard-Hero grüßt mit echtem Namen (ohne Profil-Anlegen)", () => {
  const home = read("src/components/home/HomeDashboard.tsx");
  assert.match(home, /useHomeDayData\(userId, \{ fallbackName: null \}\)/);
  assert.match(home, /timeGreeting\(now\)/);
  // Ehrlicher Fallback: ohne Name bleibt der Gruß allgemein
  assert.match(
    home,
    /displayName &&\s*<span className="studio-hero-name">,\s*\{displayName\}<\/span>/,
  );
});
