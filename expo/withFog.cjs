const {
  withAndroidManifest,
  withAppBuildGradle,
  withMainApplication,
} = require("expo/config-plugins");
const { configureAndroidGradle } = require("./android-build-profile.cjs");
const {
  addLauncherShortcuts,
  installLauncherShortcutResources,
} = require("./android-launcher-shortcuts.cjs");
const { addHomeWidget, installHomeWidget } = require("./android-home-widget.cjs");
const { addQuickTile, installQuickTile } = require("./android-quick-tile.cjs");
const { addIncomingShare } = require("./android-incoming-share.cjs");
const fs = require("node:fs"),
  path = require("node:path");
function install(src, root) {
  const dir = path.join(root, "app/src/main/java/app/lovable/nosypushup");
  installLauncherShortcutResources(root);
  installHomeWidget(root);
  installQuickTile(root);
  const licenses = path.join(root, "app/src/main/assets/alo-licenses");
  fs.mkdirSync(licenses, { recursive: true });
  fs.copyFileSync(
    path.join(__dirname, "licenses/LUCIDE-REACT-0.575.0.txt"),
    path.join(licenses, "lucide-react-0.575.0.txt"),
  );
  for (const [source, target] of [
    ["ZXING-LIBRARY-0.23.0.txt", "zxing-library-0.23.0.txt"],
    ["ZXING-TEXT-ENCODING-0.9.0.txt", "zxing-text-encoding-0.9.0.txt"],
    ["TS-CUSTOM-ERROR-3.3.1.txt", "ts-custom-error-3.3.1.txt"],
    ["PDF-LIB-NOTICES-1.17.1.txt", "pdf-lib-notices-1.17.1.txt"],
  ])
    fs.copyFileSync(path.join(__dirname, "licenses", source), path.join(licenses, target));
  fs.copyFileSync(path.join(__dirname, "FogPackage.kt"), path.join(dir, "FogPackage.kt"));
  fs.copyFileSync(path.join(__dirname, "SystemAlarm.kt"), path.join(dir, "SystemAlarm.kt"));
  fs.copyFileSync(path.join(__dirname, "BoardCanvas.kt"), path.join(dir, "BoardCanvas.kt"));
  fs.copyFileSync(path.join(__dirname, "HealthBridge.kt"), path.join(dir, "HealthBridge.kt"));
  fs.copyFileSync(
    path.join(__dirname, "WorkoutHealthExport.kt"),
    path.join(dir, "WorkoutHealthExport.kt"),
  );
  fs.copyFileSync(path.join(__dirname, "Metronome.kt"), path.join(dir, "Metronome.kt"));
  fs.copyFileSync(path.join(__dirname, "TextPicker.kt"), path.join(dir, "TextPicker.kt"));
  fs.copyFileSync(path.join(__dirname, "LiveTimerBridge.kt"), path.join(dir, "LiveTimerBridge.kt"));
  fs.copyFileSync(path.join(__dirname, "DeviceReminder.kt"), path.join(dir, "DeviceReminder.kt"));
  fs.copyFileSync(path.join(__dirname, "DeviceCheck.kt"), path.join(dir, "DeviceCheck.kt"));
  fs.copyFileSync(
    path.join(__dirname, "CapsuleDatePicker.kt"),
    path.join(dir, "CapsuleDatePicker.kt"),
  );
  fs.copyFileSync(path.join(__dirname, "IncomingShare.kt"), path.join(dir, "IncomingShare.kt"));
  fs.copyFileSync(path.join(__dirname, "ImageWorkshop.kt"), path.join(dir, "ImageWorkshop.kt"));
  fs.copyFileSync(path.join(__dirname, "PdfWorkshop.kt"), path.join(dir, "PdfWorkshop.kt"));
  fs.copyFileSync(path.join(__dirname, "DeviceHaptics.kt"), path.join(dir, "DeviceHaptics.kt"));
  const anchor = "PackageList(this).packages.apply {";
  if (!src.includes(anchor)) throw Error("Expo Android package registration changed");
  return src.includes("add(FogPackage())")
    ? src
    : src.replace(anchor, anchor + "\n              add(FogPackage())");
}
const permissions = [
  "STEPS",
  "ACTIVE_CALORIES_BURNED",
  "SLEEP",
  "HEART_RATE",
  "DISTANCE",
  "EXERCISE",
  "WEIGHT",
].map((n) => "android.permission.health.READ_" + n);
const activityName = ".HealthUsageActivity";
function addHealth(doc) {
  const uses = (doc["uses-permission"] ??= []);
  for (const name of [
    ...permissions,
    "android.permission.health.WRITE_EXERCISE",
    "com.android.alarm.permission.SET_ALARM",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.POST_PROMOTED_NOTIFICATIONS",
  ])
    if (!uses.some((item) => item.$["android:name"] === name))
      uses.push({ $: { "android:name": name } });
  const activities = doc.application[0].activity;
  if (!activities.some((item) => item.$["android:name"] === activityName))
    activities.push({
      $: {
        "android:name": activityName,
        "android:exported": "true",
        "android:permission": "android.permission.START_VIEW_PERMISSION_USAGE",
      },
      "intent-filter": [
        {
          action: [{ $: { "android:name": "android.intent.action.VIEW_PERMISSION_USAGE" } }],
          category: [{ $: { "android:name": "android.intent.category.HEALTH_PERMISSIONS" } }],
        },
      ],
    });
  const receivers = (doc.application[0].receiver ??= []);
  const reminder = ".AloDeviceReminderReceiver";
  const existing = receivers.filter((item) => item.$?.["android:name"] === reminder);
  if (
    existing.length > 1 ||
    existing.some((item) => item.$?.["android:exported"] !== "false" || item["intent-filter"])
  )
    throw Error("Review native device reminder receiver");
  if (!existing.length)
    receivers.push({ $: { "android:name": reminder, "android:exported": "false" } });
  return doc;
}
module.exports = (config) => {
  config = withAndroidManifest(config, (mod) => {
    addHealth(mod.modResults.manifest);
    addLauncherShortcuts(mod.modResults.manifest);
    addHomeWidget(mod.modResults.manifest);
    addQuickTile(mod.modResults.manifest);
    addIncomingShare(mod.modResults.manifest);
    return mod;
  });
  config = withAppBuildGradle(config, (mod) => {
    mod.modResults.contents = configureAndroidGradle(mod.modResults.contents);
    return mod;
  });
  return withMainApplication(config, (mod) => {
    mod.modResults.contents = install(mod.modResults.contents, mod.modRequest.platformProjectRoot);
    return mod;
  });
};
if (require.main === module) {
  const manifest = "android/app/src/main/AndroidManifest.xml";
  const xml = require("xml2js");
  const parsed = new xml.Parser();
  parsed.parseString(fs.readFileSync(manifest, "utf8"), (error, data) => {
    if (error) throw error;
    addHealth(data.manifest);
    addLauncherShortcuts(data.manifest);
    addHomeWidget(data.manifest);
    addQuickTile(data.manifest);
    addIncomingShare(data.manifest);
    fs.writeFileSync(manifest, new xml.Builder({ headless: true }).buildObject(data) + "\n");
  });
  const app = "android/app/build.gradle";
  fs.writeFileSync(app, configureAndroidGradle(fs.readFileSync(app, "utf8")));
  const main = "android/app/src/main/java/app/lovable/nosypushup/MainApplication.kt";
  fs.writeFileSync(main, install(fs.readFileSync(main, "utf8"), "android"));
}
