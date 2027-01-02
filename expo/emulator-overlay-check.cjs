const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { addLauncherShortcuts, shortcutResources } = require("./android-launcher-shortcuts.cjs");
const { addHomeWidget, widgetResources, installHomeWidget } = require("./android-home-widget.cjs");
const { addQuickTile, quickTileResources, installQuickTile } = require("./android-quick-tile.cjs");
const { addIncomingShare } = require("./android-incoming-share.cjs");
const { body, spark, miraMarkPaths } = require("./android-mira-mark.cjs");

const {
  APP_ID,
  EMULATOR_PROFILE,
  getAndroidBuildProfile,
  configureAndroidGradle,
} = require("./android-build-profile.cjs");
const {
  BLOCKED_PERMISSIONS,
  prepareEmulatorOverlay,
  isolateEmulatorExternalNavigation,
  isolateMiraLiveStatus,
  readEmulatorSources,
  isolateEmulatorManifest,
} = require("./prepare-emulator.cjs");

const gradle = [
  "android {",
  '    namespace "app.lovable.nosypushup"',
  "    defaultConfig {",
  "        applicationId 'app.lovable.nosypushup'",
  "        versionCode 1",
  "    }",
  "    signingConfigs { debug { keyAlias 'androiddebugkey' } }",
  "}",
].join("\n");
const arm = getAndroidBuildProfile("arm64");
const emulator = getAndroidBuildProfile(EMULATOR_PROFILE);
const oldOutput = gradle.replace(
  "defaultConfig {",
  'defaultConfig {\n        ndk { abiFilters "arm64-v8a" }',
);
assert.equal(configureAndroidGradle(gradle, arm), oldOutput, "ARM64 path is byte-identical");
assert.equal(configureAndroidGradle(oldOutput, arm), oldOutput);
const shareManifest = { application: [{ activity: [] }] };
addIncomingShare(shareManifest, arm);
const shareEntry = shareManifest.application[0].activity[0];
assert.equal(shareEntry.$["android:exported"], "true");
assert.equal(shareEntry.$["android:noHistory"], "true");
assert.equal(shareEntry["intent-filter"][0].data[0].$["android:mimeType"], "text/plain");
assert.equal(
  shareEntry["intent-filter"][0].action[0].$["android:name"],
  "android.intent.action.SEND",
);
addIncomingShare(shareManifest, arm);
assert.equal(shareManifest.application[0].activity.length, 1);
const tamperedShare = JSON.parse(JSON.stringify(shareManifest));
tamperedShare.application[0].activity[0]["intent-filter"][0].data[0].$["android:mimeType"] = "*/*";
assert.throws(() => addIncomingShare(tamperedShare, arm), /Review Android share target/);
addIncomingShare(shareManifest, emulator);
assert.deepEqual(shareManifest.application[0].activity, []);
const x86 = configureAndroidGradle(gradle, emulator);
assert.match(x86, /namespace "app\.lovable\.nosypushup"/);
assert.match(x86, /applicationId 'app\.lovable\.nosypushup\.emulator'/);
assert.match(x86, /abiFilters "x86_64"/);
assert.doesNotMatch(x86, /arm64-v8a/);
assert.match(x86, /keyAlias 'androiddebugkey'/);
assert.equal(configureAndroidGradle(x86, emulator), x86);
assert.throws(() => configureAndroidGradle(oldOutput, emulator));
assert.throws(() => configureAndroidGradle(x86, arm));
assert.throws(() => configureAndroidGradle(gradle.replace("namespace", "missing"), emulator));
assert.throws(() => configureAndroidGradle(gradle.replace("applicationId", "missing"), emulator));
assert.throws(() => getAndroidBuildProfile("typo"));

const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");
const config = JSON.parse(read("app.json"));
const index = read("index.js");
const mira = read("mira-request.ts");
const preferences = read("Preferences.js");
const before = JSON.stringify(config);
const overlay = prepareEmulatorOverlay(config, index, mira, 123, preferences);
assert.equal(JSON.stringify(config), before, "Never mutate the production app config");
assert.equal(config.expo.android.package, APP_ID);
assert.equal(overlay.config.expo.android.package, APP_ID, "Kotlin namespace stays original");
assert.equal(overlay.config.expo.scheme, emulator.appId);
assert.equal(overlay.config.expo.android.versionCode, 40000123);
assert.equal(overlay.config.expo.version, config.expo.version + "-emulator.123");
for (const permission of BLOCKED_PERMISSIONS)
  assert(overlay.config.expo.android.blockedPermissions.includes(permission));
