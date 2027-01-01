"""Synthetic guards for opt-in app-surface visual smoke (no emulator/device)."""
import contextlib
import importlib.util
import io
import pathlib
import types
import unittest
from unittest.mock import Mock, patch
import xml.etree.ElementTree as ET


def load(file, name):
    spec = importlib.util.spec_from_file_location(name, pathlib.Path(__file__).with_name(file))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


visual = load("native-visual-smoke.py", "visual")
helper = load("native-app-surfaces-visual.py", "surfaces")
HEAD = "a" * 40


def evidence():
    digests = {name: str(index + 1) * 64 for index, name in enumerate(helper.SCREENS)}
    common = {
        "syntheticFixture": True, "realAccount": False, "dataWrites": False,
        "providerRequests": 0, "sourceHead": HEAD, "observed": helper.OBSERVED,
        "parityClaim": False, "sha256": digests,
        "profileLookFixture": helper.PROFILE_LOOK_FIXTURE,
    }
    native = {**common, "package": visual.APP_ID, "actualEmulator": visual.SERIAL,
              "offline": True, "logicalDisplay": [390, 800], "pixelDisplay": [780, 1600]}
    web = {**common, "logicalViewport": [390, 800], "pixelSize": [780, 1600]}
    return native, web, digests


class SurfaceGuards(unittest.TestCase):
    def test_action_evidence(self):
        native, web, hashes = evidence()
        self.assertTrue(helper.valid_evidence(visual, native, web, HEAD, hashes, hashes))
        for key, invalid in (
            ("offline", False), ("package", "production"), ("sourceHead", "b" * 40),
            ("logicalDisplay", [320, 800]), ("realAccount", True), ("dataWrites", True),
            ("providerRequests", 1), ("providerRequests", False), ("parityClaim", True),
            ("observed", ["open App Library"]), ("sha256", {}), ("profileLookFixture", "legacy-local"),
        ):
            self.assertFalse(helper.valid_evidence(visual, {**native, key: invalid}, web, HEAD, hashes, hashes), key)
        for key, invalid in (
            ("logicalViewport", [390, 844]), ("sourceHead", "b" * 40),
            ("realAccount", True), ("dataWrites", True), ("providerRequests", 1),
            ("parityClaim", True), ("observed", []), ("profileLookFixture", None),
        ):
            self.assertFalse(helper.valid_evidence(visual, native, {**web, key: invalid}, HEAD, hashes, hashes), key)
        self.assertFalse(helper.valid_evidence(visual, native, web, HEAD, {"library": hashes["library"]}, hashes))
        self.assertFalse(helper.valid_evidence(visual, native, web, HEAD, hashes, {**hashes, "nexus": "f" * 64}))

    def test_same_run_required(self):
        proof = {"package": visual.APP_ID, "actualEmulator": visual.SERIAL, "offline": True,
                 "syntheticFixture": True, "logicalDisplay": [390, 800],
                 "pixelDisplay": [780, 1600], "observed": helper.BASELINE, "parityClaim": False}
        self.assertTrue(helper.same_run(visual, proof))
        self.assertFalse(helper.same_run(visual, {**proof, "offline": False}))
        self.assertFalse(helper.same_run(visual, {**proof, "observed": []}))

    def test_no_capture_without_one_use_preflight(self):
        news = types.SimpleNamespace(consume_news_preflight=Mock(side_effect=RuntimeError("No permit")))
        with self.assertRaisesRegex(RuntimeError, "No permit"):
            helper.capture_surfaces(visual, None, news, object())
        news.consume_news_preflight.assert_called_once()

    def test_foreign_overlay_refused(self):
        def xml(*packages):
            parent = ET.Element("hierarchy")
            for package in packages:
                ET.SubElement(parent, "node", {"package": package, "bounds": "[0,0][780,1600]",
                                              "visible-to-user": "true"})
            return ET.tostring(parent)
        self.assertTrue(helper.visible_canvas(visual, xml(visual.APP_ID, "com.android.systemui")))
        self.assertFalse(helper.visible_canvas(visual, xml(visual.APP_ID, "another.app")))
        self.assertFalse(helper.visible_canvas(visual, xml(visual.APP_ID, "com.android.inputmethod.latin")))
        self.assertFalse(helper.visible_canvas(visual, xml("com.android.systemui")))

    def test_exact_observed_labels(self):
        visible = [("Alo-Apps", 1, None), ("Apps suchen", 2, None)]
        self.assertTrue(helper.labels(visible, ("Alo-Apps", "Apps suchen")))
        self.assertFalse(helper.labels(visible, ("Alo", "Apps suchen")))
        self.assertFalse(helper.labels(visible, ("Einstellungen",)))

    def test_cli_rejects_conflicting_options_and_verify_mode(self):
        for args in (
            ["capture", "apk", "shots", "--include-app-surfaces", "--include-news"],
            ["capture", "apk", "shots", "--include-app-surfaces", "--include-mira-metric"],
            ["capture", "apk", "shots", "--include-app-surfaces", "--include-mira-read-aloud"],
            ["verify", "apk", "tools", "--include-app-surfaces"],
        ):
            with patch("sys.argv", ["visual"] + args), contextlib.redirect_stderr(io.StringIO()):
                with self.assertRaises(SystemExit) as failure:
                    visual.main()
                self.assertEqual(failure.exception.code, 2)

    def test_missing_source_refused(self):
        class FakePath:
            def __truediv__(self, _): return self
            def read_text(self): return "not-a-source"
        with self.assertRaisesRegex(RuntimeError, "exact verified screenshot source"):
            helper.source_head(FakePath())


if __name__ == "__main__":
    unittest.main()
