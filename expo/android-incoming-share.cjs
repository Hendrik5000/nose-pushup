const { APP_ID, getAndroidBuildProfile } = require("./android-build-profile.cjs");
const CLASS = ".AloShareTextActivity";
const ACTIVITY = {
  $: {
    "android:name": CLASS,
    "android:exported": "true",
    "android:excludeFromRecents": "true",
    "android:noHistory": "true",
    "android:label": "Alo Sharebox",
  },
  "intent-filter": [
    {
      action: [{ $: { "android:name": "android.intent.action.SEND" } }],
      category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }],
      data: [{ $: { "android:mimeType": "text/plain" } }],
    },
  ],
};

const stable = (value) =>
  Array.isArray(value)
    ? value.map(stable)
    : value && typeof value === "object"
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, stable(value[key])]),
        )
      : value;
function matchesActivity(value) {
  const canonical = { ...value, $: { ...value.$, "android:name": CLASS } };
  return JSON.stringify(stable(canonical)) === JSON.stringify(stable(ACTIVITY));
}
function addIncomingShare(doc, profile = getAndroidBuildProfile()) {
  const app = doc?.application;
  if (!Array.isArray(app) || app.length !== 1) throw Error("Review native share application");
  const activities = (app[0].activity ??= []);
  const existing = activities.filter((item) =>
    [CLASS, APP_ID + CLASS].includes(item.$?.["android:name"]),
  );
  if (existing.length > 1 || (existing.length && !matchesActivity(existing[0])))
    throw Error("Review Android share target");
  if (profile.emulator) {
    app[0].activity = activities.filter((item) => !existing.includes(item));
  } else if (!existing.length) activities.push(JSON.parse(JSON.stringify(ACTIVITY)));
  return doc;
}

module.exports = { addIncomingShare };
