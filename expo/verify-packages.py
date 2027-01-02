"""Validate the APK and AAB built from the same native Expo project."""
from pathlib import Path
from zipfile import ZipFile
import json
import os
import subprocess
import runpy

root = Path(__file__).resolve().parent
build = root / "android/app/build"
config = json.loads((root / "app.json").read_text())["expo"]["android"]
assert config["package"] == "app.lovable.nosypushup"
apk = build / "outputs/apk/release/app-release.apk"
aapt = Path(os.environ["ANDROID_HOME"]) / "build-tools/36.0.0/aapt"
manifest = subprocess.check_output([str(aapt), "dump", "xmltree", str(apk), "AndroidManifest.xml"], text=True)
permissions = subprocess.check_output([str(aapt), "dump", "permissions", str(apk)], text=True)
for required in ("android.permission.POST_NOTIFICATIONS", "android.permission.POST_PROMOTED_NOTIFICATIONS", "android.permission.health.WRITE_EXERCISE", "com.android.alarm.permission.SET_ALARM"):
    assert ("uses-permission: name='" + required + "'") in permissions, "Missing required native permission"
verify_reminder = runpy.run_path(str(root / "verify-device-reminder-manifest.py"))["check_device_reminder_manifest"]
verify_reminder(manifest, permissions)
verify_shortcuts = runpy.run_path(str(root / "verify-launcher-shortcuts.py"))["verify_launcher_shortcuts"]
verify_shortcuts(aapt, apk, build / "outputs/bundle/release/app-release.aab", manifest)
verify_widget = runpy.run_path(str(root / "verify-home-widget.py"))["verify_widget"]
verify_widget(aapt, apk, build / "outputs/bundle/release/app-release.aab", manifest)
verify_quick_tile = runpy.run_path(str(root / "verify-quick-tile.py"))["verify_quick_tile"]
verify_quick_tile(aapt, apk, build / "outputs/bundle/release/app-release.aab", manifest)
verify_share = runpy.run_path(str(root / "verify-incoming-share.py"))["verify_incoming_share"]
verify_share(apk, build / "outputs/bundle/release/app-release.aab", manifest)

# Require every individually reviewed DEX marker; report exact missing names.
# A count duplicated separately from the marker list can silently drift.
REQUIRED_NATIVE_MARKERS = {
    b"alolivefog",
    b"alohealth",
    b"alotextpicker",
    b"alolivetimer",
    b"readextendedtoday",
    b"readselectedtoday",
    b"getnotificationreadiness",
    b"opennotificationsettings",
    b"getliveupdatestatus",
    b"openliveupdatesettings",
    b"canpostpromotednotifications",
    b"haspromotablecharacteristics",
    b"showmiralivestatus",
    b"cancelmiralivestatus",
    b"getmiralivestatus",
    b"getmiralivereadiness",
    b"openmiralivesettings",
    b"alo_mira_live",
    b"getdevicereminderstatus",
    b"scheduledevicereminder",
    b"canceldevicereminder",
    b"alodevicecheck",
    b"getdevicestatus",
    b"alocapsuledate",
    b"choosedate",
    b"aloincomingshare",
    b"armshare",
    b"disarmshare",
    b"takeshare",
    b"aloimageworkshop",
    b"armimage",
    b"disarmimage",
    b"pickimage",
    b"exportimage",
    b"exportcropimage",
    b"exportqrimage",
    b"pickcodeimage",
    b"alo_code_image_read_v1",
    b"alopdfworkshop",
    b"armpdf",
    b"disarmpdf",
    b"pickpdf",
    b"exportpdf",
    b"alodevicehaptics",
    b"taphaptic",
    b"alo_native_haptic_input_v1",
    b"alo_pdf_workshop_native_export_v1",
    b"alo_image_workshop_native_picker_v1",
    b"alo_qr_document_export_v1",
    b"alo.health.workout.export.v1",
    b"aloworkouthealthexport",
    b"alosystemalarm",
    b"android.intent.action.set_alarm",
    b"android.intent.action.show_alarms",
}

bundle = (build / "generated/assets/createBundleReleaseJsAndAssets/index.android.bundle").read_bytes()
for suffix, prefix in [("apk", ""), ("bundle", "base/")]:
    ext = "apk" if suffix == "apk" else "aab"
    path = build / f"outputs/{suffix}/release/app-release.{ext}"
    with ZipFile(path) as archive:
        assert archive.read(prefix + "assets/index.android.bundle") == bundle
        assert archive.read(prefix + "assets/alo-licenses/lucide-react-0.575.0.txt") == (root / "licenses/LUCIDE-REACT-0.575.0.txt").read_bytes()
        for source, target in [
            ("ZXING-LIBRARY-0.23.0.txt", "zxing-library-0.23.0.txt"),
            ("ZXING-TEXT-ENCODING-0.9.0.txt", "zxing-text-encoding-0.9.0.txt"),
            ("TS-CUSTOM-ERROR-3.3.1.txt", "ts-custom-error-3.3.1.txt"),
            ("PDF-LIB-NOTICES-1.17.1.txt", "pdf-lib-notices-1.17.1.txt"),
        ]:
            assert archive.read(prefix + "assets/alo-licenses/" + target) == (root / "licenses" / source).read_bytes()
        libs = [f for f in archive.namelist() if f.endswith(".so")]
        assert {f.split("/")[-2] for f in libs} == {"arm64-v8a"}
        assert any(f.endswith("libexpo-modules-core.so") for f in libs)
        found = set()
        spotlight_copy_found = False
        for file in archive.namelist():
            data = archive.read(file).lower()
            for word in ("neonhain", "city-drive"):
                assert word not in file.lower() and word.encode() not in data and word.encode("utf-16le") not in data, file
            if file.endswith(".dex"):
                found.update(x for x in REQUIRED_NATIVE_MARKERS if x in data)
                spotlight_copy_found |= b"copyresult" in data
        assert found == REQUIRED_NATIVE_MARKERS, f"Native DEX markers missing: {sorted(REQUIRED_NATIVE_MARKERS - found)}"
        assert spotlight_copy_found, "Native Spotlight clipboard method missing"
        print(path.name, "verified")
