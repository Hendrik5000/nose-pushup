/**
 * Statische Referenzdaten für den GTA VI Hub (Alo).
 *
 * Rechtlicher Rahmen: "Grand Theft Auto", "GTA" und "Vice City" sind Marken
 * von Rockstar Games bzw. Take-Two Interactive. Der Hub ist ein inoffizielles
 * Fan-Werkzeug: keine Rockstar-Logos, -Grafiken, -Karten oder -Texte. Enthalten
 * sind nur öffentlich kommunizierte Fakten mit Quellenlink sowie eigene,
 * bearbeitbare Starterdaten.
 */

export type Gta6VehicleClass =
  | "Sportwagen"
  | "Muscle Car"
  | "SUV"
  | "Limousine"
  | "Motorrad"
  | "Boot"
  | "Flugzeug"
  | "Sonstiges";

export const GTA6_VEHICLE_CLASSES: readonly Gta6VehicleClass[] = Object.freeze([
  "Sportwagen",
  "Muscle Car",
  "SUV",
  "Limousine",
  "Motorrad",
  "Boot",
  "Flugzeug",
  "Sonstiges",
]);

/** Öffentlich kommunizierte Fakten (Stand 2026-12-18), Quelle: Rockstar Newswire. */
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

export type Gta6Vehicle = {
  id: string;
  name: string;
  className: Gta6VehicleClass;
  price: number;
  notes: string;
};

/**
 * Startkatalog: bewusst nur drei klar als Beispiel markierte Einträge. Eine
 * vollständige In-Game-Fahrzeugliste liegt diesem Fan-Projekt nicht zugrunde;
 * der Katalog ist im Hub frei bearbeitbar.
 */
export const GTA6_VEHICLE_START_CATALOG: readonly Gta6Vehicle[] = Object.freeze([
  {
    id: "beispiel-sportwagen",
    name: "Beispiel: Sportwagen",
    className: "Sportwagen",
    price: 150000,
    notes: "Beispieleintrag – bitte durch echte In-Game-Daten ersetzen.",
  },
  {
    id: "beispiel-muscle",
    name: "Beispiel: Muscle Car",
    className: "Muscle Car",
    price: 60000,
    notes: "Beispieleintrag – bitte durch echte In-Game-Daten ersetzen.",
  },
  {
    id: "beispiel-motorrad",
    name: "Beispiel: Motorrad",
    className: "Motorrad",
    price: 25000,
    notes: "Beispieleintrag – bitte durch echte In-Game-Daten ersetzen.",
  },
]);

export function formatGta6Money(amount: number): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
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
