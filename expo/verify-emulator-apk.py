"""Read the actual x86_64 emulator APK, not the Expo config alone."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
from zipfile import ZipFile

APP_ID = "app.lovable.nosypushup.emulator"
OUTBOUND_GUARD_MARKER = "ALO_EMULATOR_EXTERNAL_NAVIGATION_BLOCKED"
MANDATORY_BLOCKED = {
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
}


def check_badging(output, version, version_code):
    package = next((line for line in output.splitlines() if line.startswith("package:")), "")
    fields = dict(re.findall(r"(\w+)='([^']*)'", package))
    assert fields.get("name") == APP_ID, "Emulator APK can never reuse the production application ID"
    assert fields.get("versionName") == version
    assert fields.get("versionCode") == str(version_code)
    native = next((line for line in output.splitlines() if line.startswith("native-code:")), "")
    assert re.findall(r"'([^']+)'", native) == ["x86_64"], "Unexpected emulator native-code"


def check_permissions(output, blocked):
    assert "package: " + APP_ID in output or "package: name='" + APP_ID + "'" in output
    assert not any(name in output for name in blocked), "Emulator APK requests a blocked permission"


def check_activity_deeplinks(output):
    assert "AloShareTextActivity" not in output, "Production share target must not be registered in offline APK"
    assert "AloMiraQuickTile" not in output, "Production quick tile must not be registered in offline APK"
    assert "AloQuickAccessWidget" not in output, "Production widget must not be registered in offline APK"
    assert "android.app.shortcuts" not in output, "Native launcher shortcuts must be absent in offline APK"
    assert "AloDeviceReminderReceiver" not in output, "Device reminder receiver must not be registered in offline APK"
    assert "android:sharedUserId" not in output, "Emulator package must use an independent sandbox"
    # AAPT also lists harmless URI schemes under <queries>. Only component intent
    # filters can receive an external deep link; examine the indentation stack.
    parents = []
    launcher = False
    for line in output.splitlines():
        element = re.match(r"^(\s*)E:\s+([^\s(]+)", line)
        if element:
            indent = len(element.group(1))
            while parents and parents[-1][0] >= indent:
                parents.pop()
            parents.append((indent, element.group(2)))
            continue
        if not re.match(r"^\s*A:", line):
            continue
        indent = len(line) - len(line.lstrip())
        while parents and parents[-1][0] >= indent:
            parents.pop()
        tags = {tag for _, tag in parents}
        if "application" not in tags or "intent-filter" not in tags:
            continue
        if not tags.intersection({"activity", "activity-alias", "receiver", "service"}):
            continue
        assert "android.intent.category.BROWSABLE" not in line, "External browser deep link remains"
        assert not re.search(r"android:scheme(?:\(|=)", line), "External scheme remains"
        assert '"android.intent.action.VIEW"' not in line, "VIEW intent filter remains"
        assert '"android.intent.action.SEND"' not in line and '"android.intent.action.SEND_MULTIPLE"' not in line, "External share filter remains"
        if '"android.intent.category.LAUNCHER"' in line:
            launcher = True
    assert launcher, "Emulator launcher intent missing"


def check_zip(apk, bundle):
    with ZipFile(apk) as archive:
        actual = archive.read("assets/index.android.bundle")
        assert actual == bundle, "APK not built from the reviewed JavaScript bundle"
        assert (OUTBOUND_GUARD_MARKER.encode() in actual or OUTBOUND_GUARD_MARKER.encode("utf-16le") in actual), "Offline external navigation guard missing"
        for forbidden in ("brbysefwzeokuelybkro", "/native/mira", "showMiraLiveStatus", "cancelMiraLiveStatus", "getMiraLiveStatus", "getMiraLiveReadiness", "openMiraLiveSettings", "alo_mira_live"):
            assert forbidden.encode() not in actual and forbidden.encode("utf-16le") not in actual, "Production endpoint leaked into offline fixture"
        libs = [f for f in archive.namelist() if f.endswith(".so")]
        assert {f.split("/")[-2] for f in libs} == {"x86_64"}
        assert any(f.endswith("libexpo-modules-core.so") for f in libs)
        found = set()
        for filename in archive.namelist():
            data = archive.read(filename).lower()
            if filename == "resources.arsc":
                for marker in ("alo_quick_access_widget", "alo_mira_tile_icon"):
                    assert marker.encode() not in data and marker.encode("utf-16le") not in data, "Production widget or quick tile resource leaked into offline APK"
            if filename.startswith("res/") and filename.endswith(".xml"):
                marker = "app.lovable.nosypushup://shortcut/"
                assert marker.encode() not in data and marker.encode("utf-16le") not in data, "Production shortcut XML leaked into offline APK"
            for word in ("neonhain", "city-drive"):
                assert word not in filename.lower() and word.encode() not in data and word.encode("utf-16le") not in data, filename
            if filename.endswith(".dex"):
                for marker in (b"showmiralivestatus", b"cancelmiralivestatus", b"getmiralivestatus", b"getmiralivereadiness", b"openmiralivesettings", b"alo_mira_live"):
                    assert marker not in data, "Production Mira Live status leaked into offline APK"
                assert b"alosharetextactivity" not in data, "Production share activity leaked into offline APK"
                assert b"alo_image_workshop_native_picker_v1" not in data, "Production image picker leaked into offline APK"
                assert b"android.intent.action.set_alarm" not in data and b"android.intent.action.show_alarms" not in data, "Production Android clock intent leaked into offline APK"
                assert b"alo.health.workout.export.v1" not in data, "Production workout health export leaked into offline APK"
                assert b"alo_native_haptic_input_v1" not in data, "Production haptic leaked into offline APK"
                assert b"alo_pdf_workshop_native_export_v1" not in data, "Production PDF export leaked into offline APK"
                assert b"alo_qr_document_export_v1" not in data, "Production QR export leaked into offline APK"
                assert b"pickcodeimage" not in data and b"alo_code_image_read_v1" not in data, "Production code image picker leaked into offline APK"
                assert b"alomiraquicktile" not in data, "Production quick tile implementation leaked into offline APK"
                assert b"aloquickaccesswidget" not in data, "Production widget implementation leaked into offline APK"
                found.update(x for x in [b"alolivefog", b"alohealth", b"alotextpicker", b"alolivetimer", b"readextendedtoday", b"readselectedtoday", b"getnotificationreadiness", b"opennotificationsettings", b"getliveupdatestatus", b"openliveupdatesettings", b"canpostpromotednotifications", b"haspromotablecharacteristics", b"getdevicereminderstatus", b"scheduledevicereminder", b"canceldevicereminder", b"alodevicecheck", b"getdevicestatus", b"alocapsuledate", b"choosedate", b"aloincomingshare", b"armshare", b"disarmshare", b"takeshare", b"aloimageworkshop", b"armimage", b"disarmimage", b"pickimage", b"exportimage", b"exportcropimage", b"exportqrimage", b"alopdfworkshop", b"armpdf", b"disarmpdf", b"pickpdf", b"exportpdf", b"alodevicehaptics", b"taphaptic"] if x in data)
        assert len(found) == 37, "Native health/fog/text/live timer/date/share modules or settings/reminder/device status methods missing"


def run_aapt(aapt, *args):
    return subprocess.check_output([str(aapt), *map(str, args)], text=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--aapt", type=Path, required=True)
    parser.add_argument("--source", required=True)
    args = parser.parse_args()
    assert re.fullmatch(r"[a-f0-9]{40}", args.source)
    root = Path(__file__).resolve().parent
    app = json.loads((root / "app.json").read_text())["expo"]
    assert app["name"] == "Alo Emulator-Test" and app["scheme"] == APP_ID
    assert re.fullmatch(r"\d+\.\d+\.\d+-emulator\.\d+", app["version"])
    assert MANDATORY_BLOCKED <= set(app["android"]["blockedPermissions"])
    build = root / "android/app/build"
    apk = build / "outputs/apk/release/app-release.apk"
    bundle = (build / "generated/assets/createBundleReleaseJsAndAssets/index.android.bundle").read_bytes()
    check_badging(run_aapt(args.aapt, "dump", "badging", apk), app["version"], app["android"]["versionCode"])
    check_permissions(run_aapt(args.aapt, "dump", "permissions", apk), MANDATORY_BLOCKED)
    check_activity_deeplinks(run_aapt(args.aapt, "dump", "xmltree", apk, "AndroidManifest.xml"))
    check_zip(apk, bundle)
    with ZipFile(apk) as archive:
        for source, target in [
            ("ZXING-LIBRARY-0.23.0.txt", "zxing-library-0.23.0.txt"),
            ("ZXING-TEXT-ENCODING-0.9.0.txt", "zxing-text-encoding-0.9.0.txt"),
            ("TS-CUSTOM-ERROR-3.3.1.txt", "ts-custom-error-3.3.1.txt"),
            ("PDF-LIB-NOTICES-1.17.1.txt", "pdf-lib-notices-1.17.1.txt"),
        ]:
            assert archive.read("assets/alo-licenses/" + target) == (root / "licenses" / source).read_bytes()
    artifact = root / "emulator-artifact"
    artifact.mkdir(exist_ok=True)
    target = artifact / ("Alo-Emulator-" + app["version"] + "-x86_64.apk")
    shutil.copyfile(apk, target)
    metadata = {
        "sourceCommit": args.source,
        "package": APP_ID,
        "versionName": app["version"],
        "versionCode": app["android"]["versionCode"],
        "abi": "x86_64",
        "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
        "offlineFixture": True,
        "productionRelease": False,
    }
    (artifact / "build-info.json").write_text(json.dumps(metadata, indent=2) + "\n")
    print(target.name, "verified as isolated offline x86_64 emulator test APK")


if __name__ == "__main__":
    main()
