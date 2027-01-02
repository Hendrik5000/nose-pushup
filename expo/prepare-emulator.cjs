// Called only in the disposable x86_64 GitHub build, never in the ARM64 workflow.
const fs = require("node:fs");
const path = require("node:path");
const { APP_ID, EMULATOR_PROFILE, getAndroidBuildProfile } = require("./android-build-profile.cjs");

const BLOCKED_PERMISSIONS = Object.freeze([
  "android.permission.INTERNET",
  "android.permission.RECORD_AUDIO",
  "android.permission.CAMERA",
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.POST_PROMOTED_NOTIFICATIONS",
  "android.permission.SCHEDULE_EXACT_ALARM",
  "android.permission.USE_EXACT_ALARM",
  "android.permission.ACCESS_FINE_LOCATION",
  "android.permission.ACCESS_COARSE_LOCATION",
  "android.permission.READ_MEDIA_IMAGES",
  "android.permission.READ_MEDIA_VIDEO",
  "android.permission.READ_MEDIA_AUDIO",
  "android.permission.READ_EXTERNAL_STORAGE",
  "android.permission.WRITE_EXTERNAL_STORAGE",
  "android.permission.READ_CONTACTS",
  "android.permission.GET_ACCOUNTS",
  "android.permission.BLUETOOTH_CONNECT",
  "android.permission.BLUETOOTH_SCAN",
  "android.permission.health.READ_STEPS",
  "android.permission.health.READ_ACTIVE_CALORIES_BURNED",
  "android.permission.health.READ_SLEEP",
  "android.permission.health.READ_HEART_RATE",
  "android.permission.health.READ_DISTANCE",
  "android.permission.health.READ_EXERCISE",
  "android.permission.health.WRITE_EXERCISE",
  "com.android.alarm.permission.SET_ALARM",
  "android.permission.health.READ_WEIGHT",
]);

const reviewEntrypoint = `
import { REVIEW_UID } from "./emulator-review-db";
function EmulatorReviewApp() {
  const [target, setTarget] = useState("menu");
  const [showBadge, setShowBadge] = useState(true);
  const route = useRef("menu");
  const generation = useRef(0);
  function open(next) {
    route.current = next;
    generation.current++;
    setShowBadge(true);
    setTarget(next);
  }
  const issued = generation.current;
  const lease = {
    owner: REVIEW_UID,
    epoch: issued,
    current: () => route.current === "fixture" && generation.current === issued,
  };
  if (target === "menu") {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: "#000", padding: 20, justifyContent: "center" }}>
          <StatusBar barStyle="light-content" />
          <T size={24} bold>Alo Emulator-Test</T>
          <T color="#b9b9b9">Keine echten Konten, keine Verbindung, ausschließlich synthetische Daten.</T>
          <Btn onPress={() => open("login")}>Anmeldung anzeigen (nur Optik)</Btn>
          <Btn onPress={() => open("fixture")}>Offline-UI-Vorschau öffnen</Btn>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        {target === "fixture" ? (
          <Shell key={"review:" + issued} uid={REVIEW_UID} accountContact="browser-test@example.test" spotlightAccount={lease} />
        ) : (
          <SafeAreaView style={{ flex: 1, backgroundColor: "#000" }}>
            <StatusBar barStyle="light-content" />
            <Login />
          </SafeAreaView>
        )}
        {showBadge && (
          <View style={{ position: "absolute", bottom: 86, left: 8, right: 8, zIndex: 100, backgroundColor: "#191a20", borderRadius: 16, padding: 8 }}>
            <T size={12} color="#b9b9b9">Offline-UI-Test · keine echten Daten</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Btn onPress={() => open("menu")}>Testmenü</Btn>
              <Btn onPress={() => setShowBadge(false)}>Markierung für Screenshot ausblenden</Btn>
            </View>
          </View>
        )}
      </View>
    </SafeAreaProvider>
  );
}
registerRootComponent(EmulatorReviewApp);
`;