assert(overlay.index.includes("<Shell "));
assert(overlay.index.includes("uid={REVIEW_UID}"));
assert(overlay.index.includes("Offline-UI-Vorschau öffnen"));
assert(!overlay.index.includes("signInWithOAuth("));
assert(!overlay.index.includes("openAuthSessionAsync("));
assert(!overlay.index.includes("db.auth[mode]("));
assert(!overlay.index.includes("registerRootComponent(App);"));
assert(overlay.index.includes("registerRootComponent(EmulatorReviewApp);"));
assert(!overlay.mira.includes("/native/mira"));
assert(!overlay.mira.includes("Authorization:"));
assert(overlay.mira.includes("Keine KI-Anfragen"));
assert(overlay.client.includes("createReviewDb"));
assert(!overlay.client.includes("supabase"));
assert(!overlay.preferences.includes("supabase.co/storage/"));
assert(!overlay.preferences.includes("source={{ uri: url }}"));
assert(overlay.preferences.includes("function Avatar({ name, size = 48, neutral = false })"));
assert(overlay.preferences.includes('backgroundColor: neutral ? "#242424" : "#334963"'));
assert(overlay.index.includes('accountContact="browser-test@example.test"'));
assert.throws(() =>
  prepareEmulatorOverlay(
    config,
    index,
    mira,
    123,
    preferences.replace(
      "source={{ uri: url }}",
      'source={{ uri: "https://example.invalid/leak" }}',
    ),
  ),
);
assert(overlay.preferences.includes('Array.from(name || "A")[0].toUpperCase()'));
assert.throws(() =>
  prepareEmulatorOverlay(
    config,
    index,
    mira,
    123,
    preferences.replace("function Avatar", "function Renamed"),
  ),
);
assert.throws(() => prepareEmulatorOverlay(overlay.config, index, mira, 123, preferences));
assert.throws(() => prepareEmulatorOverlay(config, index, mira, "123;ls", preferences));
assert.throws(() =>
  prepareEmulatorOverlay(
    config,
    index.replace("registerRootComponent(App);", ""),
    mira,
    123,
    preferences,
  ),
);

// Check all actual application sources, not stand-ins for the News/Answer handlers.
const sources = readEmulatorSources();
const offlineSources = {
  ...sources,
  "index.js": overlay.index,
  "Preferences.js": overlay.preferences,
  "mira-request.ts": overlay.mira,
  "client.js": overlay.client,
};
const guarded = isolateEmulatorExternalNavigation(offlineSources);
assert.deepEqual(
  Object.keys(guarded)
    .filter((file) => guarded[file] !== offlineSources[file])
    .sort(),
  [
    "AloMiraQuickTile.kt",
    "AloQuickAccessWidget.kt",
    "Answer.js",
    "DeviceHaptics.kt",
    "DeviceReminder.kt",
    "Health.js",
    "ImageWorkshop.kt",
    "IncomingShare.kt",
    "LiveTimerBridge.kt",
    "Mira.js",
    "NativeAxoBakeryLinks.js",
    "NativeMiraLiveStatus.js",
    "NativeNotificationSettings.js",
    "NativePrivacy.js",
    "News.js",
    "PdfWorkshop.kt",
    "Preferences.js",
    "Program.js",
    "SystemAlarm.kt",
    "WorkoutHealthExport.kt",
    "index.js",
    "more-data.js",
    "native-haptic-bridge.js",
    "native-image-workshop-bridge.js",
    "native-launcher-linking.js",
    "native-mira-live-status.js",
    "native-pdf-bridge.js",
    "native-system-alarm-bridge.js",
    "native-workout-health-bridge.js",
  ],
);
for (const file of ["Answer.js", "News.js", "Health.js", "NativeAxoBakeryLinks.js"])
  assert(guarded[file].includes('import { Linking } from "./emulator-external-navigation";'));
for (const file of ["Mira.js", "NativePrivacy.js", "Program.js"])
  assert(guarded[file].includes('import { Share } from "./emulator-external-navigation";'));
