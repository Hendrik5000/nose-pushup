export const NEONHAIN_MOD_MAX_BYTES = 1024;

const palettes = ["funkwerk", "hafenkante", "lindenring", "kupferviertel"] as const;
const layouts = ["track", "buttons"] as const;
const sign = /^[A-Za-z0-9ÄÖÜäöüßẞÉé]+(?:(?:[ -]| & )[A-Za-z0-9ÄÖÜäöüßẞÉé]+)*$/u;

export type NeonhainModPackage = Readonly<{
  version: 1;
  palette?: (typeof palettes)[number];
  signText?: string;
  layoutPreset?: (typeof layouts)[number];
}>;

function validField([key, value]: [string, unknown]): boolean {
  switch (key) {
    case "version":
      return value === 1;
    case "palette":
      return palettes.some((id) => id === value);
    case "signText":
      return typeof value === "string" && value.length <= 32 && sign.test(value);
    case "layoutPreset":
      return layouts.some((id) => id === value);
    default:
      return false;
  }
}

/** Validate the complete package before returning any cosmetic data. */
export function parseNeonhainModPackage(json: string): NeonhainModPackage {
  if (typeof json !== "string") throw new TypeError("JSON-Text erwartet.");
  if (
    json.length > NEONHAIN_MOD_MAX_BYTES ||
    new TextEncoder().encode(json).length > NEONHAIN_MOD_MAX_BYTES
  ) {
    throw new Error("Neonhain-Mod-Paket zu groß.");
  }

  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error("Ungültiges JSON.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data) || !Object.hasOwn(data, "version")) {
    throw new Error("Neonhain-Mod-Paket mit Version erwartet.");
  }

  const fields = Object.entries(data);
  // V1 is flat and no allowed string contains a colon. Extra separators reveal
  // duplicate keys (including escaped spellings) that JSON.parse would overwrite.
  if (
    fields.length < 2 ||
    fields.length !== json.split(":").length - 1 ||
    !fields.every(validField) ||
    // The only number in v1 is the literal 1. JSON.parse can round decimals to 1.
    !/:\s*1\s*[,}]/u.test(json)
  ) {
    throw new Error("Ungültige Version, Felder oder Werte im Neonhain-Mod-Paket.");
  }
  return Object.freeze(data) as NeonhainModPackage;
}
