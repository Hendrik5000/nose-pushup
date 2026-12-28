import { places } from "@/lib/gta6-places";

export type LocalMode = "gta" | "actions";

/** Questions Mira answers on the device, without an AI service. */
export function localIntent(text: string): LocalMode | null {
  if (/\b(dunkelmodus|hellmodus|dark mode|light mode)\b|notiz.*aufgabe|aufgabe.*notiz/i.test(text))
    return "actions";
  if (
    /\b(gta\s*(vi|6)?|leonida|vice city|grassrivers|port gellhorn|mount kalaga)\b/i.test(text) ||
    places.some((p) => text.toLowerCase().includes(p.name.toLowerCase()))
  )
    return "gta";
  return null;
}