assert(
  guarded["index.js"].includes(
    'import { WebBrowser as Browser } from "./emulator-external-navigation";',
  ),
);
assert(!guarded["index.js"].includes("openAuthSessionAsync("));
assert(guarded["native-launcher-linking.js"].includes("getInitialURL: async () => null"));
assert(!guarded["native-launcher-linking.js"].includes('from "react-native"'));
assert.equal(guarded["AloQuickAccessWidget.kt"], "package app.lovable.nosypushup\n");
assert.equal(guarded["DeviceCheck.kt"], offlineSources["DeviceCheck.kt"]);
assert(guarded["IncomingShare.kt"].includes('override fun getName() = "AloIncomingShare"'));
assert(guarded["IncomingShare.kt"].includes("promise.resolve(false)"));
assert(!guarded["IncomingShare.kt"].includes("AloShareTextActivity"));
assert(!guarded["IncomingShare.kt"].includes("startActivity"));
assert.equal(
  guarded["native-incoming-share-bridge.js"],
  offlineSources["native-incoming-share-bridge.js"],
);
for (const file of ["IncomingShare.kt", "native-incoming-share-bridge.js"])
  assert.throws(
    () =>
      isolateEmulatorExternalNavigation({
        ...offlineSources,
        [file]: offlineSources[file] + "// unreviewed",
      }),
    /Review native incoming share source/,
  );

assert(guarded["ImageWorkshop.kt"].includes('override fun getName() = "AloImageWorkshop"'));
assert(guarded["ImageWorkshop.kt"].includes("result.resolve(false)"));
assert(guarded["ImageWorkshop.kt"].includes("fun exportCropImage"));
assert(guarded["ImageWorkshop.kt"].includes("fun exportQrImage"));
assert(!guarded["ImageWorkshop.kt"].includes("alo_qr_document_export_v1"));
assert(!guarded["ImageWorkshop.kt"].includes("fun pickCodeImage"));
assert(!guarded["ImageWorkshop.kt"].includes("alo_code_image_read_v1"));
assert(!guarded["ImageWorkshop.kt"].includes("startActivity"));
assert(!guarded["ImageWorkshop.kt"].includes("openInputStream"));
assert(!guarded["ImageWorkshop.kt"].includes("openOutputStream"));
assert(!guarded["ImageWorkshop.kt"].includes("ALO_IMAGE_WORKSHOP_NATIVE_PICKER_V1"));
assert(!guarded["native-image-workshop-bridge.js"].includes("NativeModules"));
for (const file of ["ImageWorkshop.kt", "native-image-workshop-bridge.js"])
  assert.throws(
    () =>
      isolateEmulatorExternalNavigation({
        ...offlineSources,
        [file]: offlineSources[file] + "// unreviewed",
      }),
    /Review native image workshop source/,
  );
assert(guarded["PdfWorkshop.kt"].includes('override fun getName() = "AloPdfWorkshop"'));
assert(guarded["PdfWorkshop.kt"].includes("result.resolve(false)"));
assert(guarded["PdfWorkshop.kt"].includes("fun exportPdf"));
for (const s of [
  "startActivity",
  "openInputStream",
  "openOutputStream",
  "ALO_PDF_WORKSHOP_NATIVE_EXPORT_V1",
])
  assert(!guarded["PdfWorkshop.kt"].includes(s));
assert(!guarded["native-pdf-bridge.js"].includes("NativeModules"));
for (const file of ["PdfWorkshop.kt", "native-pdf-bridge.js"])
  assert.throws(
    () =>
      isolateEmulatorExternalNavigation({
        ...offlineSources,
        [file]: offlineSources[file] + "// unreviewed",
      }),
    /Review native PDF workshop source/,
  );
assert(guarded["DeviceHaptics.kt"].includes('override fun getName() = "AloDeviceHaptics"'));
assert(guarded["DeviceHaptics.kt"].includes("result.resolve(false)"));
assert(!guarded["DeviceHaptics.kt"].includes("performHapticFeedback"));
assert(!guarded["DeviceHaptics.kt"].includes("ALO_NATIVE_HAPTIC_INPUT_V1"));
assert(!guarded["native-haptic-bridge.js"].includes("NativeModules"));
for (const file of ["DeviceHaptics.kt", "native-haptic-bridge.js"])
  assert.throws(
    () =>
      isolateEmulatorExternalNavigation({
        ...offlineSources,
        [file]: offlineSources[file] + "// unreviewed",
      }),
    /Review native haptic source/,
  );
