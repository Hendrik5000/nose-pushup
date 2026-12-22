/**
 * Alo 1.231: Markdown-Export lokaler Alo-Daten (Notizen, Gewohnheiten,
 * Schlaf-Log, Push-Up-Tests). Reine Text-Erzeugung; der Download passiert
 * in der UI über einen Blob-Link. Nicht vorhandene Bereiche bleiben draußen.
 */

import type { HabitStore } from "./habits";
import type { LogStore } from "./sleep-log";
import type { RepTest } from "./personal-tests";
import { QUALITY_LABELS, recordedSleepHours } from "./sleep-log";

export type MarkdownExportInput = {
  notes: { date: string; text: string; exerciseId?: string }[];
  habits: HabitStore;
  sleepLog: LogStore;
  repTests: readonly RepTest[];
  now: Date;
};

function mdEscape(text: string): string {
  return text.replace(/([\\`*_[\]])/g, "\\$1");
}

export function buildMarkdownExport(input: MarkdownExportInput): string {
  const stamp = input.now.toISOString();
  const lines: string[] = [`# Alo-Daten (exportiert am ${stamp})`, ""];

  lines.push("## Trainings-Notizen", "");
  if (input.notes.length === 0) {
    lines.push("_Keine Notizen vorhanden._");
  } else {
    for (const note of input.notes) {
      const exercise = note.exerciseId ? ` (Übung: ${mdEscape(note.exerciseId)})` : "";
      lines.push(`- **${note.date}**${exercise}: ${mdEscape(note.text)}`);
    }
  }

  lines.push("", "## Gewohnheiten", "");
  if (input.habits.habits.length === 0) {
    lines.push("_Keine Gewohnheiten angelegt._");
  } else {
    for (const habit of input.habits.habits) {
      const dates = input.habits.checks[habit.id] ?? [];
      lines.push(`- **${mdEscape(habit.name)}**: ${dates.length} erledigte Tage`);
    }
  }

  lines.push("", "## Schlaf-Log", "");
  const sleepEntries = Object.values(input.sleepLog).sort((a, b) => a.date.localeCompare(b.date));
  if (sleepEntries.length === 0) {
    lines.push("_Keine Schlaf-Einträge._");
  } else {
    for (const e of sleepEntries) {
      const quality = e.quality ? ` (${QUALITY_LABELS[e.quality]})` : "";
      const hours = recordedSleepHours(e);
      lines.push(
        `- **${e.date}**: ${hours === null ? "Keine Dauer eingetragen" : `${hours} h`}${quality}`,
      );
    }
  }

  lines.push("", "## Push-Up-Tests", "");
  if (input.repTests.length === 0) {
    lines.push("_Keine Tests eingetragen._");
  } else {
    for (const t of [...input.repTests].sort((a, b) => a.date.localeCompare(b.date))) {
      const note = t.note ? ` — ${mdEscape(t.note)}` : "";
      lines.push(`- **${t.date}**: ${t.maxReps} Wdh.${note}`);
    }
  }

  lines.push("");
  return lines.join("\n");
}
