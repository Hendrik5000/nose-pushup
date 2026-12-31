/** Nexus audio/video calls are globally paused (including guests and admins).
 *  Keep in sync with public/sw.js and the dedicated database lock migration.
 *  Reopening requires a reviewed backend migration as well as a new deployment.
 *  Voice messages and Mira's independent speech features are not part of this gate.
 */
export const NEXUS_CALLS_ENABLED = false;
export const NEXUS_CALLS_DISABLED_MESSAGE =
  "Sprach- und Videoanrufe in Nexus sind vorübergehend deaktiviert.";