assert(
  guarded["WorkoutHealthExport.kt"].includes('override fun getName() = "AloWorkoutHealthExport"'),
);
assert(guarded["WorkoutHealthExport.kt"].includes("result.resolve(false)"));
assert(!guarded["WorkoutHealthExport.kt"].includes("insertRecords"));
assert(!guarded["WorkoutHealthExport.kt"].includes("alo.health.workout.export.v1"));
assert(!guarded["native-workout-health-bridge.js"].includes("NativeModules"));
for (const file of ["WorkoutHealthExport.kt", "native-workout-health-bridge.js"])
  assert.throws(
    () =>
      isolateEmulatorExternalNavigation({
        ...offlineSources,
        [file]: offlineSources[file] + "// unreviewed",
      }),
    /Review native workout export source/,
  );
assert(guarded["SystemAlarm.kt"].includes('override fun getName() = "AloSystemAlarm"'));
assert(guarded["SystemAlarm.kt"].includes("result.resolve(false)"));
assert(!guarded["SystemAlarm.kt"].includes("startActivity"));
assert(!guarded["SystemAlarm.kt"].includes("AlarmClock"));
assert(!guarded["native-system-alarm-bridge.js"].includes("NativeModules"));
for (const file of ["SystemAlarm.kt", "native-system-alarm-bridge.js"])
  assert.throws(
    () =>
      isolateEmulatorExternalNavigation({
        ...offlineSources,
        [file]: offlineSources[file] + "// unreviewed",
      }),
    /Review native system alarm source/,
  );
assert.equal(guarded["CapsuleDatePicker.kt"], offlineSources["CapsuleDatePicker.kt"]);
assert.equal(
  guarded["native-capsule-date-bridge.js"],
  offlineSources["native-capsule-date-bridge.js"],
);
for (const file of ["CapsuleDatePicker.kt", "native-capsule-date-bridge.js"])
  assert.throws(
    () =>
      isolateEmulatorExternalNavigation({
        ...offlineSources,
        [file]: offlineSources[file] + "// unreviewed",
      }),
    /Review local capsule date picker/,
  );

assert(guarded["NativeConnectionCheck.js"].includes("NativeModules.AloDeviceCheck"));
assert.throws(
  () =>
    isolateEmulatorExternalNavigation({
      ...offlineSources,
      "DeviceCheck.kt": offlineSources["DeviceCheck.kt"] + "// unreviewed",
    }),
  /Review native device status source/,
);
assert.throws(
  () =>
    isolateEmulatorExternalNavigation({
      ...offlineSources,
      "NativeConnectionCheck.js":
        offlineSources["NativeConnectionCheck.js"] + "\nNativeModules.AloDeviceCheck.other()",
    }),
  /Review native device status binding/,
);
assert.equal(guarded["AloMiraQuickTile.kt"], "package app.lovable.nosypushup\n");
assert.throws(
  () =>
    isolateEmulatorExternalNavigation({
      ...offlineSources,
      "AloMiraQuickTile.kt": offlineSources["AloMiraQuickTile.kt"] + "// unreviewed",
    }),
  /Review native quick tile source/,
);

assert.throws(
  () =>
    isolateEmulatorExternalNavigation({
      ...offlineSources,
      "AloQuickAccessWidget.kt": offlineSources["AloQuickAccessWidget.kt"] + "// unreviewed change",
    }),
  /Review native widget source/,
);
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "native-launcher-linking.js":
      offlineSources["native-launcher-linking.js"] + '\nLinking.openURL("https://example.test")',
  }),
);

assert(guarded["News.js"].includes("Linking.openURL(codeNewsSource(item.pr))"));
assert(guarded["NativeAxoBakeryLinks.js"].includes("Linking.openURL(link.href)"));
assert(
  !guarded["NativeAxoBakeryLinks.js"].includes(
    'import { Linking, useWindowDimensions } from "react-native";',
  ),
);
for (const file of ["NativeAxoBakeryLinks.js", "axo-bakery-links.ts"])
  assert.throws(
    () =>
      isolateEmulatorExternalNavigation({
        ...offlineSources,
        [file]: offlineSources[file] + "// unreviewed",
      }),
    /Review native Axo external links/,
  );

