import type { NativeMiraDailyCommand } from "./mira-local-turn";
import {
  addShopping,
  cardKey,
  countdownKey,
  shoppingKey,
  sortedCountdowns,
  daysUntil,
  validDay,
  type createNativeDailyStore,
} from "./native-daily-tools";

import { gradeAverage, parseGrade, parseCards } from "./school-tools";
import { raceClock, RACES } from "./race";
type Store = ReturnType<typeof createNativeDailyStore>;
const localNote =
  "Auf diesem Gerät in deinem Konto gespeichert. Noch keine Synchronisierung mit der Website. Keine KI-Anfrage.";
const readNote = "Nur aus deinem Gerätespeicher gelesen. Keine KI-Anfrage.";
export const calendarDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export async function runNativeMiraDailyAction({
  command,
  input,
  store,
  owner,
  current,
  today = calendarDay,
  makeId,
  onConfirmed,
}: {
  command: NativeMiraDailyCommand;
  input: string;
  store: Store;
  owner: string;
  current: () => boolean;
  today?: () => string;
  makeId?: () => string;
  onConfirmed?: (kind: NativeMiraDailyCommand, count: number) => Promise<void>;
}): Promise<string> {
  if (!current()) throw Error("Konto oder Auftrag gewechselt.");
  // A local history failure must never misreport a successfully confirmed tool write.
  const record = async (count: number) => {
    if (!count || !current() || !onConfirmed) return;
    try {
      await onConfirmed(command, count);
    } catch {
      // History is best-effort; the tool write already has its own readback.
    }
  };
  const clean = input.trim();
  try {
    if (command === "shopping-read") {
      if (!/^(?:bitte )?einkaufsliste anzeigen[.!?]?$/i.test(clean))
        return "Schreibe: Einkaufsliste anzeigen. Keine KI-Anfrage.";
      const rows = await store.read(owner, "shopping", current);
      const open = rows.filter((r) => !r.done),
        done = rows.filter((r) => r.done);
      return (
        (rows.length
          ? [
              open.length
                ? "Noch offen:\n" + open.map((r) => "• " + r.name).join("\n")
                : "Nichts offen.",
              done.length ? "Im Wagen:\n" + done.map((r) => "• " + r.name).join("\n") : "",
            ]
              .filter(Boolean)
              .join("\n\n")
          : "Deine Einkaufsliste ist leer.") +
        "\n\n" +
        readNote
      );
    }
    if (command === "shopping-add") {
      const match = /^(?:bitte )?einkaufsliste hinzufügen\s*:\s*([\s\S]+)$/i.exec(clean);
      if (!match || !match[1].trim() || match[1].length > 500)
        return "Schreibe: Einkaufsliste hinzufügen: Milch, Äpfel und Brot (maximal 500 Zeichen). Keine KI-Anfrage.";
      let additions: string[] = [];
      await store.change(owner, "shopping", current, (before) => {
        const next = addShopping(before, match[1]);
        const open = new Set(before.filter((r) => !r.done).map((r) => shoppingKey(r.name)));
        additions = next
          .filter((r) => !r.done && !open.has(shoppingKey(r.name)))
          .map((r) => r.name);
        return next;
      });
      await record(additions.length);
      return additions.length
        ? "Zur Einkaufsliste hinzugefügt:\n" +
            additions.map((name) => "• " + name).join("\n") +
            "\n\n" +
            localNote
        : "Alle Artikel waren bereits auf deiner offenen Liste. Nichts geändert. Keine KI-Anfrage.";
    }
    if (command === "countdown-read") {
      if (!/^(?:bitte )?countdowns? anzeigen[.!?]?$/i.test(clean))
        return "Schreibe: Countdowns anzeigen. Keine KI-Anfrage.";
      const date = today();
      if (!validDay(date)) return "Das Tagesdatum ist ungültig. Keine KI-Anfrage.";
      const rows = sortedCountdowns(await store.read(owner, "countdown", current), date);
      return (
        (rows.length
          ? "Deine Countdowns:\n" +
            rows
              .map((r) => {
                const d = daysUntil(r.date, date);
                return `• ${r.title} (${r.date}): ${d === 0 ? "heute" : d > 0 ? (d === 1 ? "1 Tag" : `${d} Tage`) : `${-d} ${d === -1 ? "Tag" : "Tage"} her`}`;
              })
              .join("\n")
          : "Du hast noch keine Countdowns.") +
        "\n\n" +
        readNote
      );
    }
    if (command === "grade-read") {
      if (!/^(?:bitte )?noten anzeigen[.!?]?$/i.test(clean))
        return "Schreibe: Noten anzeigen. Keine KI-Anfrage.";
      const rows = await store.read(owner, "grades", current),
        subjects = [...new Set(rows.map((r) => r.subject))].sort((a, b) =>
          a.localeCompare(b, "de"),
        );
      const fmt = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 2 });
      const means = subjects.map((s) => gradeAverage(rows.filter((r) => r.subject === s))!);
      return (
        (rows.length
          ? "Durchschnitt aller Fächer: " +
            fmt(means.reduce((a, b) => a + b, 0) / means.length) +
            "\n" +
            subjects.map((s, i) => `• ${s}: ${fmt(means[i])}`).join("\n")
          : "Du hast noch keine Noten eingetragen.") +
        "\n\n" +
        readNote
      );
    }
    if (command === "grade-add") {
      const match =
        /^(?:bitte )?(note|punkte) eintragen\s*:\s*([^|\n\r]{1,60})\s*\|\s*([^|\n\r]{1,5})\s*\|\s*(einfach|doppelt|halb)$/i.exec(
          clean,
        );
      if (!match || !makeId)
        return "Schreibe: Note eintragen: Mathe | 2+ | doppelt oder Punkte eintragen: Mathe | 11 | einfach. Keine KI-Anfrage.";
      const system = match[1].toLowerCase() === "punkte" ? "points" : "grades",
        subject = match[2].trim(),
        value = parseGrade(match[3], system),
        weight =
          match[4].toLowerCase() === "doppelt" ? 2 : match[4].toLowerCase() === "halb" ? 0.5 : 1,
        date = today();
      if (!subject || value === null || !validDay(date))
        return "Bitte eine gültige Note oder Punktzahl eingeben. Keine KI-Anfrage.";
      let added = false,
        conflict = false;
      await store.change(owner, "grades", current, (before) => {
        if (before.length && before[0].system !== system) {
          conflict = true;
          return before;
        }
        const name =
          before.find((r) => r.subject.toLocaleLowerCase("de") === subject.toLocaleLowerCase("de"))
            ?.subject ?? subject;
        if (
          before.some(
            (r) =>
              r.subject === name && r.value === value && r.weight === weight && r.date === date,
          )
        )
          return before;
        added = true;
        return [...before, { id: makeId(), subject: name, value, weight, system, date }];
      });
      if (conflict)
        return "Dein Notenwerkzeug verwendet ein anderes Bewertungssystem. Nichts geändert. Keine KI-Anfrage.";
      await record(added ? 1 : 0);
      return added
        ? `Eingetragen: ${subject} · ${value.toLocaleString("de-DE")} ${system === "points" ? "Punkte" : "Note"} (${match[4].toLowerCase()} gewichtet).\n\n${localNote}`
        : "Dieselbe Note mit gleichem Gewicht ist heute bereits vorhanden. Nichts geändert. Keine KI-Anfrage.";
    }
    if (command === "cards-read") {
      if (!/^(?:bitte )?lernkarten anzeigen[.!?]?$/i.test(clean))
        return "Schreibe: Lernkarten anzeigen. Keine KI-Anfrage.";
      const rows = await store.read(owner, "cards", current);
      const decks = [...new Set(rows.map((r) => r.deck))];
      return (
        (rows.length
          ? `${rows.length} gespeicherte Lernkarten:\n` +
            decks.map((d) => `• ${d}: ${rows.filter((r) => r.deck === d).length}`).join("\n") +
            "\nFragen und Antworten kannst du im Lernkarten-Werkzeug üben."
          : "Du hast noch keine Lernkarten.") +
        "\n\n" +
        readNote
      );
    }
    if (command === "cards-add") {
      const match =
        /^(?:bitte )?lernkarten speichern[ \t]*:[ \t]*([^\n\r]{1,80})\r?\n([\s\S]+)$/i.exec(clean);
      if (!match || !match[1].trim() || match[2].length > 5000)
        return "Schreibe: Lernkarten speichern: Stapelname, dann einen Zeilenumbruch und je Zeile Begriff: Erklärung. Keine KI-Anfrage.";
      const deck = match[1].trim(),
        { cards, skipped } = parseCards(match[2]);
      if (!cards.length || cards.length > 25)
        return "Bitte 1 bis 25 erkannte Zeilen im Format Begriff: Erklärung eingeben. Keine KI-Anfrage.";
      let count = 0;
      await store.change(owner, "cards", current, (before) => {
        const next = [...before],
          keys = new Set(before.map(cardKey));
        for (const c of cards) {
          const item = { deck, front: c.front, back: c.back },
            key = cardKey(item);
          if (keys.has(key)) continue;
          keys.add(key);
          next.push(item);
          count++;
        }
        return next;
      });
      await record(count);
      return (
        (count
          ? `${count} ${count === 1 ? "Lernkarte" : "Lernkarten"} im Stapel „${deck}“ gespeichert.\n\n${localNote}`
          : "Alle Lernkarten waren bereits vorhanden. Nichts geändert. Keine KI-Anfrage.") +
        (skipped ? ` ${skipped} ${skipped === 1 ? "Zeile" : "Zeilen"} nicht erkannt.` : "")
      );
    }
    if (command === "race-read") {
      if (!/^(?:bitte )?laufzeiten anzeigen[.!?]?$/i.test(clean))
        return "Schreibe: Laufzeiten anzeigen. Keine KI-Anfrage.";
      const rows = await store.read(owner, "race", current);
      return (
        (rows.length
          ? "Deine letzten gespeicherten Lauf/Kraft-Zeiten:\n" +
            rows
              .slice(-5)
              .reverse()
              .map((r) => `• ${r.date} · ${RACES[r.kind].label} · ${raceClock(r.marks.at(-1)!)}`)
              .join("\n")
          : "Du hast noch keine Lauf/Kraft-Zeiten gespeichert.") +
        "\n\n" +
        readNote
      );
    }
    const match =
      /^(?:bitte )?countdown hinzufügen\s*:\s*(\d{4}-\d{2}-\d{2})\s*\|\s*([^\n\r]+)$/i.exec(clean);
    if (!match || !validDay(match[1]) || !match[2].trim() || match[2].trim().length > 80)
      return "Schreibe: Countdown hinzufügen: 2027-04-05 | Ferien. Keine KI-Anfrage.";
    const entry = { date: match[1], title: match[2].trim() };
    let added = false;
    await store.change(owner, "countdown", current, (before) => {
      if (before.some((r) => countdownKey(r) === countdownKey(entry))) return before;
      added = true;
      return [...before, entry];
    });
    await record(added ? 1 : 0);
    return added
      ? `Countdown hinzugefügt: ${entry.title} am ${entry.date}.\n\n${localNote}`
      : "Dieser Countdown war schon vorhanden. Nichts geändert. Keine KI-Anfrage.";
  } catch {
    if (!current()) throw Error("Konto oder Auftrag gewechselt.");
    return "Die lokale Aktion konnte nicht bestätigt werden. Bitte prüfe dein Werkzeug; es wurden keine KI-Anfragen ausgelöst.";
  }
}
