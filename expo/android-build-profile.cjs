// Build-only profiles. Default remains the original ARM64 production-shaped test package.
const APP_ID = "app.lovable.nosypushup";
const EMULATOR_PROFILE = "emulator-x86_64";
const profiles = Object.freeze({
  arm64: Object.freeze({ abi: "arm64-v8a", appId: APP_ID, emulator: false }),
  [EMULATOR_PROFILE]: Object.freeze({
    abi: "x86_64",
    appId: APP_ID + ".emulator",
    emulator: true,
  }),
});
function getAndroidBuildProfile(value = process.env.ALO_ANDROID_BUILD_PROFILE || "arm64") {
  if (!Object.hasOwn(profiles, value)) throw Error("Unknown Android build profile");
  return profiles[value];
}

function configureAndroidGradle(src, profile = getAndroidBuildProfile()) {
  const marker = "defaultConfig {";
  const filter = 'ndk { abiFilters "' + profile.abi + '" }';
  if (!src.includes(marker)) throw Error("Android defaultConfig not found");

  // Exactly the previous ARM64 path, with no change to application ID or signing.
  if (!profile.emulator) {
    if (src.includes(APP_ID + ".emulator"))
      throw Error("Use a fresh production checkout, not an emulator Gradle tree");
    return src.includes(filter) ? src : src.replace(marker, marker + "\n        " + filter);
  }

  // Expo generates the original namespace for the Kotlin source files. Only change
  // applicationId, not namespace or any signing block. Require one known anchor.
  const applicationIds = [...src.matchAll(/^([ \t]*)applicationId\s+(["'])([^"']+)\2[ \t]*$/gm)];
  if (applicationIds.length !== 1) throw Error("Android applicationId anchor changed");
  const [whole, indent, quote, id] = applicationIds[0];
  if (id !== APP_ID && id !== profile.appId) throw Error("Unexpected Android applicationId");
  if (!/^\s*namespace\s+["']app\.lovable\.nosypushup["']\s*$/m.test(src))
    throw Error("Android namespace changed");
  const filters = [...src.matchAll(/ndk\s*\{\s*abiFilters\s+[^}]+\}/g)].map((m) => m[0]);
  if (filters.length > 1 || (filters.length === 1 && filters[0] !== filter))
    throw Error("Use a fresh emulator checkout; an incompatible ABI filter exists");
  const isolated = src.replace(whole, indent + "applicationId " + quote + profile.appId + quote);
  return filters.length ? isolated : isolated.replace(marker, marker + "\n        " + filter);
}
module.exports = { APP_ID, EMULATOR_PROFILE, getAndroidBuildProfile, configureAndroidGradle };