assert(guarded["Answer.js"].includes("Linking.openURL(url.href)"));
assert(guarded["Health.js"].includes("Linking.sendIntent("));
assert(guarded["Mira.js"].includes("Share.share("));
assert(guarded["Program.js"].includes("Share.share("));
assert(guarded["NativePrivacy.js"].includes("Share.share("));
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "NativePrivacy.js": offlineSources["NativePrivacy.js"].replace(
      'import { Share } from "react-native";',
      'import { Share, Linking } from "react-native";',
    ),
  }),
);
assert(
  guarded["Preferences.js"].includes(
    'import { Linking, Share } from "./emulator-external-navigation";',
  ),
);
assert(!guarded["more-data.js"].includes("./sports-fetch"));
assert.equal(guarded["Theme.js"], sources["Theme.js"]);
assert(BLOCKED_PERMISSIONS.includes("android.permission.POST_PROMOTED_NOTIFICATIONS"));
assert(BLOCKED_PERMISSIONS.includes("android.permission.health.WRITE_EXERCISE"));
assert(BLOCKED_PERMISSIONS.includes("com.android.alarm.permission.SET_ALARM"));
for (const type of ["HEART_RATE", "DISTANCE", "EXERCISE", "WEIGHT"])
  assert(BLOCKED_PERMISSIONS.includes("android.permission.health.READ_" + type));
assert(guarded["LiveTimerBridge.kt"].includes('!context.packageName.endsWith(".emulator")'));
assert(guarded["NativeLiveRestTimer.js"].includes("NativeModules.AloLiveTimer"));
assert(guarded["NativeMiraLiveStatus.js"].includes("control: null"));
assert(!guarded["NativeMiraLiveStatus.js"].includes("NativeModules"));
assert(!guarded["NativeMiraLiveStatus.js"].includes("PermissionsAndroid"));
assert(guarded["native-mira-live-status.js"].includes("Offline-UI-Test"));
for (const marker of [
  "showMiraLiveStatus",
  "getMiraLiveReadiness",
  "openMiraLiveSettings",
  "cancelMiraLiveStatus",
  "getMiraLiveStatus",
  "alo_mira_live",
  "miraLifecycle",
])
  assert(!guarded["LiveTimerBridge.kt"].includes(marker), "Production Mira Live bridge leaked");
for (const file of ["NativeMiraLiveStatus.js", "native-mira-live-status.js", "LiveTimerBridge.kt"])
  assert.throws(() =>
    isolateMiraLiveStatus({
      ...offlineSources,
      [file]: offlineSources[file] + "\n// unreviewed change",
    }),
  );
assert(!guarded["LiveTimerBridge.kt"].includes("context.startActivity(intent)"));
assert(!guarded["LiveTimerBridge.kt"].includes("context.startActivity(promotionIntent)"));
assert(!guarded["LiveTimerBridge.kt"].includes("ACTION_APP_NOTIFICATION_PROMOTION_SETTINGS"));
assert(guarded["LiveTimerBridge.kt"].includes("fun openLiveUpdateSettings"));
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "LiveTimerBridge.kt": offlineSources["LiveTimerBridge.kt"].replace(
      "context.startActivity(promotionIntent)",
      "context.startActivity(other)",
    ),
  }),
);

assert(!guarded["DeviceReminder.kt"].includes("setAndAllowWhileIdle("));
assert(guarded["DeviceReminder.kt"].includes('throw IllegalStateException("Offline-UI-Test")'));
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "DeviceReminder.kt": offlineSources["DeviceReminder.kt"].replace(
      "setAndAllowWhileIdle",
      "setExact",
    ),
  }),
);
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "DeviceReminder.kt":
      offlineSources["DeviceReminder.kt"] + "\nalarms(context).setExact(2, 1, pending)",
  }),
);

assert(guarded["LiveTimerBridge.kt"].includes("fun openNotificationSettings"));
assert(guarded["LiveTimerBridge.kt"].includes("fun openDeviceReminderChannelSettings"));
assert(!guarded["LiveTimerBridge.kt"].includes("ACTION_CHANNEL_NOTIFICATION_SETTINGS"));
assert(
  guarded["LiveTimerBridge.kt"].includes(
    "openOwnNotificationSettings(DeviceReminder.CHANNEL, promise)",
  ),
);
assert(offlineSources["DeviceReminder.kt"].includes('const val CHANNEL = "alo_device_reminders"'));
assert(
  offlineSources["LiveTimerBridge.kt"].includes(
    "manager.getNotificationChannel(targetChannel) == null",
  ),
);
assert(guarded["NativeNotificationSettings.js"].includes("const bridge = null;"));
assert(!guarded["NativeNotificationSettings.js"].includes("PermissionsAndroid"));
assert(!guarded["NativeNotificationSettings.js"].includes("NativeModules"));
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "LiveTimerBridge.kt": offlineSources["LiveTimerBridge.kt"].replace(
      "context.startActivity(intent)",
      "context.startActivity(other)",
    ),
  }),
);
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "LiveTimerBridge.kt": offlineSources["LiveTimerBridge.kt"] + "\ncontext.startActivity(other)",
  }),
);
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "NativeNotificationSettings.js": offlineSources["NativeNotificationSettings.js"].replace(
      "NativeModules?.AloLiveTimer",
      "NativeModules?.Other",
    ),
  }),
);
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "NativeNotificationSettings.js":
      offlineSources["NativeNotificationSettings.js"] + "\nNativeModules.Other.x()",
  }),
);

assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "unreviewed.js":
      'import { NativeModules } from "react-native"; NativeModules.AloLiveTimer.showCountdown("other", 100);',
  }),
);

assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "Workout.js": 'NativeModules.AloLiveTimer.showCountdown("other", 100);',
  }),
);
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "NativeLiveRestTimer.js": 'NativeModules.AloWorkoutMotion.start("other", 3);',
  }),
);
assert.equal(guarded["TextPicker.kt"], sources["TextPicker.kt"]);
assert.equal(guarded["Library.js"], sources["Library.js"]);
assert.equal(sources["News.js"], read("News.js"));
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "News.js": offlineSources["News.js"].replace(
      "Linking, useWindowDimensions",
      "Linking as L, useWindowDimensions",
    ),
  }),
);
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "Workout.js": "NativeModules.AloWorkoutMotion.openURL('https://example.test')",
  }),
);
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "NativeTrainingExtras.js": "NativeModules.AloMetronome.openURL()",
  }),
);
for (const [file, command] of [
  ["NativeTrainingExtras.js", 'NativeModules.AloLiveTimer.showCountdown("other", 100);'],
  ["NativeLiveRestTimer.js", 'NativeModules.AloMetronome.start("other", 90, 4);'],
  ["Workout.js", 'NativeModules.AloMetronome.start("other", 90, 4);'],
  ["NativeTrainingExtras.js", 'NativeModules.AloWorkoutMotion.start("other", 3);'],
  ["Other.js", 'NativeModules.AloMetronome.start("other", 90, 4);'],
])
  assert.throws(() => isolateEmulatorExternalNavigation({ ...offlineSources, [file]: command }));
for (const unreviewed of [
  'NativeModules.AloWorkoutMotion.start("other",3);',
  'import { Linking as L } from "react-native";',
  'import{Linking}from"react-native"',
  'import { NativeModules as NM } from "react-native";',
  'import * as RN from "react-native";',
  'import * as Browser from "expo-web-browser";',
  'import * as Links from "expo-linking";',
  'import { requireNativeModule } from "expo-modules-core";',
  'const RN = require("react-native");',
  'import { NativeModules } from "react-native";\nNativeModules.IntentAndroid.openURL("https://example.test");',
  'import { NativeModules } from "react-native";\nNativeModules.AloHealth.readToday(); NativeModules.IntentAndroid.openURL("https://example.test");',
])
  assert.throws(() =>
    isolateEmulatorExternalNavigation({ ...offlineSources, "Unreviewed.js": unreviewed }),
  );
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "Unreviewed.kt": "context.startActivity(Intent(Intent.ACTION_VIEW))",
  }),
);
assert.throws(() =>
  isolateEmulatorExternalNavigation({
    ...offlineSources,
    "TextPicker.kt": sources["TextPicker.kt"].replace("ACTION_OPEN_DOCUMENT", "ACTION_VIEW"),
  }),
);

