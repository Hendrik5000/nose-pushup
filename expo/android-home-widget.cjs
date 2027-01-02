const fs = require("node:fs");
const path = require("node:path");
const { APP_ID, getAndroidBuildProfile } = require("./android-build-profile.cjs");
const RECEIVER = ".AloQuickAccessWidget";
const META = "android.appwidget.provider";
const ACTION = "android.appwidget.action.APPWIDGET_UPDATE";
const RESOURCE = "@xml/alo_quick_access_widget";
const header = '<?xml version="1.0" encoding="utf-8"?>\n';
const xmlns = 'xmlns:android="http://schemas.android.com/apk/res/android"';
function declaration() {
  return {
    $: {
      "android:name": RECEIVER,
      "android:exported": "false",
      "android:label": "@string/alo_widget_title",
    },
    "intent-filter": [{ action: [{ $: { "android:name": ACTION } }] }],
    "meta-data": [{ $: { "android:name": META, "android:resource": RESOURCE } }],
  };
}
function addHomeWidget(doc, profile = getAndroidBuildProfile()) {
  if (!Array.isArray(doc?.application) || doc.application.length !== 1)
    throw Error("Review native widget app");
  const app = doc.application[0],
    receivers = app.receiver ?? [];
  const existing = receivers.filter((r) =>
    [RECEIVER, APP_ID + RECEIVER].includes(r.$?.["android:name"]),
  );
  if (
    existing.length > 1 ||
    existing.some((r) => JSON.stringify(r) !== JSON.stringify(declaration()))
  )
    throw Error("Unexpected native widget declaration");
  if (profile.emulator) {
    if (existing.length) app.receiver = receivers.filter((r) => r !== existing[0]);
    return;
  }
  if (!existing.length) (app.receiver ??= []).push(declaration());
}
const names = [
  ["mira", "Mira"],
  ["nexus", "Nexus"],
  ["training", "Training"],
  ["tools", "Werkzeuge"],
];
function widgetResources(profile = getAndroidBuildProfile()) {
  if (profile.emulator) return {};
  const button = (id) =>
    '    <TextView android:id="@+id/alo_widget_' +
    id +
    '" android:layout_width="0dp" android:layout_height="48dp" android:layout_weight="1" android:layout_margin="3dp" android:background="@drawable/alo_widget_button" android:gravity="center" android:text="@string/alo_widget_' +
    id +
    '" android:textColor="#F5F7FA" android:textSize="14sp" android:fontFamily="sans-serif-medium" android:contentDescription="@string/alo_widget_' +
    id +
    '" />\n';
  const row = (a, b) =>
    '  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="horizontal">\n' +
    button(a) +
    button(b) +
    "  </LinearLayout>\n";
  return {
    "xml/alo_quick_access_widget.xml":
      header +
      "<appwidget-provider " +
      xmlns +
      ' android:minWidth="224dp" android:minHeight="164dp" android:targetCellWidth="4" android:targetCellHeight="3" android:resizeMode="horizontal" android:minResizeWidth="224dp" android:updatePeriodMillis="0" android:widgetCategory="home_screen" android:initialLayout="@layout/alo_quick_access_widget" android:previewLayout="@layout/alo_quick_access_widget" android:description="@string/alo_widget_description" />\n',
    "layout/alo_quick_access_widget.xml":
      header +
      "<LinearLayout " +
      xmlns +
      ' android:layout_width="match_parent" android:layout_height="match_parent" android:orientation="vertical" android:padding="10dp" android:background="@drawable/alo_widget_background">\n' +
      '  <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:paddingStart="6dp" android:paddingEnd="6dp" android:paddingBottom="2dp" android:text="@string/alo_widget_title" android:fontFamily="sans-serif-medium" android:textColor="#F5F7FA" android:textSize="15sp" />\n' +
      row("mira", "nexus") +
      row("training", "tools") +
      "</LinearLayout>\n",
    "drawable/alo_widget_background.xml":
      header +
      "<shape " +
      xmlns +
      ' android:shape="rectangle"><solid android:color="#13171D" /><corners android:radius="24dp" /></shape>\n',
    "drawable/alo_widget_button.xml":
      header +
      "<shape " +
      xmlns +
      ' android:shape="rectangle"><solid android:color="#254153" /><corners android:radius="14dp" /></shape>\n',
    "values/alo_widget_strings.xml":
      header +
      '<resources>\n  <string name="alo_widget_title">Alo · Schnellzugriffe</string>\n  <string name="alo_widget_description">Mira, Nexus, Training und Werkzeuge öffnen. Keine privaten Daten auf dem Startbildschirm.</string>\n' +
      names
        .map(([id, label]) => '  <string name="alo_widget_' + id + '">' + label + "</string>")
        .join("\n") +
      "\n</resources>\n",
  };
}
function installHomeWidget(root, profile = getAndroidBuildProfile()) {
  const res = path.join(root, "app/src/main/res");
  const target = path.join(
    root,
    "app/src/main/java/app/lovable/nosypushup/AloQuickAccessWidget.kt",
  );
  const production = widgetResources({ emulator: false });
  if (profile.emulator) {
    for (const name of Object.keys(production))
      if (fs.existsSync(path.join(res, name)))
        throw Error("Production widget resource exists in offline tree");
    if (fs.existsSync(target)) throw Error("Production widget source exists in offline tree");
    return;
  }
  for (const [name, content] of Object.entries(production)) {
    const file = path.join(res, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.existsSync(file) && fs.readFileSync(file, "utf8") !== content)
      throw Error("Unexpected existing native widget resource " + name);
    fs.writeFileSync(file, content, "utf8");
  }
  const src = fs.readFileSync(path.join(__dirname, "AloQuickAccessWidget.kt"), "utf8");
  if (fs.existsSync(target) && fs.readFileSync(target, "utf8") !== src)
    throw Error("Unexpected existing native widget source");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, src, "utf8");
}
module.exports = { addHomeWidget, widgetResources, installHomeWidget };
