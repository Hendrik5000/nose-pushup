/** The old dashboard entry, including saved Dashboard or GTA defaults, always opens Mira.
 * Stored app and game data are untouched and explicit links to other apps remain valid.
 */
export function getAloStartRedirect(pathname: string): "/ai" | null {
  return pathname === "/" ? "/ai" : null;
}