const intent = (action, categories, data = undefined) => ({
  action: [{ $: { "android:name": action } }],
  category: categories.map((name) => ({ $: { "android:name": name } })),
  ...(data ? { data: [{ $: { "android:scheme": data } }] } : {}),
});
const launcher = intent("android.intent.action.MAIN", ["android.intent.category.LAUNCHER"]);
const view = intent(
  "android.intent.action.VIEW",
  ["android.intent.category.BROWSABLE"],
  emulator.appId,
);
const tileManifest = { application: [{}] };
addQuickTile(tileManifest, arm);
const tileOnce = structuredClone(tileManifest);
addQuickTile(tileManifest, arm);
assert.deepEqual(tileManifest, tileOnce);
const tile = tileManifest.application[0].service[0];
assert.equal(tile.$["android:exported"], "true");
assert.equal(tile.$["android:permission"], "android.permission.BIND_QUICK_SETTINGS_TILE");
assert.deepEqual(tile["intent-filter"], [
  { action: [{ $: { "android:name": "android.service.quicksettings.action.QS_TILE" } }] },
]);
assert.equal(tile["meta-data"], undefined);
const unprotected = structuredClone(tileManifest);
delete unprotected.application[0].service[0].$["android:permission"];
assert.throws(() => addQuickTile(unprotected, arm), /Unexpected/);
addQuickTile(tileManifest, emulator);
assert.deepEqual(tileManifest.application[0].service, []);
assert.deepEqual(quickTileResources(emulator), {});
const tileFiles = quickTileResources(arm);
assert.equal(Object.keys(tileFiles).length, 2);
assert(tileFiles["drawable/alo_mira_tile_icon.xml"].includes(miraMarkPaths()));
assert(shortcutResources(arm)["drawable/alo_shortcut_mira.xml"].includes(miraMarkPaths()));
const actualMark = fs.readFileSync(path.join(__dirname, "Art.js"), "utf8");
assert(actualMark.includes(body) && actualMark.includes(spark));
const tileSource = fs.readFileSync(path.join(__dirname, "AloMiraQuickTile.kt"), "utf8");
assert(tileSource.includes("unlockAndRun { if (!isLocked) openMira() }"));
assert(tileSource.includes("if (isLocked) return"));
assert(tileSource.includes("Build.VERSION_CODES.UPSIDE_DOWN_CAKE"));
assert(tileSource.includes("PendingIntent.FLAG_IMMUTABLE"));
assert(tileSource.includes('Uri.parse("app.lovable.nosypushup://shortcut/mira")'));
assert(!/SharedPreferences|ContentResolver|HttpURLConnection|startService/.test(tileSource));
const tempTile = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "alo-tile-"));
try {
  installQuickTile(tempTile, emulator);
  assert.deepEqual(fs.readdirSync(tempTile), []);
  installQuickTile(tempTile, arm);
  installQuickTile(tempTile, arm);
  assert.throws(() => installQuickTile(tempTile, emulator), /Production quick tile/);
} finally {
  fs.rmSync(tempTile, { recursive: true, force: true });
}
const widgetManifest = { application: [{}] };
addHomeWidget(widgetManifest, arm);
const widgetOnce = structuredClone(widgetManifest);
addHomeWidget(widgetManifest, arm);
assert.deepEqual(widgetManifest, widgetOnce);
const widget = widgetManifest.application[0].receiver[0];
assert.equal(widget.$["android:exported"], "false");
assert.deepEqual(widget["intent-filter"], [
  { action: [{ $: { "android:name": "android.appwidget.action.APPWIDGET_UPDATE" } }] },
]);
assert.deepEqual(widget["meta-data"], [
  {
    $: {
      "android:name": "android.appwidget.provider",
      "android:resource": "@xml/alo_quick_access_widget",
    },
  },
]);
const exportedWidget = structuredClone(widgetManifest);
exportedWidget.application[0].receiver[0].$["android:exported"] = "true";
assert.throws(() => addHomeWidget(exportedWidget, arm), /Unexpected/);
addHomeWidget(widgetManifest, emulator);
assert.deepEqual(widgetManifest.application[0].receiver, []);
assert.deepEqual(widgetResources(emulator), {});
const widgets = widgetResources(arm);
assert.equal(Object.keys(widgets).length, 5);
assert(widgets["xml/alo_quick_access_widget.xml"].includes('android:updatePeriodMillis="0"'));
assert(widgets["xml/alo_quick_access_widget.xml"].includes('android:widgetCategory="home_screen"'));
const lay = widgets["layout/alo_quick_access_widget.xml"];
const source = fs.readFileSync(path.join(__dirname, "AloQuickAccessWidget.kt"), "utf8");
for (const route of ["mira", "nexus", "training", "tools"]) {
  assert(lay.includes('android:id="@+id/alo_widget_' + route + '"'));
  assert(source.includes("R.id.alo_widget_" + route + ', shortcut(context, "' + route + '",'));
}
assert.equal((source.match(/setOnClickPendingIntent/g) || []).length, 4);
assert(source.includes("PendingIntent.FLAG_IMMUTABLE"));
assert(source.includes("Intent(context, MainActivity::class.java)"));
assert(!/SharedPreferences|ContentResolver|HttpURLConnection|startService/.test(source));
const tempWidget = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "alo-widget-"));
try {
  installHomeWidget(tempWidget, emulator);
  assert.deepEqual(fs.readdirSync(tempWidget), []);
  installHomeWidget(tempWidget, arm);
  assert(
    fs.existsSync(
      path.join(tempWidget, "app/src/main/java/app/lovable/nosypushup/AloQuickAccessWidget.kt"),
    ),
  );
  installHomeWidget(tempWidget, arm);
  assert.throws(() => installHomeWidget(tempWidget, emulator), /Production widget/);
} finally {
  fs.rmSync(tempWidget, { recursive: true, force: true });
}
const shortcutManifest = {
  application: [
    {
      activity: [{ $: { "android:name": ".MainActivity" }, "intent-filter": [launcher] }],
    },
  ],
};
addLauncherShortcuts(shortcutManifest, arm);
const firstShortcutManifest = structuredClone(shortcutManifest);
addLauncherShortcuts(shortcutManifest, arm);
assert.deepEqual(shortcutManifest, firstShortcutManifest);
assert.deepEqual(shortcutManifest.application[0].activity[0]["meta-data"], [
  { $: { "android:name": "android.app.shortcuts", "android:resource": "@xml/alo_shortcuts" } },
]);
addLauncherShortcuts(shortcutManifest, emulator);
assert.deepEqual(shortcutManifest.application[0].activity[0]["meta-data"], []);
assert.throws(() => addLauncherShortcuts({ application: [{ activity: [] }] }, arm));
assert.throws(() =>
  addLauncherShortcuts(
    {
      application: [
        {
          activity: [
            {
              $: { "android:name": ".MainActivity" },
              "intent-filter": [launcher],
              "meta-data": [
                {
                  $: { "android:name": "android.app.shortcuts", "android:resource": "@xml/other" },
                },
              ],
            },
          ],
        },
      ],
    },
    arm,
  ),
);
assert.deepEqual(shortcutResources(emulator), {});
const resources = shortcutResources(arm);
assert.equal(Object.keys(resources).length, 6);
const shortcutXml = resources["xml/alo_shortcuts.xml"];
for (const route of ["mira", "nexus", "training", "tools"]) {
  assert(shortcutXml.includes('android:shortcutId="alo_' + route + '"'));
  assert(shortcutXml.includes(APP_ID + "://shortcut/" + route + '"'));
  assert(resources["drawable/alo_shortcut_" + route + ".xml"]);
}
assert.equal((shortcutXml.match(/<intent /g) || []).length, 4);
assert(!shortcutXml.includes(".emulator"));

