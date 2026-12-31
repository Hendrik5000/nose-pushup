import { formatDecimal } from "@/lib/format-number";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";

/**
 * kg/lb-Einheiten-Umschalter für Gewichtswerte (Feature-Lauf 15.11.2026).
 * Nur die Einheitenwahl wird synchronisiert, keine gemessenen Gewichte.
 */

export type WeightUnit = "kg" | "lb";

export const LEGACY_WEIGHT_UNIT_KEY = "alo-health-weight-unit";
export const weightUnitKey = (owner: string) => scopedStorageKey(LEGACY_WEIGHT_UNIT_KEY, owner);
type UnitStorage = Pick<Storage, "getItem" | "setItem">;
export const validWeightUnit = (value: unknown): value is WeightUnit =>
  value === "kg" || value === "lb";
const KG_PER_LB = 0.45359237;

export function kgToLb(kg: number): number {
  return kg / KG_PER_LB;
}

export function lbToKg(lb: number): number {
  return lb * KG_PER_LB;
}

export function formatWeight(kg: number, unit: WeightUnit): string {
  if (!Number.isFinite(kg) || kg <= 0) return "—";
  return unit === "kg" ? `${formatDecimal(kg)} kg` : `${formatDecimal(kgToLb(kg))} lb`;
}

export function readLegacyWeightUnit(storage: UnitStorage): WeightUnit | null {
  const value = storage.getItem(LEGACY_WEIGHT_UNIT_KEY);
  return validWeightUnit(value) ? value : null;
}

export function readWeightUnitPreference(owner: string, storage: UnitStorage): WeightUnit | null {
  const value = storage.getItem(weightUnitKey(owner));
  if (value === null) return null;
  if (!validWeightUnit(value)) throw Error("Ungültige lokale Gewichtseinheit.");
  return value;
}

export function writeWeightUnitPreference(owner: string, value: unknown, storage: UnitStorage) {
  if (!owner || !validWeightUnit(value)) throw Error("Ungültige Gewichtseinheit.");
  storage.setItem(weightUnitKey(owner), value);
}
