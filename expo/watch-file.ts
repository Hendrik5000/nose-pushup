import { localDateKey } from "./training-dates.ts";
export type WatchSnapshot = {
  day: string;
  steps: number;
  activeKcal: number;
  sleepMin: number;
  restingHr: number | null;
  source: string;
  deviceId: string | null;
};

export function parseStepsCsv(
  text: string,
  now = new Date(),
): Array<{ day: string; steps: number }> {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: Array<{ day: string; steps: number }> = [];
  const today = localDateKey(now);

  for (const line of lines) {
    if (/date|tag|steps|schritte/i.test(line) && /[,;\t]/.test(line)) continue;
    const parts = line.split(/[,;\t]/).map((p) => p.trim());
    if (parts.length === 1) {
      const steps = parseInt(parts[0].replace(/\s/g, ""), 10);
      if (!Number.isNaN(steps)) out.push({ day: today, steps });
      continue;
    }
    const dayRaw = parts[0];
    const stepsRaw = parts[1] ?? parts[parts.length - 1];
    const steps = parseInt(String(stepsRaw).replace(/[^0-9]/g, ""), 10);
    if (Number.isNaN(steps)) continue;
    let day = today;
    // DD.MM.YYYY or YYYY-MM-DD
    const de = dayRaw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    const iso = dayRaw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (de) day = `${de[3]}-${de[2].padStart(2, "0")}-${de[1].padStart(2, "0")}`;
    else if (iso) day = `${iso[1]}-${iso[2]}-${iso[3]}`;
    out.push({ day, steps: Math.max(0, Math.min(200000, steps)) });
  }
  return out;
}

export function parseHealthJson(text: string, now = new Date()): Partial<WatchSnapshot> | null {
  try {
    const data = JSON.parse(text) as Record<string, unknown>;
    const steps = Number(data.steps ?? data.stepCount ?? data.Steps ?? 0);
    const activeKcal = Number(data.active_kcal ?? data.calories ?? data.activeCalories ?? 0);
    const sleepMin = Number(
      data.sleep_min ?? (data.sleepHours != null ? Number(data.sleepHours) * 60 : 0),
    );
    const restingHr =
      data.restingHr != null
        ? Number(data.restingHr)
        : data.resting_hr != null
          ? Number(data.resting_hr)
          : null;
    const day =
      typeof data.day === "string"
        ? data.day.slice(0, 10)
        : typeof data.date === "string"
          ? data.date.slice(0, 10)
          : localDateKey(now);
    if (!steps && !activeKcal && !sleepMin) return null;
    return {
      day,
      steps: Math.max(0, steps || 0),
      activeKcal: Math.max(0, activeKcal || 0),
      sleepMin: Math.max(0, sleepMin || 0),
      restingHr: restingHr && restingHr > 30 && restingHr < 220 ? restingHr : null,
    };
  } catch {
    return null;
  }
}

export type WatchImportRow = { day: string };

export type WatchImportResult<T extends WatchImportRow> = {
  imported: T[];
  failed: T[];
};

/** Saves rows independently so one failed day does not hide successful days. */
export async function importWatchRows<T extends WatchImportRow>(
  rows: readonly T[],
  sync: (row: T) => Promise<void>,
): Promise<WatchImportResult<T>> {
  const imported: T[] = [];
  const failed: T[] = [];

  for (const row of rows) {
    try {
      await sync(row);
      imported.push(row);
    } catch {
      failed.push(row);
    }
  }

  return { imported, failed };
}

function formatDay(day: string): string {
  const match = day.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : day;
}

/** Keeps partial imports honest and shows a few dates that can be retried. */
export function formatWatchImportResult(result: WatchImportResult<WatchImportRow>): string {
  const importedCount = result.imported.length;
  const failedCount = result.failed.length;

  if (failedCount === 0) {
    if (importedCount === 0) return "Keine erkennbaren Daten in der Datei";
    return `${importedCount} ${importedCount === 1 ? "Tag" : "Tage"} importiert ✓`;
  }

  const importedText = importedCount
    ? `${importedCount} ${importedCount === 1 ? "Tag" : "Tage"} importiert; `
    : "Nichts importiert; ";
  const failedDays = result.failed
    .slice(0, 3)
    .map(({ day }) => formatDay(day))
    .join(", ");
  const omittedDays = failedCount > 3 ? ", …" : "";
  const failedText = `${failedCount} ${failedCount === 1 ? "Tag konnte" : "Tage konnten"} nicht gespeichert werden`;

  return `${importedText}${failedText} (${failedDays}${omittedDays}). Bitte Datei erneut importieren.`;
}
