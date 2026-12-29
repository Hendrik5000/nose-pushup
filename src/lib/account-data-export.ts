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

/** Konto-eigene Tabellen mit den Spalten, in denen das eigene Konto steht. */
const ACCOUNT_EXPORT_OWNERS = {
  workouts: ["user_id"],
  health_entries: ["user_id"],
  daily_stats: ["user_id"],
  runs: ["user_id"],
  meal_logs: ["user_id"],
  user_achievements: ["user_id"],
  user_challenges: ["user_id"],
  user_programs: ["user_id"],
  user_program_days: ["user_id"],
  training_plans: ["user_id"],
  plan_days: ["user_id"],
  coach_advice: ["user_id"],
  season_scores: ["user_id"],
  user_items: ["user_id"],
  battles: ["host_id", "guest_id"],
  friendships: ["requester_id", "addressee_id"],
  club_members: ["user_id"],
  club_posts: ["user_id"],
  messages: ["user_id"],
  message_reactions: ["user_id"],
  notifications: ["user_id"],
  postfach_items: ["user_id"],
} as const;
export type AccountExportTable = keyof typeof ACCOUNT_EXPORT_OWNERS;
export const ACCOUNT_EXPORT_TABLES = Object.keys(ACCOUNT_EXPORT_OWNERS) as AccountExportTable[];
export const accountExportOwners = (table: AccountExportTable): readonly string[] =>
  ACCOUNT_EXPORT_OWNERS[table];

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
      ) => {
        maybeSingle: () => AccountExportResponse<unknown>;
        order: (column: string) => {
          range: (from: number, to: number) => AccountExportResponse<unknown[] | null>;
        };
      };
    };
  };
};

const PAGE = 500;

/** The server cuts a single answer off at 1,000 rows without saying so, so read page by page. */
export async function readAllOwnRows(
  client: AccountExportClient,
  table: string,
  column: string,
  userId: string,
): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (;;) {
    const { data, error } = await client
      .from(table)
      .select("*")
      .eq(column, userId)
      .order("id")
      .range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    const page = Array.isArray(data) ? data : [];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

export function accountDataFileName(date: Date = new Date()): string {
  const day = date.toISOString().slice(0, 10);
  return `alo-konto-export-${day}.json`;
}

async function readUserTable(
  client: AccountExportClient,
  table: AccountExportTable,
  userId: string,
): Promise<AccountExportTableEntry> {
  const rows: unknown[] = [];
  for (const column of accountExportOwners(table))
    rows.push(...(await readAllOwnRows(client, table, column, userId)));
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
