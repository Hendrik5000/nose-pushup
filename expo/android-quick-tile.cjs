const fs = require("node:fs");
const path = require("node:path");
const { APP_ID, getAndroidBuildProfile } = require("./android-build-profile.cjs");
const { miraMarkPaths } = require("./android-mira-mark.cjs");
const SERVICE = ".AloMiraQuickTile";
function declaration() {
  return {
    $: {
      "android:name": SERVICE,
      "android:exported": "true",
      "android:permission": "android.permission.BIND_QUICK_SETTINGS_TILE",
      "android:label": "@string/alo_mira_tile_label",
      "android:icon": "@drawable/alo_mira_tile_icon",
    },
    "intent-filter": [
      { action: [{ $: { "android:name": "android.service.quicksettings.action.QS_TILE" } }] },
    ],
  };
}
function addQuickTile(doc, profile = getAndroidBuildProfile()) {
  if (!Array.isArray(doc?.application) || doc.application.length !== 1)
    throw Error("Review native quick tile app");
  const app = doc.application[0],
    services = app.service ?? [];
  const existing = services.filter((s) =>
    [SERVICE, APP_ID + SERVICE].includes(s.$?.["android:name"]),
  );
  if (
    existing.length > 1 ||
    existing.some((s) => JSON.stringify(s) !== JSON.stringify(declaration()))
  )
    throw Error("Unexpected native quick tile declaration");
  if (profile.emulator) {
    if (existing.length) app.service = services.filter((s) => s !== existing[0]);
    return;
  }
  if (!existing.length) (app.service ??= []).push(declaration());
}
function quickTileResources(profile = getAndroidBuildProfile()) {
  if (profile.emulator) return {};
  const header = '<?xml version="1.0" encoding="utf-8"?>\n';
  return {
    "drawable/alo_mira_tile_icon.xml":
      header +
      '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">' +
      miraMarkPaths() +
      "</vector>\n",
    "values/alo_mira_tile_strings.xml":
      header + '<resources><string name="alo_mira_tile_label">Mira öffnen</string></resources>\n',
  };
}
function installQuickTile(root, profile = getAndroidBuildProfile()) {
  const res = path.join(root, "app/src/main/res"),
    target = path.join(root, "app/src/main/java/app/lovable/nosypushup/AloMiraQuickTile.kt");
  const production = quickTileResources({ emulator: false });
  if (profile.emulator) {
    for (const name of Object.keys(production))
      if (fs.existsSync(path.join(res, name)))
        throw Error("Production quick tile resource exists in offline tree");
    if (fs.existsSync(target)) throw Error("Production quick tile source exists in offline tree");
    return;
  }
  for (const [name, content] of Object.entries(production)) {
    const file = path.join(res, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.existsSync(file) && fs.readFileSync(file, "utf8") !== content)
      throw Error("Unexpected existing native quick tile resource " + name);
    fs.writeFileSync(file, content, "utf8");
  }
  const src = fs.readFileSync(path.join(__dirname, "AloMiraQuickTile.kt"), "utf8");
  if (fs.existsSync(target) && fs.readFileSync(target, "utf8") !== src)
    throw Error("Unexpected existing native quick tile source");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, src, "utf8");
}
module.exports = { addQuickTile, quickTileResources, installQuickTile };
