"""Pure parser/ZIP tests: no SDK, ADB, device or real APK needed."""
import importlib.util
import io
from pathlib import Path
import unittest
import runpy
from zipfile import ZipFile

spec = importlib.util.spec_from_file_location("verify_emulator_apk", Path(__file__).with_name("verify-emulator-apk.py"))
verify = importlib.util.module_from_spec(spec)
spec.loader.exec_module(verify)

GOOD_BADGING = (
    "package: name='app.lovable.nosypushup.emulator' versionCode='40000123' "
    "versionName='1.0.15-emulator.123'\nnative-code: 'x86_64'\n"
)
GOOD_MANIFEST = """
E: manifest
  E: queries
    E: intent
      E: category
        A: android:name(0x01010003)="android.intent.category.BROWSABLE"
      E: data
        A: android:scheme(0x01010027)="https"
  E: application
    E: activity
      E: intent-filter
        E: action
          A: android:name(0x01010003)="android.intent.action.MAIN"
        E: category
          A: android:name(0x01010003)="android.intent.category.LAUNCHER"
"""


GOOD_BUNDLE = b"offline-test " + verify.OUTBOUND_GUARD_MARKER.encode()


def fixture_zip(abi="x86_64", bundle=GOOD_BUNDLE, dex=b"AloLiveFog AloHealth AloTextPicker AloLiveTimer readExtendedToday readSelectedToday getNotificationReadiness openNotificationSettings getLiveUpdateStatus openLiveUpdateSettings canPostPromotedNotifications hasPromotableCharacteristics getDeviceReminderStatus scheduleDeviceReminder cancelDeviceReminder AloDeviceCheck getDeviceStatus AloCapsuleDate chooseDate AloIncomingShare armShare disarmShare takeShare AloImageWorkshop armImage disarmImage pickImage exportImage exportCropImage exportQrImage AloPdfWorkshop armPdf disarmPdf pickPdf exportPdf AloDeviceHaptics tapHaptic"):
    file = io.BytesIO()
    with ZipFile(file, "w") as archive:
        archive.writestr("assets/index.android.bundle", bundle)
        archive.writestr("lib/" + abi + "/libexpo-modules-core.so", b"x")
        archive.writestr("classes.dex", dex)
    file.seek(0)
    return file