function prepareEmulatorOverlay(app, source, miraRequest, runNumber, preferencesSource) {
  const n = Number(runNumber);
  if (!/^\d+$/.test(String(runNumber)) || !Number.isSafeInteger(n) || n < 1 || n > 9999999)
    throw Error("Invalid emulator build run number");
  if (
    app.expo?.android?.package !== APP_ID ||
    app.expo?.scheme !== APP_ID ||
    !/^\d+\.\d+\.\d+$/.test(app.expo?.version || "")
  )
    throw Error("Expected fresh original Alo Expo config");
  const profile = getAndroidBuildProfile(EMULATOR_PROFILE);
  const config = structuredClone(app);
  config.expo.name = "Alo Emulator-Test";
  config.expo.scheme = profile.appId;
  // Keep the original Android namespace; the plugin changes only applicationId.
  config.expo.android.versionCode = 40000000 + n;
  config.expo.version = app.expo.version + "-emulator." + n;
  config.expo.android.blockedPermissions = [
    ...new Set([...(config.expo.android.blockedPermissions || []), ...BLOCKED_PERMISSIONS]),
  ];

  const login = "  async function login(mode, name) {";
  const welcome = "  return <Welcome {...{ login, email, password, E, P, busy }} />;";
  const registration = "registerRootComponent(App);";
  const from = source.indexOf(login);
  const until = source.indexOf(welcome, from + login.length);
  if (from < 0 || until < 0 || source.split(registration).length !== 2)
    throw Error("Review native login/entrypoint before generating an emulator package");
  const index =
    source.slice(0, from) +
    '  async function login() {\n    P("");\n    Alert.alert("Alo Emulator-Test", "Anmeldung und Registrierung sind in diesem Offline-Paket deaktiviert.");\n  }\n' +
    source.slice(until).replace(registration, reviewEntrypoint);
  const marker = "\nexport async function askMira(";
  const at = miraRequest.indexOf(marker);
  if (at < 0 || miraRequest.indexOf(marker, at + marker.length) !== -1)
    throw Error("Review native Mira provider before generating an emulator package");
  const mira =
    miraRequest.slice(0, at) +
    '\nexport async function askMira(..._args: unknown[]) {\n  throw new Error("Offline-UI-Test: Keine KI-Anfragen.");\n}\n';
  const client =
    'import { createReviewDb } from "./emulator-review-db";\nexport const db = createReviewDb();\n';
  // The actual APK guard found the profile avatar's production storage URL.
  // Synthetic review accounts have no remote avatars. Keep their initials and
  // remove the complete remote Image branch in the disposable overlay only.
  const avatarStart = "function Avatar({ name, url, size = 48, neutral = false }) {";
  const fallback = "\n  return (\n    <View";
  const reviewedRemote = `
  const safe =
    typeof url === "string" &&
    url.startsWith("https://brbysefwzeokuelybkro.supabase.co/storage/v1/object/public/");
  if (safe)
    return (
      <Image style={{ width: size, height: size, borderRadius: size / 2 }} source={{ uri: url }} />
    );`;
  if (typeof preferencesSource !== "string") throw Error("Native avatar source required");
  const avatarAt = preferencesSource.indexOf(avatarStart);
  const fallbackAt = preferencesSource.indexOf(fallback, avatarAt + avatarStart.length);
  if (
    avatarAt < 0 ||
    fallbackAt < 0 ||
    preferencesSource.split(avatarStart).length !== 2 ||
    preferencesSource.slice(avatarAt + avatarStart.length, fallbackAt) !== reviewedRemote
  )
    throw Error("Review native avatar rendering before generating an emulator package");
  const preferences =
    preferencesSource.slice(0, avatarAt) +
    "function Avatar({ name, size = 48, neutral = false }) {" +
    preferencesSource.slice(fallbackAt);
  return { config, index, mira, client, preferences };
}

