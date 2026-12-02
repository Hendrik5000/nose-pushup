/**
 * Alo 1.233: Datenhoheit — Konto-Daten exportieren (Phase 5, nicht-DB-Anteil).
 *
 * Liest ausschließlich die eigenen Zeilen des angemeldeten Kontos über die
 * bestehende Supabase-Client-Verbindung (RLS-autoritativ). Es werden keine
 * Schema-Änderungen, Migrationen oder Schreibzugriffe ausgeführt.
 *
 * Ehrliche Grenzen: Der Export deckt die unten gelisteten konto-eigenen
 * Tabellen ab. Übertragen (in ein anderes Konto) und das endgültige Löschen
 * des Kontos bleiben der späteren Datenbankphase vorbehalten und werden hier
 * bewusst nicht behauptet.
 */

export type AccountExportTableEntry = {
  table: string;
  count: number;
  rows: unknown[];
};

export type AccountDataExport = {
  kind: "alo-account-data-export";
  collectedAt: string;
  accountId: string;
  profile: unknown | null;
  tables: AccountExportTableEntry[];
  errors: string[];
};

/** Konto-eigene Tabellen, die der Export über `user_id` liest. */
export const ACCOUNT_EXPORT_TABLES = [
  "workouts",
  "health_entries",
  "daily_stats",
  "runs",
  "user_achievements",
  "user_programs",
  "coach_advice",
  "postfach_items",
] as const;

type AccountExportResponse<T> = PromiseLike<{ data: T; error: { message: string } | null }>;

/**
 * Minimaler struktureller Typ für den Supabase-Client (nur was der Export
 * benutzt). Der echte Client erfüllt ihn; Tests nutzen ein Stub-Objekt.
 */
export type AccountExportClient = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (
        column: string,
        value: string,
      ) => AccountExportResponse<unknown[]> & {
        maybeSingle: () => AccountExportResponse<unknown>;
      };
    };
  };
};

export function accountDataFileName(date: Date = new Date()): string {
  const day = date.toISOString().slice(0, 10);
  return `alo-konto-export-${day}.json`;
}

async function readUserTable(
  client: AccountExportClient,
  table: string,
  userId: string,
): Promise<AccountExportTableEntry> {
  const { data, error } = await client.from(table).select("*").eq("user_id", userId);
  if (error) {
    throw new Error(`${table}: ${error.message}`);
  }
  const rows = Array.isArray(data) ? data : [];
  return { table, count: rows.length, rows };
}

/**
 * Sammelt alle Konto-Daten. Fehler je Tabelle werden ehrlich gesammelt und
 * im Ergebnis gemeldet, statt den ganzen Export still abzubrechen.
 */
export async function collectAccountData(
  client: AccountExportClient,
  userId: string,
  now: Date = new Date(),
): Promise<AccountDataExport> {
  const tables: AccountExportTableEntry[] = [];
  const errors: string[] = [];
  let profile: unknown | null = null;

  const results = await Promise.allSettled(
    ACCOUNT_EXPORT_TABLES.map((table) => readUserTable(client, table, userId)),
  );
  const profileResult = await client.from("profiles").select("*").eq("id", userId).maybeSingle();

  if (profileResult.error) {
    errors.push(`profiles: ${profileResult.error.message}`);
  } else {
    profile = profileResult.data ?? null;
  }

  results.forEach((result, index) => {
    const table = ACCOUNT_EXPORT_TABLES[index];
    if (result.status === "fulfilled") {
      tables.push(result.value);
    } else {
      const reason = result.reason instanceof Error ? result.reason.message : String(result.reason);
      errors.push(reason.startsWith(`${table}:`) ? reason : `${table}: ${reason}`);
    }
  });

  return {
    kind: "alo-account-data-export",
    collectedAt: now.toISOString(),
    accountId: userId,
    profile,
    tables,
    errors,
  };
}
