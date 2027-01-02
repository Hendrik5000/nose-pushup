"""Pure tests for opt-in visual-smoke guards. No adb, Android or writes."""
from contextlib import redirect_stderr, redirect_stdout
import hashlib
import io
import importlib.util
import json
from pathlib import Path
import struct
import sys
import unittest
from unittest.mock import Mock, patch

spec = importlib.util.spec_from_file_location(
    "native_visual_smoke", Path(__file__).with_name("native-visual-smoke.py")
)
visual = importlib.util.module_from_spec(spec)
spec.loader.exec_module(visual)


class MemoryFile:
    def __init__(self, name, data):
        self.name = name
        self.data = data

    def read_text(self):
        return self.data.decode()

    def read_bytes(self):
        return self.data


class MemoryRoot:
    def __init__(self, metadata, data):
        self.apk = MemoryFile(
            f"Alo-Emulator-{metadata['versionName']}-x86_64.apk", data
        )
        self.info = MemoryFile("build-info.json", json.dumps(metadata).encode())

    def __truediv__(self, name):
        assert name == self.info.name
        return self.info

    def glob(self, pattern):
        assert pattern == "*.apk"
        return [self.apk]


class VisualGuards(unittest.TestCase):
    def info(self):
        return {
            "package": visual.APP_ID,
            "abi": "x86_64",
            "offlineFixture": True,
            "productionRelease": False,
            "sourceCommit": "a" * 40,
            "versionName": "1.0.15-emulator.3",
            "versionCode": 40000003,
            "sha256": hashlib.sha256(b"synthetic test").hexdigest(),
        }

    def test_startup_diagnostics_scope_and_redaction(self):
        def xml(*packages):
            return ('<hierarchy>' + ''.join(
                f'<node package="{p}" bounds="[0,0][780,1600]" visible-to-user="true"/>'
                for p in packages) + '</hierarchy>').encode()
        self.assertEqual(visual.startup_packages(xml(visual.APP_ID,"com.android.systemui")),
                         {"appVisible":True,"launcherVisible":False,"systemVisible":True})
        self.assertEqual(visual.startup_packages(xml("com.android.launcher3")),
                         {"appVisible":False,"launcherVisible":True,"systemVisible":False})
        self.assertIsNone(visual.startup_packages(xml("another.app")))
        self.assertIsNone(visual.startup_packages(xml(visual.APP_ID,"another.app")))
        log = "\n".join([
            "E/AndroidRuntime( 2): Process: another.app, PID: 2",
            "E/AndroidRuntime( 2): java.lang.IllegalStateException: unrelated",
            f"E/AndroidRuntime( 3): Process: {visual.APP_ID}, PID: 3",
            "E/AndroidRuntime( 3): java.lang.IllegalStateException: unable to load https://example.test/secret user@example.test",
            "E/AndroidRuntime( 2): Caused by: unrelated",
            "E/AndroidRuntime( 3): at com.example.App.start(App.java:2)",
            "I/Other( 3): do not inspect",
        ])
        self.assertEqual(visual.startup_crash_lines(log),[
            "java.lang.IllegalStateException: unable to load [redacted] [redacted]",
            "at com.example.App.start(App.java:2)",
        ])
        self.assertEqual(visual.startup_crash_lines("E/AndroidRuntime( 2): unrelated"),[])
        with patch.object(visual,"command",return_value=b"List of devices attached\nother-device device\n"), patch.object(visual,"shell") as shell:
            visual.diagnostic_startup(None,"offline-menu")
            shell.assert_not_called()

    def test_artifact_identity_and_digest(self):
        info = self.info()
        actual, apk = visual.metadata(MemoryRoot(info, b"synthetic test"))
        self.assertEqual(actual, info)
        self.assertEqual(apk.name, "Alo-Emulator-1.0.15-emulator.3-x86_64.apk")
        for key, value in [
            ("package", "app.lovable.nosypushup"),
            ("abi", "arm64-v8a"),
            ("offlineFixture", False),
            ("productionRelease", True),
            ("sourceCommit", "invalid"),
            ("versionName", "1.0.15"),
            ("versionCode", 15),
            ("sha256", "0" * 64),
        ]:
            with self.subTest(key=key):
                with self.assertRaises(RuntimeError):
                    visual.metadata(MemoryRoot({**info, key: value}, b"synthetic test"))

    def test_no_guessed_ui_target(self):
        data = b'<hierarchy><node content-desc="Spotlight" bounds="[10,20][50,60]" clickable="true"/><node text="Spotlight" bounds="[0,0][0,0]"/><node text="Not Spotlight" bounds="[0,0][100,100]"/><node text="Spotlight" bounds="[0,0][900,1700]"/><node text="Spotlight" visible-to-user="false" bounds="[100,100][200,200]"/></hierarchy>'
        found = visual.matching_nodes(data, "Spotlight")
        self.assertEqual(len(found), 1)
        self.assertEqual(visual.point(found[0]), (30, 40))
        self.assertEqual(visual.matching_nodes(data, "Spot"), [])

    def test_training_replaces_calculation_and_copy_feedback(self):
        field = '<node class="android.widget.EditText" content-desc="Überall suchen" text="Training" bounds="[10,20][50,60]"/>'
        hit = '<node content-desc="Training öffnen" bounds="[10,80][50,120]"/>'
        def xml(*parts):
            return ("<hierarchy>" + "".join(parts) + "</hierarchy>").encode()
        self.assertTrue(visual.training_results_current(xml(field, hit)))
        self.assertFalse(visual.training_results_current(xml(hit)))
        self.assertFalse(visual.training_results_current(xml(field, field, hit)))
        self.assertFalse(visual.training_results_current(xml(field.replace('text="Training"', 'text="2+2"'), hit)))
        self.assertFalse(visual.training_results_current(xml(field)))
        for label in ("Sofortergebnis", "Ergebnis kopieren", "Ergebnis kopiert.", "= 4"):
            stale = f'<node text="{label}" bounds="[10,130][50,170]"/>'
            with self.subTest(label=label):
                self.assertFalse(visual.training_results_current(xml(field, hit, stale)))

    def test_training_wait_requires_two_current_observations(self):
        with patch.object(visual, "training_results_current", side_effect=[True, False, True, True]) as current, \
             patch.object(visual, "ui_xml", return_value=b"synthetic"), \
             patch.object(visual.time, "sleep"):
            visual.expect_training_results()
        self.assertEqual(current.call_count, 4)

    def test_no_local_device_capture(self):
        with patch.dict(visual.os.environ, {"GITHUB_ACTIONS": "false"}, clear=True):
            with self.assertRaisesRegex(RuntimeError, "no local device"):
                visual.capture(Path("unused"), Path("unused"))

    def test_install_status_requires_successful_exit_and_final_status(self):
        for output in [
            "Success\n",
            "Performing Streamed Install\r\nSuccess\r\n",
            "Performing Push Install\n\nSuccess\n",
        ]:
            with self.subTest(output=output):
                self.assertTrue(visual.install_succeeded(0, output))
        for code, output in [
            (1, "Success\n"),
            (-9, "Success\n"),
            (0, ""),
            (0, "Performing Streamed Install\n"),
            (0, "Success: partial\n"),
            (0, "Failure [INSTALL_FAILED_INVALID_APK]\nSuccess\n"),
            (0, "Error: unexpected result\nSuccess\n"),
            (0, "adb: failed to install\nSuccess\n"),
            (0, "Success\nError\n"),
        ]:
            with self.subTest(code=code, output=output):
                self.assertFalse(visual.install_succeeded(code, output))

    def test_exact_isolated_package_base_path(self):
        valid = f"package:/data/app/~~prefix==/{visual.APP_ID}-suffix==/base.apk"
        self.assertTrue(visual.isolated_package_path(valid + "\r\n"))
        self.assertTrue(visual.isolated_package_path(f"package:/data/app/{visual.APP_ID}-suffix/base.apk"))
        for path in [
            "",
            valid.replace(visual.APP_ID, "app.lovable.nosypushup"),
            valid.replace(visual.APP_ID, visual.APP_ID + ".other"),
            valid.replace("/data/app/", "/system/app/"),
            valid.replace("/base.apk", "/split_config.x86_64.apk"),
            valid + "\n" + valid,
            valid.replace("~~prefix==", ".."),
            valid.replace("package:", ""),
            valid.replace("-suffix==", ""),
        ]:
            with self.subTest(path=path):
                self.assertFalse(visual.isolated_package_path(path))

    def test_install_transcript_redacts_unknown_content_and_is_bounded(self):
        raw = "Performing Streamed Install\nFailure [INSTALL_FAILED_INVALID_APK: /private/path/token]\nhttps://private.example/key\nSuccess\n"
        redacted = visual.redacted_install_transcript(raw)
        self.assertIn("Performing Streamed Install", redacted)
        self.assertIn("INSTALL_FAILED_INVALID_APK", redacted)
        self.assertIn("Success", redacted)
        self.assertNotIn("/private/path", redacted)
        self.assertNotIn("private.example", redacted)
        bounded = visual.redacted_install_transcript("private diagnostic\n" * 50 + "Success")
        self.assertIn("[truncated]", bounded)
        self.assertLessEqual(len(bounded.splitlines()), 13)
        self.assertLess(len(bounded), 500)

    def test_install_verifies_package_readback_and_never_replaces(self):
        result = visual.subprocess.CompletedProcess([], 0, "Performing Streamed Install\nSuccess\n")
        path = f"package:/data/app/~~prefix==/{visual.APP_ID}-suffix==/base.apk"
        with patch.object(visual.subprocess, "run", return_value=result) as run, \
             patch.object(visual, "shell", side_effect=["package:" + visual.APP_ID, path]) as shell, \
             redirect_stdout(io.StringIO()):
            visual.install_isolated(Path("review.apk"))
        self.assertEqual(run.call_args.args[0], ["adb", "-s", visual.SERIAL, "install", "review.apk"])
        self.assertEqual(run.call_args.kwargs["timeout"], 90)
        self.assertFalse(run.call_args.kwargs["check"])
        self.assertEqual(shell.call_args_list[0].args, ("pm", "list", "packages", visual.APP_ID))
        self.assertEqual(shell.call_args_list[1].args, ("pm", "path", visual.APP_ID))

        for package_list, package_path in [
            ("package:app.lovable.nosypushup", path),
            ("package:" + visual.APP_ID, path.replace(visual.APP_ID, "app.lovable.nosypushup")),
        ]:
            with patch.object(visual.subprocess, "run", return_value=result), \
                 patch.object(visual, "shell", side_effect=[package_list, package_path]), \
                 redirect_stdout(io.StringIO()), self.assertRaises(RuntimeError):
                visual.install_isolated(Path("review.apk"))

        failed = visual.subprocess.CompletedProcess([], 1, "Success\n")
        with patch.object(visual.subprocess, "run", return_value=failed), \
             patch.object(visual, "shell") as shell, \
             redirect_stdout(io.StringIO()), self.assertRaises(RuntimeError):
            visual.install_isolated(Path("review.apk"))
        shell.assert_not_called()

    def test_install_timeout_reports_redacted_diagnostic_and_does_not_retry(self):
        timeout = visual.subprocess.TimeoutExpired(
            ["adb", "install"], 90, output=b"Error: /private/test/token"
        )
        log = io.StringIO()
        with patch.object(visual.subprocess, "run", side_effect=timeout) as run, \
             patch.object(visual, "shell") as shell, \
             redirect_stdout(log), self.assertRaisesRegex(RuntimeError, "no retry"):
            visual.install_isolated(Path("review.apk"))
        run.assert_called_once()
        shell.assert_not_called()
        self.assertIn("[redacted install error]", log.getvalue())
        self.assertNotIn("/private/test/token", log.getvalue())

    def test_ime_visibility_requires_unambiguous_status(self):
        for text, expected in [
            (" mInputShown=true\n", True),
            ("Input Method Manager Service state:\n  mInputShown=false\n", False),
            ("mInputShown=false\nmInputShown=true\n", None),
            ("prefix mInputShown=true\n", None),
            ("mInputShown=trueish\n", None),
            ("focused=true\n", None),
        ]:
            with self.subTest(text=text):
                self.assertIs(visual.ime_visibility(text), expected)

    def test_keyboard_gate_never_backs_when_already_hidden(self):
        with patch.object(visual, "stable_ime_visibility", return_value=False) as state, \
             patch.object(visual, "shell") as shell, \
             patch.object(visual, "expect_label") as label, redirect_stdout(io.StringIO()):
            visual.hide_spotlight_keyboard()
        state.assert_called_once_with()
        shell.assert_not_called()
        label.assert_called_once_with("Spotlight schließen")

    def test_keyboard_gate_hides_once_then_checks_visibility_and_modal(self):
        with patch.object(visual, "stable_ime_visibility", side_effect=[True, False]) as state, \
             patch.object(visual, "shell") as shell, \
             patch.object(visual, "expect_label") as label, redirect_stdout(io.StringIO()):
            visual.hide_spotlight_keyboard()
        shell.assert_called_once_with("input", "keyevent", "4")
        self.assertEqual(state.call_args_list[1].kwargs, {"expected": False})
        label.assert_called_once_with("Spotlight schließen")

    def test_keyboard_gate_requires_known_visibility(self):
        with patch.object(visual, "stable_ime_visibility", side_effect=RuntimeError("unknown")), \
             patch.object(visual, "shell") as shell, \
             patch.object(visual, "expect_label") as label, self.assertRaises(RuntimeError):
            visual.hide_spotlight_keyboard()
        shell.assert_not_called()
        label.assert_not_called()

    def test_stable_ime_visibility_waits_for_matching_samples(self):
        with patch.object(visual, "shell", side_effect=[
            "mInputShown=true", "mInputShown=false", "mInputShown=false"
        ]) as shell, patch.object(visual.time, "sleep"):
            self.assertFalse(visual.stable_ime_visibility())
        self.assertEqual(shell.call_count, 3)

    def test_diagnostic_refuses_unexpected_package(self):
        xml = f'<hierarchy><node package="{visual.APP_ID}" bounds="[0,0][100,100]"/><node package="other" bounds="[0,0][100,100]"/></hierarchy>'
        with patch.object(visual, "ui_xml", return_value=xml), patch.object(visual, "adb") as adb:
            visual.diagnostic_spotlight(Path("unused"))
        adb.assert_not_called()

    def test_diagnostic_writes_only_explicitly_named_synthetic_failure(self):
        xml = f'<hierarchy><node package="{visual.APP_ID}" bounds="[0,0][100,100]"/></hierarchy>'
        data = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 780, 1600)
        from unittest.mock import MagicMock
        shots = MagicMock()
        with patch.object(visual, "ui_xml", return_value=xml), \
             patch.object(visual, "shell", return_value="1"), \
             patch.object(visual, "adb", return_value=data), redirect_stdout(io.StringIO()):
            visual.diagnostic_spotlight(shots)
        shots.__truediv__.assert_called_once_with("diagnostic-spotlight-failure.png")
        shots.__truediv__.return_value.write_bytes.assert_called_once_with(data)

        with patch.object(visual, "ui_xml", return_value=xml), \
             patch.object(visual, "shell", return_value="0"), \
             patch.object(visual, "adb") as adb:
            visual.diagnostic_spotlight(shots)
        adb.assert_not_called()

    def test_optional_news_is_not_loaded_by_default(self):
        for args, base in [
            (["capture", "apk", "shots"], "capture"),
            (["compare", "shots"], "compare"),
            (["verify", "apk", "tools"], "verify"),
        ]:
            with patch.object(sys, "argv", ["visual"] + args), \
                 patch.object(visual, base) as original, \
                 patch.object(visual, "load_news_helper") as helper:
                visual.main()
            original.assert_called_once()
            helper.assert_not_called()

    def test_explicit_news_preflight_capture_and_comparison_order(self):
        permit = object()
        helper = Mock()
        events = []
        helper.preflight_news.side_effect = lambda *a: events.append("preflight") or permit
        helper.capture_news.side_effect = lambda *a: events.append("news")
        with patch.object(sys, "argv", ["visual", "capture", "apk", "shots", "--include-news"]), \
             patch.dict(sys.modules, {visual.__name__: visual}), \
             patch.object(visual, "capture", side_effect=lambda *a: events.append("baseline")) as base, \
             patch.object(visual, "load_news_helper", return_value=helper):
            visual.main()
        base.assert_called_once_with(Path("apk"), Path("shots"))
        helper.preflight_news.assert_called_once_with(visual)
        helper.capture_news.assert_called_once_with(visual, Path("shots"), permit)
        self.assertEqual(events, ["preflight", "baseline", "news"])

        helper = Mock()
        events = []
        helper.compare_news.side_effect = lambda *a: events.append("news")
        with patch.object(sys, "argv", ["visual", "compare", "shots", "--include-news"]), \
             patch.dict(sys.modules, {visual.__name__: visual}), \
             patch.object(visual, "compare", side_effect=lambda *a: events.append("baseline")) as base, \
             patch.object(visual, "load_news_helper", return_value=helper):
            visual.main()
        base.assert_called_once_with(Path("shots"))
        helper.preflight_news.assert_not_called()
        helper.compare_news.assert_called_once_with(visual, Path("shots"))
        self.assertEqual(events, ["baseline", "news"])

    def test_news_not_started_if_preflight_or_baseline_fails(self):
        for fail_preflight in (True, False):
            helper = Mock()
            if fail_preflight:
                helper.preflight_news.side_effect = RuntimeError("preflight failed")
            with patch.object(sys, "argv", ["visual", "capture", "apk", "shots", "--include-news"]), \
                 patch.dict(sys.modules, {visual.__name__: visual}), \
                 patch.object(visual, "capture", side_effect=RuntimeError("baseline failed")) as base, \
                 patch.object(visual, "load_news_helper", return_value=helper), self.assertRaises(RuntimeError):
                visual.main()
            helper.preflight_news.assert_called_once_with(visual)
            helper.capture_news.assert_not_called()
            self.assertEqual(base.call_count, 0 if fail_preflight else 1)

    def test_news_cannot_change_artifact_verifier_mode(self):
        with patch.object(sys, "argv", ["visual", "verify", "apk", "tools", "--include-news"]), \
             patch.object(visual, "verify") as verify, patch.object(visual, "load_news_helper") as helper, \
             redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            visual.main()
        verify.assert_not_called()
        helper.assert_not_called()

    def test_png_guard(self):
        png = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 780, 1600)
        self.assertEqual(visual.png_size(png), visual.PIXELS)
        with self.assertRaises(RuntimeError):
            visual.png_size(b"not a PNG")


if __name__ == "__main__":
    unittest.main()