// Keep the app's buttons and handlers; only their exact outbound bindings are
// redirected in this disposable source tree. Unexpected new external APIs fail
// the build for review instead of slipping into an allegedly offline package.
const EXTERNAL_IMPORTS = Object.freeze({
  "native-launcher-linking.js": [
    'import { Linking } from "react-native";',
    "const Linking = Object.freeze({ getInitialURL: async () => null, addEventListener: () => ({ remove() {} }) });",
  ],
  "Preferences.js": [
    'import { Linking, Share } from "react-native";',
    'import { Linking, Share } from "./emulator-external-navigation";',
  ],
  "more-data.js": [
    'import { fetchSports } from "./sports-fetch";',
    'const fetchSports = async () => { throw Error("Offline-UI-Test"); };',
  ],
  "Answer.js": [
    'import { AccessibilityInfo, Alert, Linking } from "react-native";',
    'import { AccessibilityInfo, Alert } from "react-native";\nimport { Linking } from "./emulator-external-navigation";',
  ],
  "News.js": [
    'import { Linking, useWindowDimensions } from "react-native";',
    'import { useWindowDimensions } from "react-native";\nimport { Linking } from "./emulator-external-navigation";',
  ],
  "NativeAxoBakeryLinks.js": [
    'import { Linking, useWindowDimensions } from "react-native";',
    'import { useWindowDimensions } from "react-native";\nimport { Linking } from "./emulator-external-navigation";',
  ],
  "Health.js": [
    'import { AppState, useWindowDimensions, Linking, Alert } from "react-native";',
    'import { AppState, useWindowDimensions, Alert } from "react-native";\nimport { Linking } from "./emulator-external-navigation";',
  ],
  "index.js": [
    'import * as Browser from "expo-web-browser";',
    'import { WebBrowser as Browser } from "./emulator-external-navigation";',
  ],
  "Mira.js": [
    'import { Alert, Share } from "react-native";',
    'import { Alert } from "react-native";\nimport { Share } from "./emulator-external-navigation";',
  ],
  "Program.js": [
    'import { Alert, Share, Vibration } from "react-native";',
    'import { Alert, Vibration } from "react-native";\nimport { Share } from "./emulator-external-navigation";',
  ],
  "NativePrivacy.js": [
    'import { Share } from "react-native";',
    'import { Share } from "./emulator-external-navigation";',
  ],
});

// Entire reviewed production Mira module is excluded from disposable offline UI builds.
function isolateMiraLiveStatus(output) {
  for (const [file, sha] of [
    ["NativeMiraLiveStatus.js", "7c6e23cb540c003b7d009aad758795dacd1ce65bc79dcba983ecb1bf4acf4543"],
    [
      "native-mira-live-status.js",
      "86c98ccbcc0fb052d5084d4523892c9aa8717bb7946c82dcdb9e6d641d8a57fb",
    ],
    ["LiveTimerBridge.kt", "3e31dbae33b5b098dae1f27580a0b446213fd138e0cbf4f66f64b97b2b38715e"],
  ]) {
    if (
      typeof output[file] !== "string" ||
      require("node:crypto").createHash("sha256").update(output[file]).digest("hex") !== sha
    )
      throw Error("Review native Mira Live status before offline isolation: " + file);
  }
  output["NativeMiraLiveStatus.js"] =
    "export function useNativeMiraLiveStatus() { return { control: null, status: 'inactive' }; }\n" +
    "export default function NativeMiraLiveStatus() { return null; }\n";
  output["native-mira-live-status.js"] =
    'export function createMiraLiveStatusController() { throw Error("Offline-UI-Test"); }\n';
  const nativeStart = "\n    // Separate Mira voice-session channel.";
  if (output["LiveTimerBridge.kt"].split(nativeStart).length !== 2)
    throw Error("Review native Mira Live Kotlin boundary");
  output["LiveTimerBridge.kt"] = output["LiveTimerBridge.kt"].split(nativeStart)[0] + "}\n";
}

