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


def fixture_zip(abi="x86_64", bundle=GOOD_BUNDLE, dex=b"AloLiveFog AloHealth AloTextPicker AloLiveTimer readExtendedToday getNotificationReadiness openNotificationSettings getDeviceReminderStatus scheduleDeviceReminder cancelDeviceReminder"):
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
        for permission in ["READ_HEART_RATE", "READ_DISTANCE", "READ_EXERCISE", "READ_WEIGHT"]:
            with self.assertRaises(AssertionError):
                verify.check_permissions(good + "\nuses-permission: name='android.permission.health." + permission + "'", verify.MANDATORY_BLOCKED)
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
