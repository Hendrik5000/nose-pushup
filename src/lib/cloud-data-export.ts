// Alo 1.262: Cloud-Daten-Export — die eigenen Konto-Daten als JSON-Datei.
// Ehrlicher Rahmen: Ergänzt den bestehenden lokalen Export in AloPrivacy
// (alo-meine-daten.json), der ausdrücklich KEINE Cloud-Daten enthält. Hier
// kommen ausschließlich echt gespeicherte, nutzer-eigene Zeilen aus Supabase
// (RLS-geschützt, clientseitig mit der angemeldeten Session gelesen). Pro
// Bereich wird ehrlich vermerkt, ob er geladen wurde — fehlerhafte Bereiche
// werden benannt statt still weggelassen.

export const CLOUD_EXPORT_FORMAT = "alo-cloud-export-v1";

export type CloudExportSpec = {
  table: string;
  label: string;
  /** Spalte, über die die eigenen Zeilen gefunden werden. */
  key: "user_id" | "id";
};

/** Kuratierte, echt vorhandene, nutzer-eigene Datenbereiche (siehe types.ts). */
export const CLOUD_EXPORT_SPECS: CloudExportSpec[] = [
  { table: "profiles", label: "Profil", key: "id" },
  { table: "workouts", label: "Trainings (Liegestütze)", key: "user_id" },
  { table: "health_entries", label: "Health-Einträge", key: "user_id" },
  { table: "runs", label: "Läufe", key: "user_id" },
  { table: "daily_stats", label: "Tagesstatistik", key: "user_id" },
  { table: "meal_logs", label: "Ernährungs-Protokoll", key: "user_id" },
  { table: "user_achievements", label: "Achievements", key: "user_id" },
  { table: "user_challenges", label: "Challenges", key: "user_id" },
  { table: "training_plans", label: "Trainingspläne", key: "user_id" },
  { table: "user_programs", label: "Programme", key: "user_id" },
  { table: "user_program_days", label: "Programm-Tage", key: "user_id" },
  { table: "coach_advice", label: "Coach-Antworten", key: "user_id" },
  { table: "season_scores", label: "Saison-Punkte", key: "user_id" },
  { table: "notifications", label: "Benachrichtigungen", key: "user_id" },
  { table: "postfach_items", label: "Postfach", key: "user_id" },
];

export type CloudExportTableResult = {
  table: string;
  label: string;
  ok: boolean;
  rows: number;
};

export type CloudExportPayload = {
  format: typeof CLOUD_EXPORT_FORMAT;
  exportedAt: string;
  userId: string;
  scope: string;
  data: Record<string, unknown[] | { error: string }>;
  summary: CloudExportTableResult[];
};

/** Baut den ehrlichen Export-Bundle: geladene Zeilen + Status je Bereich. */
export function buildCloudExportPayload(input: {
  exportedAt: string;
  userId: string;
  results: Array<{ spec: CloudExportSpec; ok: boolean; rows: unknown[]; error?: string }>;
}): CloudExportPayload {
  const data: Record<string, unknown[] | { error: string }> = {};
  const summary: CloudExportTableResult[] = [];
  for (const result of input.results) {
    if (result.ok) {
      data[result.spec.table] = result.rows;
    } else {
      data[result.spec.table] = { error: result.error ?? "Laden fehlgeschlagen" };
    }
    summary.push({
      table: result.spec.table,
      label: result.spec.label,
      ok: result.ok,
      rows: result.ok ? result.rows.length : 0,
    });
  }
  return {
    format: CLOUD_EXPORT_FORMAT,
    exportedAt: input.exportedAt,
    userId: input.userId,
    scope:
      "Eigene Konto-Daten aus Supabase (RLS-geschützt gelesen). Ohne Cloud-Chatarchiv, Alo-Ablage (separater lokaler Export) und ohne Backups des Datenbankbetreibers.",
    data,
    summary,
  };
}

/** Deutscher, ehrlicher Status-Text für die Oberfläche. */
export function summarizeCloudExport(results: readonly CloudExportTableResult[]): string {
  const ok = results.filter((entry) => entry.ok);
  const failed = results.filter((entry) => !entry.ok);
  const totalRows = ok.reduce((sum, entry) => sum + entry.rows, 0);
  if (ok.length === 0) {
    return "Export fehlgeschlagen: es konnten keine Bereiche geladen werden. Bitte später erneut versuchen.";
  }
  const base = `Export gestartet: ${ok.length} von ${results.length} Bereichen, ${totalRows} ${
    totalRows === 1 ? "Eintrag" : "Einträge"
  } insgesamt.`;
  if (totalRows === 0) {
    return `${base} Enthält keine Einträge — es sind noch keine Daten gespeichert.`;
  }
  if (failed.length > 0) {
    return `${base} Nicht geladen: ${failed.map((entry) => entry.label).join(", ")} — bitte später erneut exportieren.`;
  }
  return base;
}