function isolateEmulatorExternalNavigation(sources) {
  const output = { ...sources };
  isolateMiraLiveStatus(output);
  const incoming = sources["native-launcher-linking.js"];
  if (
    typeof incoming !== "string" ||
    [...incoming.matchAll(/\bLinking\.(\w+)/g)].map((match) => match[1]).join(",") !==
      "addEventListener,getInitialURL" ||
    /\bLinking\s*\[/.test(incoming)
  )
    throw Error("Review native launcher incoming links");
  // The three public Axo links are user-tap-only. Review exact production
  // component and data before replacing its native Linking binding with the
  // existing offline rejection facade. Do not allow arbitrary new sources.
  for (const [file, sha] of [
    ["NativeAxoBakeryLinks.js", "ad037cabc0e6e6c30724c89d5770eba08089400066a50d2ca8b3946e98584b4c"],
    ["axo-bakery-links.ts", "27904c147f6d384875a29d2e3002c83f8024fb1ee92746e4216817f775f42072"],
  ]) {
    if (
      typeof sources[file] !== "string" ||
      require("node:crypto").createHash("sha256").update(sources[file]).digest("hex") !== sha
    )
      throw Error("Review native Axo external links: " + file);
  }
  for (const [file, [before, after]] of Object.entries(EXTERNAL_IMPORTS)) {
    if (typeof sources[file] !== "string" || sources[file].split(before).length !== 2)
      throw Error("Review native external navigation import: " + file);
    output[file] = sources[file].replace(before, after);
  }
  // For this OS settings surface, remove both the JS bridge/permission path and
  // the exact native external intent from the offline build. Any change to the
  // reviewed bindings requires a fresh review; the actual ARM build is untouched.
  const notificationSource = output["NativeNotificationSettings.js"];
  const notificationBridge =
    'const bridge = Platform?.OS === "android" ? NativeModules?.AloLiveTimer : null;';
  const notificationRequest =
    'await PermissionsAndroid.request("android.permission.POST_NOTIFICATIONS");';
  const notificationImport =
    'import { AppState, NativeModules, PermissionsAndroid, Platform } from "react-native";';
  if (
    typeof notificationSource !== "string" ||
    [notificationBridge, notificationRequest, notificationImport].some(
      (part) => notificationSource.split(part).length !== 2,
    )
  )
    throw Error("Review native notification settings bindings");
  output["NativeNotificationSettings.js"] = notificationSource
    .replace(notificationImport, 'import { AppState } from "react-native";')
    .replace(notificationBridge, "const bridge = null;")
    .replace(notificationRequest, 'throw Error("Offline-UI-Test");');
  const nativeSettings = `val intent = Intent(if (targetChannel != null) Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS else Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                if (targetChannel != null) putExtra(Settings.EXTRA_CHANNEL_ID, targetChannel)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            promise.resolve(true)`;
  if (
    typeof output["LiveTimerBridge.kt"] !== "string" ||
    output["LiveTimerBridge.kt"].split(nativeSettings).length !== 2
  )
    throw Error("Review native notification settings intent");
  output["LiveTimerBridge.kt"] = output["LiveTimerBridge.kt"].replace(
    nativeSettings,
    "promise.resolve(false)",
  );
  const promotionSettings = `val promotionIntent = Intent(Settings.ACTION_APP_NOTIFICATION_PROMOTION_SETTINGS).apply {
                putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(promotionIntent)
            promise.resolve(true)`;
  if (output["LiveTimerBridge.kt"].split(promotionSettings).length !== 2)
    throw Error("Review native Live Update settings intent");
  output["LiveTimerBridge.kt"] = output["LiveTimerBridge.kt"].replace(
    promotionSettings,
    "promise.resolve(false)",
  );
  const reminderSchedule =
    "alarms(context).setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, due, pending)";
  if (
    typeof output["DeviceReminder.kt"] !== "string" ||
    output["DeviceReminder.kt"].split(reminderSchedule).length !== 2
  )
    throw Error("Review native device reminder alarm");
  output["DeviceReminder.kt"] = output["DeviceReminder.kt"].replace(
    reminderSchedule,
    'throw IllegalStateException("Offline-UI-Test")',
  );
  // The actual home-screen widget is production-only. Replace the exact
  // reviewed Kotlin source in the disposable offline tree; no URI or
  // provider class is compiled or registered for the emulator.
  const widgetSource = output["AloQuickAccessWidget.kt"];
  if (
    typeof widgetSource !== "string" ||
    require("node:crypto").createHash("sha256").update(widgetSource).digest("hex") !==
      "7018a4ac7816602a9b6f7dacac2d45c15cec7f764bab23fb485cc45b9b9fbcf8"
  )
    throw Error("Review native widget source before offline isolation");
  output["AloQuickAccessWidget.kt"] = "package app.lovable.nosypushup\n";
  const quickTileSource = output["AloMiraQuickTile.kt"];
  if (
    typeof quickTileSource !== "string" ||
    require("node:crypto").createHash("sha256").update(quickTileSource).digest("hex") !==
      "ebab9fc03b29474dda19427ca4af8523f515a9cca22479b9480356b95061d66d"
  )
    throw Error("Review native quick tile source before offline isolation");
  output["AloMiraQuickTile.kt"] = "package app.lovable.nosypushup\n";
  // The actual offline review may read coarse local OS state but cannot
  // use a provider, audio capture, playback, or network. Require the exact
  // reviewed read-only bridge source and its single JS adapter.
  const deviceCheckSource = output["DeviceCheck.kt"];
  if (
    typeof deviceCheckSource !== "string" ||
    require("node:crypto").createHash("sha256").update(deviceCheckSource).digest("hex") !==
      "08351354cd21fe5a8cddd5cbbba92335b919b0fa71c0e1564325ba22ab1bd0b5"
  )
    throw Error("Review native device status source before offline review");
  if (
    typeof output["NativeConnectionCheck.js"] !== "string" ||
    output["NativeConnectionCheck.js"].split("NativeModules.AloDeviceCheck").length !== 2
  )
    throw Error("Review native device status binding");
  // The actual Android date dialog is local only. Pin the Kotlin and the single JS
  // bridge, including source bytes. No external activity or permission is added.
  for (const [file, sha] of [
    ["CapsuleDatePicker.kt", "8660d287e805aac2f68e5c836fe78dbd6c31a128cd76c5f4ae3031665c9e7758"],
    [
      "native-capsule-date-bridge.js",
      "70cc33bf976422a5f5a814ca34b8d6992c4f4c5cce01352cec64153d554a1cf2",
    ],
  ]) {
    if (
      typeof output[file] !== "string" ||
      require("node:crypto").createHash("sha256").update(output[file]).digest("hex") !== sha
    )
      throw Error("Review local capsule date picker: " + file);
  }
  // The actual production share activity is exported for text/plain. The
  // isolated emulator never accepts external shares. Pin reviewed production
  // source and replace the entire activity/queue with a native no-op bridge.
  const shareSource = output["IncomingShare.kt"];
  const shareJs = output["native-incoming-share-bridge.js"];
  if (
    typeof shareSource !== "string" ||
    require("node:crypto").createHash("sha256").update(shareSource).digest("hex") !==
      "fdf297f3593e254b7a2cb12fe936c92fde4e663e4fea6e90457ed955fb372e23" ||
    typeof shareJs !== "string" ||
    require("node:crypto").createHash("sha256").update(shareJs).digest("hex") !==
      "db9433fceb15c3a40ad27f9977bc34643fa655a809d637e7077731b4f0546788"
  )
    throw Error("Review native incoming share source");
  output["IncomingShare.kt"] = `package app.lovable.nosypushup
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
class IncomingShareBridge(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloIncomingShare"
    @ReactMethod fun armShare(token: String, promise: Promise) { promise.resolve(false) }
    @ReactMethod fun disarmShare(token: String, promise: Promise) { promise.resolve(null) }
    @ReactMethod fun takeShare(token: String, promise: Promise) { promise.resolve(null) }
}
`;
  // Actual photo/document activities are not permitted in the isolated review.
  // Pin both audited production bindings, then eliminate the chooser, URI reads
  // and export writes entirely from the disposable emulator source. The production-only
  // pickCodeImage method and its grayscale data path are deliberately not in the stub.
  for (const [file, sha] of [
    ["ImageWorkshop.kt", "50210c5f3f85e52a4ce82ddc3a6f9a2d09e50b9b32ba3467d1eda6916ea5a1eb"],
    [
      "native-image-workshop-bridge.js",
      "7868b1a1c74072dc0e72f89c462b74232d5e307b99beeccc5d9e527e02086112",
    ],
  ]) {
    if (
      typeof output[file] !== "string" ||
      require("node:crypto").createHash("sha256").update(output[file]).digest("hex") !== sha
    )
      throw Error("Review native image workshop source: " + file);
  }
  output["native-image-workshop-bridge.js"] =
    "export function nativeImageWorkshopBridge() { return null; }\n";
  output["ImageWorkshop.kt"] = `package app.lovable.nosypushup
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
class ImageWorkshop(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloImageWorkshop"
    @ReactMethod fun armImage(token: String, result: Promise) { result.resolve(false) }
    @ReactMethod fun disarmImage(token: String, result: Promise) { result.resolve(null) }
    @ReactMethod fun pickImage(token: String, result: Promise) { result.resolve(null) }
    @ReactMethod fun exportImage(token: String, longest: Double, format: String, result: Promise) { result.resolve(null) }
    @ReactMethod fun exportCropImage(token: String, x: Double, y: Double, w: Double, h: Double, width: Double, format: String, result: Promise) { result.resolve(null) }
    @ReactMethod fun exportQrImage(token: String, size: Double, mask: String, result: Promise) { result.resolve(null) }
}
`;
  // Keep the PDF SAF out of the disposable, offline emulator.
  for (const [file, sha] of [
    ["PdfWorkshop.kt", "cbef2872c38c3750852e081125d6e438553897503183aa55a0e5a3375f35728e"],
    ["native-pdf-bridge.js", "6b8ce54e9c4d8c7dd53838d3489e991cebbad52911fc15d9393a0da61869ee06"],
  ]) {
    if (
      !output[file] ||
      require("node:crypto").createHash("sha256").update(output[file]).digest("hex") !== sha
    )
      throw Error("Review native PDF workshop source: " + file);
  }
  output["native-pdf-bridge.js"] = "export function nativePdfBridge() { return null; }\n";
  output["PdfWorkshop.kt"] = `package app.lovable.nosypushup
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
class PdfWorkshop(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloPdfWorkshop"
    @ReactMethod fun armPdf(token: String, result: Promise) { result.resolve(false) }
    @ReactMethod fun disarmPdf(token: String, result: Promise) { result.resolve(null) }
    @ReactMethod fun pickPdf(token: String, result: Promise) { result.resolve(null) }
    @ReactMethod fun exportPdf(token: String, encoded: String, result: Promise) { result.resolve(null) }
}
`;
  // No real system haptic effects in the disposable visual test package.
  for (const [file, sha] of [
    ["DeviceHaptics.kt", "5225fa1bd728c966e5a03ae49dc99ce16cbdcd500acb8e46ec44d7f5e6c848cf"],
    ["native-haptic-bridge.js", "a5675d75b03c6e9abfa62cf6fdfb0ad9b3764d1f43a474cce517d9440cb2755f"],
  ]) {
    if (
      !output[file] ||
      require("node:crypto").createHash("sha256").update(output[file]).digest("hex") !== sha
    )
      throw Error("Review native haptic source: " + file);
  }
  output["native-haptic-bridge.js"] = "export function nativeHapticBridge() { return null; }\n";
  output["DeviceHaptics.kt"] = `package app.lovable.nosypushup
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
class DeviceHaptics(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloDeviceHaptics"
    @ReactMethod fun tapHaptic(result: Promise) { result.resolve(false) }
}
`;
  // The isolated visual application must never write the device's health database.
  for (const [file, sha] of [
    ["WorkoutHealthExport.kt", "2c1024732d6746082b711161c9b15cbb5191df75bd062489ef37ee04effdff06"],
    [
      "native-workout-health-bridge.js",
      "29b0486d53d0a7dae715f7babb4ef24e5e2bfc4a113c2bdc65f5a9b9364159bd",
    ],
  ]) {
    if (
      !output[file] ||
      require("node:crypto").createHash("sha256").update(output[file]).digest("hex") !== sha
    )
      throw Error("Review native workout export source: " + file);
  }
  output["native-workout-health-bridge.js"] =
    "export function nativeWorkoutHealthBridge() { return null; }\n";
  output["WorkoutHealthExport.kt"] = `package app.lovable.nosypushup
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
class WorkoutHealthExport(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloWorkoutHealthExport"
    @ReactMethod fun exportWorkout(id: String, start: Double, end: Double, startOffset: Double, endOffset: Double, result: Promise) { result.resolve(false) }
}
`;
  // Offline fixtures may edit the alarm draft but must never launch a real Android clock.
  for (const [file, sha] of [
    ["SystemAlarm.kt", "1296b2ef882af0807887d7a00dfe001d860f805b07641ed554db0de059e67f98"],
    [
      "native-system-alarm-bridge.js",
      "9f08733fe295fabd0c2b53291ed8ebd24d6e127014b97204dc947fc499152e08",
    ],
  ]) {
    if (
      !output[file] ||
      require("node:crypto").createHash("sha256").update(output[file]).digest("hex") !== sha
    )
      throw Error("Review native system alarm source: " + file);
  }
  output["native-system-alarm-bridge.js"] =
    "export function nativeSystemAlarmBridge() { return null; }\n";
  output["SystemAlarm.kt"] = `package app.lovable.nosypushup
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
class SystemAlarm(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloSystemAlarm"
    @ReactMethod fun openAlarmDraft(hour: Double, minute: Double, rawDays: ReadableArray, result: Promise) { result.resolve(false) }
    @ReactMethod fun openAlarmList(result: Promise) { result.resolve(false) }
}
`;
  for (const [file, source] of Object.entries(output)) {
    if (/\.(?:kt|java)$/.test(file)) {
      let body = source;
      if (file === "TextPicker.kt") {
        // Preserve the reviewed local document picker; it cannot set a URL.
        const picker = `val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("text/plain","text/markdown","text/csv","text/tab-separated-values","application/json"))
                }
                requireNotNull(context.currentActivity).startActivityForResult(intent,48312)`;
        if (body.split(picker).length !== 2) throw Error("Review native document picker: " + file);
        body = body.replace(picker, "");
      }
      if (
        /\b(?:setAndAllowWhileIdle|setExact|setExactAndAllowWhileIdle|setAlarmClock|setInexactRepeating|setRepeating|setWindow)\s*\(/.test(
          body,
        )
      )
        throw Error("Review native alarm scheduling: " + file);
      if (
        /\b(?:startActivity\w*|startIntentSender\w*|ACTION_VIEW|ACTION_SEND\w*|CustomTabs\w*|WebView|launchUrl|parseUri|ACTION_CHOOSER)\b/.test(
          body,
        ) ||
        /android\.intent\.action\.(?:VIEW|SEND|CHOOSER)/.test(body)
      )
        throw Error("Review native external intent: " + file);
      continue;
    }
    // All application modules currently use explicit named RN imports. A
    // namespace/default import, dynamic import or direct module registry is
    // not silently accepted as a way around the reviewed façade.
    if (
      /["'](?:expo-web-browser|expo-linking|expo-auth-session|expo-intent-launcher|react-native-webview|react-native\/[^"']+)["']/.test(
        source,
      ) ||
      /\b(?:require|import)\s*\(\s*["']react-native["']\s*\)/.test(source) ||
      /\b(?:requireNativeModule|requireOptionalNativeModule)\b|\bwindow\s*\.\s*open\s*\(/.test(
        source,
      )
    )
      throw Error("Review external navigation module: " + file);
    const imports = /\b(?:import|export)\s*([^;]*?)\s*from\s*["']react-native["']\s*;?/g;
    for (const match of source.matchAll(imports)) {
      if (file === "Theme.js" && match[1].trim() === "* as Native") continue;
      if (
        !match[1].trim().startsWith("{") ||
        /\b(?:Linking|Share|TurboModuleRegistry)\b|\bNativeModules\s+as\b/.test(match[1])
      )
        throw Error("Review native outbound binding: " + file);
    }
    const body = source.replace(imports, "");
    // Theme keeps the reviewed RN primitive wrapper unchanged. No namespace
    // escape, bracket access or additional member is accepted there.
    if (
      file === "Theme.js" &&
      /\bNative\b(?!\s*\.\s*(?:Text|View|Pressable|ScrollView|TextInput)\b)/.test(body)
    )
      throw Error("Review native Theme primitive: " + file);
    // The app's own reviewed text picker/clipboard and Health Connect readers
    // do not open URLs. No other module may bypass the outbound façade.
    // Only the two reviewed workout lifecycle calls are allowed in Workout.js.
    const reviewed =
      file === "Workout.js"
        ? body.replace(/NativeModules\.AloWorkoutMotion\.(?:start|stop)\(/g, "(")
        : file === "NativeTrainingExtras.js"
          ? body.replace(/NativeModules\.AloMetronome\.(?:start|configure|stop)\(/g, "(")
          : body;
    // The timer adapter has an independent, narrowly scoped native bridge.
    const permittedNative =
      file === "NativeLiveRestTimer.js"
        ? /\bNativeModules\b(?!\s*\.\s*AloLiveTimer\b)/
        : file === "NativeConnectionCheck.js"
          ? /\bNativeModules\b(?!\s*\.\s*AloDeviceCheck\b)/
          : file === "native-capsule-date-bridge.js"
            ? /\bNativeModules\b(?!\s*\.\s*AloCapsuleDate\b)/
            : file === "native-incoming-share-bridge.js"
              ? /\bNativeModules\b(?!\s*\.\s*AloIncomingShare\b)/
              : /\bNativeModules\b(?!\s*\.\s*(?:AloTextPicker|AloHealth)\b)/;
    if (permittedNative.test(reviewed)) throw Error("Review direct native module: " + file);
  }
  return output;
}

function readEmulatorSources(directory = __dirname) {
  const result = {};
  function visit(base) {
    for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
      if (["node_modules", "android", "ios", "emulator-artifact", ".git"].includes(entry.name))
        continue;
      const filename = path.join(base, entry.name);
      if (entry.isDirectory()) visit(filename);
      else if (entry.isFile() && /\.(?:js|jsx|ts|tsx|kt|java)$/.test(entry.name))
        result[path.relative(directory, filename).split(path.sep).join("/")] = fs.readFileSync(
          filename,
          "utf8",
        );
    }
  }
  visit(directory);
  return result;
}

// Expo may add app schemes during prebuild. Remove all activity/alias/receiver
// deep-link filters in the final generated test manifest, retaining its launcher.
function isolateEmulatorManifest(doc) {
  const app = doc?.manifest?.application;
  if (!Array.isArray(app) || app.length !== 1) throw Error("Unexpected generated Android manifest");
  // The actual offline package cannot register the app's local reminder receiver.
  if (Array.isArray(app[0].receiver))
    app[0].receiver = app[0].receiver.filter(
      (item) =>
        !/(?:^|\.)(?:AloDeviceReminderReceiver|AloQuickAccessWidget)$/.test(
          item.$?.["android:name"] ?? "",
        ),
    );
  if (Array.isArray(app[0].service))
    app[0].service = app[0].service.filter(
      (item) => !/(?:^|\.)AloMiraQuickTile$/.test(item.$?.["android:name"] ?? ""),
    );
  if (Array.isArray(app[0].activity))
    app[0].activity = app[0].activity.filter(
      (item) => !/(?:^|\.)AloShareTextActivity$/.test(item.$?.["android:name"] ?? ""),
    );

  let launcher = false;
  for (const kind of ["activity", "activity-alias", "receiver", "service"]) {
    for (const item of app[0][kind] || []) {
      if (Array.isArray(item["meta-data"]))
        item["meta-data"] = item["meta-data"].filter(
          (entry) => entry.$?.["android:name"] !== "android.app.shortcuts",
        );
      if (!Array.isArray(item["intent-filter"])) continue;
      item["intent-filter"] = item["intent-filter"].filter((filter) => {
        const actions = (filter.action || []).map((a) => a.$?.["android:name"]);
        const categories = (filter.category || []).map((a) => a.$?.["android:name"]);
        const keep =
          !actions.includes("android.intent.action.VIEW") &&
          !categories.includes("android.intent.category.BROWSABLE") &&
          !(filter.data || []).some((d) => d.$?.["android:scheme"]);
        if (
          keep &&
          actions.includes("android.intent.action.MAIN") &&
          categories.includes("android.intent.category.LAUNCHER")
        )
          launcher = true;
        return keep;
      });
    }
  }
  if (!launcher) throw Error("Generated emulator manifest lost its launcher");
  return doc;
}

function requireCiProfile() {
  if (
    process.env.GITHUB_ACTIONS !== "true" ||
    process.env.ALO_ANDROID_BUILD_PROFILE !== EMULATOR_PROFILE
  )
    throw Error("Use a fresh dedicated GitHub emulator workflow, not a local production checkout");
}

async function main(mode) {
  requireCiProfile();
  const appPath = path.join(__dirname, "app.json");
  const indexPath = path.join(__dirname, "index.js");
  const miraPath = path.join(__dirname, "mira-request.ts");
  const preferencesPath = path.join(__dirname, "Preferences.js");
  const android = path.join(__dirname, "android");
  const app = JSON.parse(fs.readFileSync(appPath, "utf8"));
  if (mode === "prepare") {
    if (fs.existsSync(android))
      throw Error("Emulator preparation requires a fresh checkout without Android output");
    const result = prepareEmulatorOverlay(
      app,
      fs.readFileSync(indexPath, "utf8"),
      fs.readFileSync(miraPath, "utf8"),
      process.env.GITHUB_RUN_NUMBER,
      fs.readFileSync(preferencesPath, "utf8"),
    );
    const originalSources = readEmulatorSources();
    const guarded = isolateEmulatorExternalNavigation({
      ...originalSources,
      "index.js": result.index,
      "mira-request.ts": result.mira,
      "Preferences.js": result.preferences,
      "client.js": result.client,
    });
    fs.writeFileSync(appPath, JSON.stringify(result.config, null, 2) + "\n");
    for (const [file, source] of Object.entries(guarded)) {
      if (source !== originalSources[file]) fs.writeFileSync(path.join(__dirname, file), source);
    }
    return;
  }
  if (
    mode !== "manifest" ||
    app.expo?.scheme !== APP_ID + ".emulator" ||
    app.expo?.name !== "Alo Emulator-Test" ||
    app.expo?.android?.package !== APP_ID
  )
    throw Error("Emulator manifest isolation requires the prepared test overlay");
  const manifest = path.join(android, "app/src/main/AndroidManifest.xml");
  const xml = require("xml2js");
  const doc = await new xml.Parser().parseStringPromise(fs.readFileSync(manifest, "utf8"));
  fs.writeFileSync(
    manifest,
    new xml.Builder({ headless: true }).buildObject(isolateEmulatorManifest(doc)) + "\n",
  );
}
module.exports = {
  BLOCKED_PERMISSIONS,
  prepareEmulatorOverlay,
  isolateEmulatorExternalNavigation,
  isolateMiraLiveStatus,
  readEmulatorSources,
  isolateEmulatorManifest,
};
if (require.main === module)
  main(process.argv[2]).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
