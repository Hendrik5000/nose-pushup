import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const repoRoot = resolve(fileURLToPath(new URL("../", import.meta.url)));
const templateFile = new URL("../android/twa-manifest.template.json", import.meta.url);
const webManifestFile = new URL("../src/lib/alo-web-manifest.json", import.meta.url);
const origin = "https://alo-web.lovable.app";
const packageId = "app.lovable.nosypushup";
const uploadAlias = "alo-upload";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
}
function safeUrl(path) {
  const url = new URL(path, origin);
  if (url.origin !== origin || url.username || url.password || url.search || url.hash) {
    throw new Error("Android-Assets und Links müssen zur Alo-Live-Domain gehören.");
  }
  return url.href;
}

export function prepareManifest({
  versionCode,
  versionName,
  keyPath,
  unsigned,
  previous,
  template,
  web,
}) {
  if (
    !Number.isSafeInteger(versionCode) ||
    versionCode < template.appVersionCode ||
    versionCode > 2100000000 ||
    (versionCode === template.appVersionCode && versionName !== template.appVersion) ||
    typeof versionName !== "string" ||
    !/^\d{1,4}(?:\.\d{1,4}){1,3}$/.test(versionName)
  ) {
    throw new Error("Gültige, explizite Android-Version und versionCode angeben.");
  }
  if (template.packageId !== packageId || template.host !== new URL(origin).host) {
    throw new Error("Die Android-Vorlage hat eine unerwartete App-Identität.");
  }
  if (previous) {
    if (previous.packageId !== packageId || previous.host !== template.host) {
      throw new Error(
        "Dieses Verzeichnis enthält eine andere Android-App. Neues Build-Verzeichnis wählen.",
      );
    }
    if (!Number.isSafeInteger(previous.appVersionCode) || versionCode < previous.appVersionCode) {
      throw new Error("Der versionCode darf nicht zurückgesetzt werden.");
    }
    if (versionCode === previous.appVersionCode && previous.appVersion !== versionName) {
      throw new Error("Bei gleichem versionCode muss der Versionsname gleich bleiben.");
    }
  }
  if ((!unsigned && !keyPath) || (unsigned && keyPath)) {
    throw new Error(
      "Entweder einen vorhandenen Upload-Schlüssel oder ausdrücklich --unsigned wählen.",
    );
  }
  if (web.id !== "/" || web.scope !== "/" || web.start_url !== "/") {
    throw new Error("Die PWA-Identität stimmt nicht mehr mit Alo überein.");
  }
  const mainIcon = web.icons.find(
    (icon) => icon.sizes === "512x512" && icon.purpose?.split(/\s+/).includes("maskable"),
  );
  if (!mainIcon) throw new Error("Das 512px-Maskable-Icon fehlt.");
  const shortcuts = web.shortcuts.slice(0, 4).map((shortcut) => {
    const icon = shortcut.icons.find((entry) => entry.purpose === "any");
    const mask = shortcut.icons.find((entry) => entry.purpose === "maskable");
    if (!icon || !mask) throw new Error("Ein Android-Shortcut hat kein vollständiges Icon.");
    return {
      name: shortcut.name,
      shortName: shortcut.short_name,
      url: safeUrl(shortcut.url),
      chosenIconUrl: safeUrl(icon.src),
      chosenMaskableIconUrl: safeUrl(mask.src),
    };
  });
  return {
    ...template,
    appVersion: versionName,
    appVersionCode: versionCode,
    name: web.name,
    launcherName: web.short_name,
    iconUrl: safeUrl(mainIcon.src),
    maskableIconUrl: safeUrl(mainIcon.src),
    shortcuts,
    shareTarget: { ...web.share_target, action: safeUrl(web.share_target.action) },
    signingKey: { path: unsigned ? "android.keystore" : keyPath, alias: uploadAlias },
  };
}

function main() {
  const { values } = parseArgs({
    options: {
      "work-dir": { type: "string", default: "android-build" },
      "version-code": { type: "string" },
      "version-name": { type: "string" },
      "key-path": { type: "string" },
      unsigned: { type: "boolean", default: false },
    },
  });
  const dir = resolve(values["work-dir"]);
  if (dir === repoRoot || dir === dirname(dir) || basename(dir).startsWith(".")) {
    throw new Error("Ein separates Android-Build-Verzeichnis wählen.");
  }
  if (existsSync(dir) && !lstatSync(dir).isDirectory())
    throw new Error("Ungültiges Build-Verzeichnis.");
  const manifestPath = resolve(dir, "twa-manifest.json");
  if (existsSync(dir) && readdirSync(dir).length && !existsSync(manifestPath)) {
    throw new Error("Das nicht leere Verzeichnis ist kein vorbereitetes Alo-Build-Verzeichnis.");
  }
  if (existsSync(manifestPath) && !lstatSync(manifestPath).isFile()) {
    throw new Error("Die vorhandene Manifest-Datei ist keine reguläre Datei.");
  }
  const keyPath = values["key-path"] ? resolve(values["key-path"]) : undefined;
  if (keyPath && (!existsSync(keyPath) || !lstatSync(keyPath).isFile())) {
    throw new Error("Der vorhandene Upload-Schlüssel wurde nicht gefunden.");
  }
  const config = prepareManifest({
    versionCode: /^\d+$/.test(values["version-code"] ?? "") ? Number(values["version-code"]) : NaN,
    versionName: values["version-name"],
    keyPath,
    unsigned: values.unsigned,
    previous: existsSync(manifestPath) ? readJson(manifestPath) : undefined,
    template: readJson(templateFile),
    web: readJson(webManifestFile),
  });
  mkdirSync(dir, { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(config, null, 2) + "\n");
  console.log(
    "Alo Android-Manifest vorbereitet:",
    config.appVersion,
    "(" + config.appVersionCode + ")",
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Android-Manifest konnte nicht erstellt werden.",
    );
    process.exitCode = 1;
  }
}
