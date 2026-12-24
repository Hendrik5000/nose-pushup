export function formatMiraActionDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? match[3] + "." + match[2] + "." + match[1] : date;
}

export function formatMiraActionAmount(amount: number, currency: string): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

const MIRA_ENTRY_DESTINATIONS = {
  task: "Aufgaben & Erinnerungen",
  note: "Schnellablage",
  document: "Schnellablage",
} as const;

export function miraEntryDestination(kind: keyof typeof MIRA_ENTRY_DESTINATIONS): string {
  return MIRA_ENTRY_DESTINATIONS[kind];
}

export function miraTourStepCountLabel(count: number): string {
  return count === 1 ? "1 Schritt" : count + " Schritte";
}
