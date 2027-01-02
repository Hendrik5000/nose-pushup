const fs = require("node:fs");
const path = require("node:path");
const { APP_ID, getAndroidBuildProfile } = require("./android-build-profile.cjs");
const META = "android.app.shortcuts";
const RESOURCE = "@xml/alo_shortcuts";
const TARGET_CLASS = APP_ID + ".MainActivity";
const entries = Object.freeze([
  [
    "mira",
    "Mira",
    "Mira öffnen",
    '<path android:fillColor="#FFFFFF" android:pathData="M10,12h28a5,5 0,0 1,5 5v18a5,5 0,0 1,-5 5h-28a5,5 0,0 1,-5 -5v-18a5,5 0,0 1,5 -5z M24,6h4v6h-4z"/><path android:fillColor="#174B65" android:pathData="M15,21h5v9h-5z M28,21h5v9h-5z"/>',
  ],
  [
    "nexus",
    "Nexus",
    "Nexus öffnen",
    '<path android:fillColor="#FFFFFF" android:pathData="M24,8a16,16 0,1 0,0 32h6l9,5v-10a16,16 0,0 0,-15 -27z"/><path android:fillColor="#174B65" android:pathData="M14,18h20v4h-20z M14,26h14v4h-14z"/>',
  ],
  [
    "training",
    "Training",
    "Training öffnen",
    '<path android:fillColor="#FFFFFF" android:pathData="M4,18h6v12h-6z M12,12h6v24h-6z M20,20h8v8h-8z M30,12h6v24h-6z M38,18h6v12h-6z"/>',
  ],
  [
    "tools",
    "Werkzeuge",
    "Werkzeuge öffnen",
    '<path android:fillColor="#FFFFFF" android:pathData="M8,8h14v14h-14z M26,8h14v14h-14z M8,26h14v14h-14z M26,26h14v14h-14z"/>',
  ],
]);
const header = '<?xml version="1.0" encoding="utf-8"?>\n';
const xmlns = 'xmlns:android="http://schemas.android.com/apk/res/android"';

function addLauncherShortcuts(doc, profile = getAndroidBuildProfile()) {
  const app = doc?.application;
  if (!Array.isArray(app) || app.length !== 1) throw Error("Review native shortcut app");
  const isLauncher = (activity) =>
    (activity["intent-filter"] || []).some(
      (filter) =>
        (filter.action || []).some((a) => a.$?.["android:name"] === "android.intent.action.MAIN") &&
        (filter.category || []).some(
          (c) => c.$?.["android:name"] === "android.intent.category.LAUNCHER",
        ),
    );
  const launchers = (app[0].activity || []).filter(isLauncher);
  if (
    launchers.length !== 1 ||
    (app[0]["activity-alias"] || []).some(isLauncher) ||
    ![".MainActivity", TARGET_CLASS].includes(launchers[0].$?.["android:name"])
  )
    throw Error("Review native launcher activity before adding shortcuts");
  const launcher = launchers[0];
  const nodes = launcher["meta-data"] || [];
  const existing = nodes.filter((item) => item.$?.["android:name"] === META);
  if (
    existing.length > 1 ||
    existing.some(
      (item) => item.$?.["android:resource"] !== RESOURCE || Object.keys(item.$).length !== 2,
    )
  )
    throw Error("Unexpected native shortcut metadata");
  if (profile.emulator) {
    // The disposable offline APK must not expose production deep links.
    if (existing.length) launcher["meta-data"] = nodes.filter((item) => item !== existing[0]);
    return;
  }
  if (!existing.length)
    (launcher["meta-data"] ??= []).push({
      $: { "android:name": META, "android:resource": RESOURCE },
    });
}

function shortcutResources(profile = getAndroidBuildProfile()) {
  if (profile.emulator) return {};
  const out = {};
  out["xml/alo_shortcuts.xml"] =
    header +
    "<shortcuts " +
    xmlns +
    ">\n" +
    entries
      .map(
        ([id]) =>
          '  <shortcut android:shortcutId="alo_' +
          id +
          '" android:enabled="true" android:icon="@drawable/alo_shortcut_' +
          id +
          '" android:shortcutShortLabel="@string/alo_shortcut_' +
          id +
          '_short" android:shortcutLongLabel="@string/alo_shortcut_' +
          id +
          '_long">\n' +
          '    <intent android:action="android.intent.action.VIEW" android:targetPackage="' +
          APP_ID +
          '" android:targetClass="' +
          TARGET_CLASS +
          '" android:data="' +
          APP_ID +
          "://shortcut/" +
          id +
          '" />\n' +
          "  </shortcut>",
      )
      .join("\n") +
    "\n</shortcuts>\n";
  out["values/alo_shortcut_labels.xml"] =
    header +
    "<resources>\n" +
    entries
      .map(
        ([id, short, long]) =>
          '  <string name="alo_shortcut_' +
          id +
          '_short">' +
          short +
          "</string>\n" +
          '  <string name="alo_shortcut_' +
          id +
          '_long">' +
          long +
          "</string>",
      )
      .join("\n") +
    "\n</resources>\n";
  for (const [id, , , icon] of entries)
    out["drawable/alo_shortcut_" + id + ".xml"] =
      header +
      "<vector " +
      xmlns +
      ' android:width="48dp" android:height="48dp" android:viewportWidth="48" android:viewportHeight="48">\n' +
      '<path android:fillColor="#174B65" android:pathData="M24,0a24,24 0,1 0,0 48a24,24 0,1 0,0 -48z"/>\n' +
      icon +
      "\n</vector>\n";
  return out;
}

function installLauncherShortcutResources(root, profile = getAndroidBuildProfile()) {
  const res = path.join(root, "app/src/main/res");
  const production = shortcutResources({ emulator: false });
  if (profile.emulator) {
    for (const name of Object.keys(production))
      if (fs.existsSync(path.join(res, name)))
        throw Error("Use a fresh offline Android tree: launcher shortcut resource exists");
    return;
  }
  for (const [name, content] of Object.entries(production)) {
    const target = path.join(res, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (fs.existsSync(target) && fs.readFileSync(target, "utf8") !== content)
      throw Error("Unexpected existing native shortcut resource " + name);
    fs.writeFileSync(target, content, "utf8");
  }
}

module.exports = {
  addLauncherShortcuts,
  shortcutResources,
  installLauncherShortcutResources,
  META,
  RESOURCE,
};
