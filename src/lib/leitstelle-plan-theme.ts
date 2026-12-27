export type LeitstellePlanTheme = "light" | "dark";

/** Use Alo's computed single-color scheme; system preference is only a fallback. */
export function resolveLeitstellePlanTheme(
  rootScheme: string,
  systemDark: boolean,
): LeitstellePlanTheme {
  const tokens = rootScheme.trim().toLowerCase().split(/\s+/);
  const light = tokens.includes("light");
  const dark = tokens.includes("dark");
  if (light !== dark) return light ? "light" : "dark";
  return systemDark ? "dark" : "light";
}
