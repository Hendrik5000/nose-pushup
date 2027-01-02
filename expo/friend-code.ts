/** Repeatable chance: the same text gives the same numbers on every device. */
export function chance(seed: string): () => number {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The end of a code only finds typing mistakes. Whoever wants to cheat can, so what comes by
 * message counts among friends and nowhere else.
 */
const check = (text: string) => {
  const next = chance(text);
  return Math.floor(next() * 36 ** 4).toString(36);
};
export const sealCode = (body: string) => `${body}-${check(body)}`;
export const isSealed = (code: string) =>
  check(code.slice(0, code.lastIndexOf("-"))) === code.slice(code.lastIndexOf("-") + 1);

/** A name as letters that every messenger leaves alone. */
export const nameToCode = (name: string) =>
  btoa(
    String.fromCharCode(
      ...new TextEncoder().encode(
        Array.from(name.trim() || "Alo")
          .slice(0, 14)
          .join(""),
      ),
    ),
  )
    .replaceAll("+", "_")
    .replaceAll("/", "-")
    .replace(/=+$/, "");
export function nameFromCode(code: string): string {
  try {
    const bytes = atob(code.replaceAll("-", "/").replaceAll("_", "+"));
    return (
      new TextDecoder("utf-8", { fatal: true })
        .decode(Uint8Array.from(bytes, (letter) => letter.charCodeAt(0)))
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e]/g, "")
        .trim()
    );
  } catch {
    return "";
  }
}
