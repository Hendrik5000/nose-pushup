/**
 * Statische Referenzdaten für den GTA VI Hub (Alo).
 *
 * Rechtlicher Rahmen: "Grand Theft Auto", "GTA" und "Vice City" sind Marken
 * von Rockstar Games bzw. Take-Two Interactive. Der Hub ist ein inoffizielles
 * Fan-Werkzeug: keine Rockstar-Logos, -Grafiken, -Karten oder -Texte. Enthalten
 * sind nur Namen und Zahlen mit Quellenlink sowie eigene Texte und Zeichnungen.
 * Missionen, Trophäen, 100-%-Liste und Fahrzeuge stehen in gta6-story.ts,
 * gta6-trophies.ts, gta6-completion.ts und gta6-vehicles.ts.
 */

export type Gta6VehicleClass =
  | "Supersportwagen"
  | "Sportwagen"
  | "Muscle Car"
  | "Coupé"
  | "Limousine"
  | "SUV"
  | "Geländewagen"
  | "Pickup"
  | "Van"
  | "Motorrad"
  | "Boot"
  | "Flugzeug"
  | "Sonstiges";

export const GTA6_VEHICLE_CLASSES: readonly Gta6VehicleClass[] = Object.freeze([
  "Supersportwagen",
  "Sportwagen",
  "Muscle Car",
  "Coupé",
  "Limousine",
  "SUV",
  "Geländewagen",
  "Pickup",
  "Van",
  "Motorrad",
  "Boot",
  "Flugzeug",
  "Sonstiges",
]);

/** Spielangaben mit Links zu Rockstar Newswire und zur offiziellen Spielseite. */
export const GTA6_GAME_FACTS = Object.freeze({
  shortTitle: "GTA VI",
  fullTitle: "Grand Theft Auto VI",
  releaseDate: "2026-11-19",
  platforms: "PlayStation 5 und Xbox Series X|S",
  setting: "Bundesstaat Leonida mit der Stadt Vice City",
  protagonists: "Lucia Caminos und Jason Duval",
  sourceUrl:
    "https://www.rockstargames.com/de/newswire/article/ak3ak31a49a221/grand-theft-auto-vi-is-now-set-to-launch-november-19-2026",
  officialSiteUrl: "https://www.rockstargames.com/VI",
});

export function formatGta6Money(amount: number): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Liest „1.250.000“, „1250,50“ und „22.5“ so, wie man es hier schreibt. 0, wenn es keine Zahl ist. */
export function parseGta6Amount(text: string): number {
  const plain = text.replace(/[\s$]/g, "").replace(/\.(?=\d{3}(?:\D|$))/g, "");
  const value = Number(plain.replace(",", "."));
  return Number.isFinite(value) ? value : 0;
}

export function formatGta6Date(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}