class APKGuardTest(unittest.TestCase):
    def test_badging(self):
        verify.check_badging(GOOD_BADGING, "1.0.15-emulator.123", 40000123)
        for invalid in [
            GOOD_BADGING.replace(".emulator'", "'"),
            GOOD_BADGING.replace("x86_64", "arm64-v8a"),
            GOOD_BADGING.replace("40000123", "30000123"),
        ]:
            with self.assertRaises(AssertionError):
                verify.check_badging(invalid, "1.0.15-emulator.123", 40000123)

    def test_permissions(self):
        good = "package: app.lovable.nosypushup.emulator\nuses-permission: name='android.permission.VIBRATE'"
        verify.check_permissions(good, verify.MANDATORY_BLOCKED)
        with self.assertRaises(AssertionError):
            verify.check_permissions(good + "\nuses-permission: name='android.permission.INTERNET'", verify.MANDATORY_BLOCKED)
        with self.assertRaises(AssertionError):
            verify.check_permissions(good + "\nuses-permission: name='android.permission.POST_PROMOTED_NOTIFICATIONS'", verify.MANDATORY_BLOCKED)
        for permission in ["SCHEDULE_EXACT_ALARM", "USE_EXACT_ALARM"]:
            with self.assertRaises(AssertionError):
                verify.check_permissions(good + "\nuses-permission: name='android.permission." + permission + "'", verify.MANDATORY_BLOCKED)
        for permission in ["READ_HEART_RATE", "READ_DISTANCE", "READ_EXERCISE", "READ_WEIGHT", "WRITE_EXERCISE"]:
            with self.assertRaises(AssertionError):
                verify.check_permissions(good + "\nuses-permission: name='android.permission.health." + permission + "'", verify.MANDATORY_BLOCKED)
        with self.assertRaises(AssertionError):
            verify.check_permissions(good + "\nuses-permission: name='com.android.alarm.permission.SET_ALARM'", verify.MANDATORY_BLOCKED)
        with self.assertRaises(AssertionError):
            verify.check_permissions(good.replace(".emulator", ""), verify.MANDATORY_BLOCKED)

    def test_manifest(self):
        verify.check_activity_deeplinks(GOOD_MANIFEST)
        with self.assertRaises(AssertionError):
            verify.check_activity_deeplinks(GOOD_MANIFEST + '    E: receiver\n      A: android:name=".AloDeviceReminderReceiver"\n')
        for added in [
            '      E: intent-filter\n        E: category\n          A: android:name(0x01010003)="android.intent.category.BROWSABLE"\n',
            '      E: intent-filter\n        E: data\n          A: android:scheme(0x01010027)="alo"\n',
            '      E: intent-filter\n        E: action\n          A: android:name(0x01010003)="android.intent.action.VIEW"\n',
        ]:
            with self.assertRaises(AssertionError):
                verify.check_activity_deeplinks(GOOD_MANIFEST + added)
        with self.assertRaises(AssertionError):
            verify.check_activity_deeplinks(GOOD_MANIFEST.replace("android.intent.category.LAUNCHER", "not.launcher"))

    def test_production_text_share_and_offline_block(self):
        checker = runpy.run_path(str(Path(__file__).with_name("verify-incoming-share.py")))
        manifest = """
E: manifest
  E: application
    E: activity
      A: android:name(0x01010003)="app.lovable.nosypushup.AloShareTextActivity"
      A: android:exported(0x01010010)=(type 0x12)0xffffffff
      A: android:excludeFromRecents(0x01010017)=(type 0x12)0xffffffff
      A: android:noHistory(0x0101022d)=(type 0x12)0xffffffff
      E: intent-filter
        E: action
          A: android:name(0x01010003)="android.intent.action.SEND"
        E: category
          A: android:name(0x01010003)="android.intent.category.DEFAULT"
        E: data
          A: android:mimeType(0x01010026)="text/plain"
"""
        checker["check_share_manifest"](manifest)
        for bad in (manifest.replace("text/plain", "*/*"),
                    manifest.replace("action.SEND", "action.SEND_MULTIPLE"),
                    manifest.replace("0x12)0xffffffff", "0x12)0x0", 1),
                    manifest + manifest):
            with self.assertRaises(AssertionError):
                checker["check_share_manifest"](bad)
        with self.assertRaises(AssertionError):
            verify.check_activity_deeplinks(GOOD_MANIFEST + manifest)
        with self.assertRaises(AssertionError):
            verify.check_activity_deeplinks(GOOD_MANIFEST +
                '      E: intent-filter\n        E: action\n          A: android:name(0x01010003)="android.intent.action.SEND"\n')
        apk = fixture_zip()
        with ZipFile(apk, "a") as archive:
            archive.writestr("classes9.dex", b"AloShareTextActivity")
        with self.assertRaises(AssertionError):
            verify.check_zip(apk, GOOD_BUNDLE)

    def test_production_image_picker_is_not_in_offline_apk(self):
        for marker in (b"ALO_IMAGE_WORKSHOP_NATIVE_PICKER_V1", b"pickCodeImage", b"alo_code_image_read_v1"):
            apk = fixture_zip()
            with ZipFile(apk, "a") as archive:
                archive.writestr("classes9.dex", marker)
            with self.assertRaises(AssertionError):
                verify.check_zip(apk, GOOD_BUNDLE)

    def test_launcher_shortcut_metadata(self):
        with self.assertRaises(AssertionError):
            verify.check_activity_deeplinks(GOOD_MANIFEST + '    E: meta-data\n      A: android:name="android.app.shortcuts"\n')
        check = runpy.run_path(str(Path(__file__).with_name("verify-launcher-shortcuts.py")))
        manifest = """
E: manifest
  E: application
    E: activity
      A: android:name(0x01010003)="app.lovable.nosypushup.MainActivity"
      E: intent-filter
        E: action
          A: android:name(0x01010003)="android.intent.action.MAIN"
        E: category
          A: android:name(0x01010003)="android.intent.category.LAUNCHER"
      E: meta-data
        A: android:name(0x01010003)="android.app.shortcuts"
        A: android:resource(0x01010025)=@0x7f130001
"""
        self.assertEqual(check["check_shortcut_manifest"](manifest), 0x7f130001)
        for bad in [manifest.replace("MainActivity", "Other"), manifest.replace("@0x7f130001", "@0x0"), manifest + manifest]:
            with self.assertRaises(AssertionError):
                check["check_shortcut_manifest"](bad)
        xml = "E: shortcuts\n" + "\n".join(
            f"""  E: shortcut
    A: android:shortcutId(0x01010501)="alo_{route}"
    A: android:shortcutShortLabel(0x01010502)=@0x7f100001
    A: android:shortcutLongLabel(0x01010503)=@0x7f100002
    A: android:icon(0x01010002)=@0x7f020001
    E: intent
      A: android:action(0x0101002d)="android.intent.action.VIEW"
      A: android:targetPackage(0x01010021)="app.lovable.nosypushup"
      A: android:targetClass(0x0101002e)="app.lovable.nosypushup.MainActivity"
      A: android:data(0x0101002f)="app.lovable.nosypushup://shortcut/{route}" """
            for route in ("mira", "nexus", "training", "tools")
        )
        check["check_shortcut_xml"](xml)
        for bad in [xml.replace("shortcut/nexus", "shortcut/nexus?account=other"), xml.replace("android.intent.action.VIEW", "android.intent.action.SEND", 1), xml + "\n  E: shortcut\n"]:
            with self.assertRaises(AssertionError):
                check["check_shortcut_xml"](bad)

    def test_home_widget_metadata(self):
        check = runpy.run_path(str(Path(__file__).with_name("verify-home-widget.py")))
        widget = """
E: manifest
  E: application
    E: receiver
      A: android:name(0x01010003)="app.lovable.nosypushup.AloQuickAccessWidget"
      A: android:exported(0x01010010)=(type 0x12)0x0
      E: intent-filter
        E: action
          A: android:name(0x01010003)="android.appwidget.action.APPWIDGET_UPDATE"
      E: meta-data
        A: android:name(0x01010003)="android.appwidget.provider"
        A: android:resource(0x01010025)=@0x7f130001
"""
        self.assertEqual(check["check_widget_manifest"](widget),0x7f130001)
        for bad in (widget.replace("0x12)0x0","0x12)0xffffffff"),widget.replace("APPWIDGET_UPDATE","OTHER"),widget+widget):
            with self.assertRaises(AssertionError):
                check["check_widget_manifest"](bad)
        provider = """
E: appwidget-provider
  A: android:updatePeriodMillis(0x01010250)=(type 0x10)0x0
  A: android:widgetCategory(0x010103c4)=(type 0x11)0x1
  A: android:initialLayout(0x01010251)=@0x7f0d0021
"""
        self.assertEqual(check["check_provider"](provider),0x7f0d0021)
        for bad in (provider.replace("0x10)0x0","0x10)0x10"),provider.replace("0x11)0x1","0x11)0x3")):
            with self.assertRaises(AssertionError):
                check["check_provider"](bad)
        with self.assertRaisesRegex(AssertionError,"Production widget"):
            verify.check_activity_deeplinks(GOOD_MANIFEST+widget)
        leaked=fixture_zip()
        with ZipFile(leaked,"a") as archive:
            archive.writestr("classes9.dex",b"AloQuickAccessWidget")
        leaked.seek(0)
        with self.assertRaisesRegex(AssertionError,"Production widget"):
            verify.check_zip(leaked,GOOD_BUNDLE)

        resources=fixture_zip()
        with ZipFile(resources,"a") as archive:
            archive.writestr("resources.arsc", b"alo_quick_access_widget")
        resources.seek(0)
        with self.assertRaisesRegex(AssertionError,"Production widget"):
            verify.check_zip(resources,GOOD_BUNDLE)

    def test_mira_tile_signature_permission(self):
        check = runpy.run_path(str(Path(__file__).with_name("verify-quick-tile.py")))
        tile = """
E: manifest
  E: application
    E: service
      A: android:name(0x01010003)="app.lovable.nosypushup.AloMiraQuickTile"
      A: android:exported(0x01010010)=(type 0x12)0xffffffff
      A: android:permission(0x01010006)="android.permission.BIND_QUICK_SETTINGS_TILE"
      A: android:label(0x01010001)=@0x7f100005
      A: android:icon(0x01010002)=@0x7f080002
      E: intent-filter
        E: action
          A: android:name(0x01010003)="android.service.quicksettings.action.QS_TILE"
"""
        self.assertEqual(check["check_tile_manifest"](tile),(0x7f080002,0x7f100005))
        for bad in (tile.replace("BIND_QUICK_SETTINGS_TILE","INTERNET"),tile.replace("0x12)0xffffffff","0x12)0x0"),tile.replace("QS_TILE","OTHER"),tile+tile):
            with self.assertRaises(AssertionError):
                check["check_tile_manifest"](bad)
        with self.assertRaisesRegex(AssertionError,"Production quick tile"):
            verify.check_activity_deeplinks(GOOD_MANIFEST+tile)
        leaked=fixture_zip()
        with ZipFile(leaked,"a") as archive:
            archive.writestr("classes9.dex",b"AloMiraQuickTile")
        leaked.seek(0)
        with self.assertRaisesRegex(AssertionError,"Production quick tile"):
            verify.check_zip(leaked,GOOD_BUNDLE)
        resources=fixture_zip()
        with ZipFile(resources,"a") as archive:
            archive.writestr("resources.arsc", b"alo_mira_tile_icon")
        resources.seek(0)
        with self.assertRaisesRegex(AssertionError,"quick tile resource"):
            verify.check_zip(resources,GOOD_BUNDLE)

    def test_production_reminder_manifest(self):
        verify_manifest = runpy.run_path(str(Path(__file__).with_name("verify-device-reminder-manifest.py")))["check_device_reminder_manifest"]
        good = GOOD_MANIFEST + """
    E: receiver (line=99)
      A: android:name(0x01010003)="app.lovable.nosypushup.AloDeviceReminderReceiver" (Raw: "app.lovable.nosypushup.AloDeviceReminderReceiver")
      A: android:exported(0x01010010)=(type 0x12)0x0
"""
        verify_manifest(good, "")
        for bad in [GOOD_MANIFEST, good.replace("0x0\n", "0xffffffff\n"), good + "      E: intent-filter\n"]:
            with self.assertRaises(AssertionError):
                verify_manifest(bad, "")
        with self.assertRaises(AssertionError):
            verify_manifest(good, "android.permission.SCHEDULE_EXACT_ALARM")

    def test_zip(self):
        verify.check_zip(fixture_zip(), GOOD_BUNDLE)
        injected = fixture_zip()
        with ZipFile(injected, "a") as archive:
            archive.writestr("classes9.dex", b"ALO_PDF_WORKSHOP_NATIVE_EXPORT_V1")
        injected.seek(0)
        with self.assertRaisesRegex(AssertionError, "Production PDF export leaked"):
            verify.check_zip(injected, GOOD_BUNDLE)
        injected_haptic = fixture_zip()
        with ZipFile(injected_haptic, "a") as archive:
            archive.writestr("classes9.dex", b"ALO_NATIVE_HAPTIC_INPUT_V1")
        injected_haptic.seek(0)
        with self.assertRaisesRegex(AssertionError, "Production haptic leaked"):
            verify.check_zip(injected_haptic, GOOD_BUNDLE)
        exported = fixture_zip()
        with ZipFile(exported, "a") as archive:
            archive.writestr("classes9.dex", b"alo.health.workout.export.v1")
        exported.seek(0)
        with self.assertRaisesRegex(AssertionError, "Production workout health export leaked"):
            verify.check_zip(exported, GOOD_BUNDLE)
        for marker in (b"android.intent.action.SET_ALARM", b"android.intent.action.SHOW_ALARMS"):
            system_alarm = fixture_zip()
            with ZipFile(system_alarm, "a") as archive:
                archive.writestr("classes9.dex", marker)
            system_alarm.seek(0)
            with self.assertRaisesRegex(AssertionError, "Production Android clock intent leaked"):
                verify.check_zip(system_alarm, GOOD_BUNDLE)
        leaked = fixture_zip()
        with ZipFile(leaked, "a") as archive:
            archive.writestr("res/shortened.xml", b"app.lovable.nosypushup://shortcut/nexus")
        leaked.seek(0)
        with self.assertRaisesRegex(AssertionError, "Production shortcut XML"):
            verify.check_zip(leaked, GOOD_BUNDLE)
        with self.assertRaises(AssertionError):
            verify.check_zip(fixture_zip("arm64-v8a"), GOOD_BUNDLE)
        with self.assertRaises(AssertionError):
            verify.check_zip(fixture_zip(bundle=GOOD_BUNDLE + b"/native/mira"), GOOD_BUNDLE + b"/native/mira")
        with self.assertRaises(AssertionError):
            verify.check_zip(fixture_zip(bundle=GOOD_BUNDLE + b"neonhain"), GOOD_BUNDLE + b"neonhain")
        with self.assertRaises(AssertionError):
            verify.check_zip(fixture_zip(dex=b"none"), GOOD_BUNDLE)
        with self.assertRaises(AssertionError):
            verify.check_zip(fixture_zip(dex=b"AloLiveFog AloHealth AloTextPicker AloLiveTimer"), GOOD_BUNDLE)
        with self.assertRaises(AssertionError):
            verify.check_zip(fixture_zip(), b"mismatched")
        with self.assertRaisesRegex(AssertionError, "external navigation guard missing"):
            verify.check_zip(fixture_zip(bundle=b"offline-test"), b"offline-test")


if __name__ == "__main__":
    unittest.main()