const fixture = {
  manifest: {
    application: [
      {
        activity: [
          {
            "intent-filter": [launcher, view],
            "meta-data": [
              {
                $: {
                  "android:name": "android.app.shortcuts",
                  "android:resource": "@xml/alo_shortcuts",
                },
              },
              { $: { "android:name": "other", "android:value": "keep" } },
            ],
          },
        ],
        service: [tile, { $: { "android:name": "other.Service" } }],
        receiver: [
          { $: { "android:name": ".AloDeviceReminderReceiver", "android:exported": "false" } },
          widget,
          { $: { "android:name": "other.Receiver", "android:exported": "false" } },
        ],
      },
    ],
  },
};
assert.deepEqual(
  isolateEmulatorManifest(fixture).manifest.application[0].activity[0]["intent-filter"],
  [launcher],
);
assert.deepEqual(fixture.manifest.application[0].activity[0]["meta-data"], [
  { $: { "android:name": "other", "android:value": "keep" } },
]);
assert.deepEqual(fixture.manifest.application[0].service, [
  { $: { "android:name": "other.Service" } },
]);
assert.deepEqual(fixture.manifest.application[0].receiver, [
  { $: { "android:name": "other.Receiver", "android:exported": "false" } },
]);
assert.throws(() =>
  isolateEmulatorManifest({
    manifest: { application: [{ activity: [{ "intent-filter": [view] }] }] },
  }),
);
console.log(
  "ARM64 unchanged, isolated emulator ABI/ID, no real login/provider, and launcher-only review overlay passed",
);
