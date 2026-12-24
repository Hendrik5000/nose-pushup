export const NEONHAIN_FACE_COLORS = {
  skin: ["#e0b99a", "#cfa984", "#a87457", "#795444", "#55372d"],
  hair: ["#312726", "#694a30", "#b08a55", "#292d36", "#b5afb0"],
  iris: ["#422c25", "#6c593e", "#427087", "#51775a", "#38363b"],
} as const;
export const NEONHAIN_FACE_SLIDERS = [
  "headWidth",
  "headHeight",
  "jaw",
  "eyes",
  "nose",
  "mouth",
] as const;
export type NeonhainFace = {
  skin: string;
  hair: string;
  iris: string;
} & Record<(typeof NEONHAIN_FACE_SLIDERS)[number], number>;

export const NEONHAIN_FACE_DEFAULT: NeonhainFace = {
  skin: "#cfa984",
  hair: "#312726",
  iris: "#422c25",
  headWidth: 100,
  headHeight: 100,
  jaw: 100,
  eyes: 100,
  nose: 100,
  mouth: 100,
};

/** Only fixed palette values and bounded integer geometry are accepted. */
export function parseNeonhainFace(value: unknown): NeonhainFace | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const result = { ...NEONHAIN_FACE_DEFAULT };
  for (const key of ["skin", "hair", "iris"] as const) {
    const color = raw[key];
    if (
      typeof color !== "string" ||
      !(NEONHAIN_FACE_COLORS[key] as readonly string[]).includes(color)
    )
      return null;
    result[key] = color;
  }
  for (const key of NEONHAIN_FACE_SLIDERS) {
    const number = raw[key];
    if (typeof number !== "number" || !Number.isInteger(number) || number < 80 || number > 120)
      return null;
    result[key] = number;
  }
  return result;
}
