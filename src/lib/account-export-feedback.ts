import { ACCOUNT_EXPORT_TABLES, type AccountDataExport } from "./account-data-export";

/** Prevent concurrent exports and suppress stale results after the panel unmounts. */
export function createAccountExportGate(owner: () => string | null, ownerEpoch: () => number) {
  let active: { ticket: symbol; epoch: number } | null = null;
  const begin = (userId: string | null) => {
    if (!userId || owner() !== userId || active) return null;
    active = { ticket: Symbol(), epoch: ownerEpoch() };
    return active.ticket;
  };
  const current = (ticket: symbol, userId: string) =>
    active?.ticket === ticket && active.epoch === ownerEpoch() && owner() === userId;
  const finish = (ticket: symbol) => {
    if (active?.ticket === ticket) active = null;
  };
  const invalidate = () => {
    active = null;
  };
  return { begin, current, finish, invalidate };
}

export function accountExportFeedback(data: AccountDataExport) {
  const available = new Set(data.tables.map((entry) => entry.table));
  const readAreas = ACCOUNT_EXPORT_TABLES.filter((table) => available.has(table)).length;
  const missingAreas = ACCOUNT_EXPORT_TABLES.length - readAreas;
  const rows = data.tables.reduce((sum, entry) => sum + entry.count, 0);
  const partial = missingAreas > 0 || data.errors.length > 0 || data.profile === null;
  const coverage = `${readAreas} von ${ACCOUNT_EXPORT_TABLES.length} Datenbereichen, ${rows} gelesene Einträge`;
  const detail = data.profile === null ? "Profil nicht enthalten." : "Profil enthalten.";
  return {
    partial,
    summary: `${coverage}. ${detail}${data.errors.length ? " Lesefehler siehe JSON unter errors." : ""}`,
  };
}
