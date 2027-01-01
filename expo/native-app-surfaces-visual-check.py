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
news = load("native-news-visual.py", "news")
HEAD = "a" * 40


def evidence():
    digests = {name: str(index + 1) * 64 for index, name in enumerate(helper.SCREENS)}
    common = {
        "syntheticFixture": True, "realAccount": False, "dataWrites": False,
        "providerRequests": 0, "sourceHead": HEAD, "observed": helper.OBSERVED,
        "parityClaim": False, "sha256": digests,
        "profileLookFixture": helper.PROFILE_LOOK_FIXTURE, "exerciseFixture": helper.EXERCISE_FIXTURE,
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
            ("observed", ["open App Library"]), ("sha256", {}), ("profileLookFixture", "legacy-local"), ("exerciseFixture", None),
        ):
            self.assertFalse(helper.valid_evidence(visual, {**native, key: invalid}, web, HEAD, hashes, hashes), key)
        for key, invalid in (
            ("logicalViewport", [390, 844]), ("sourceHead", "b" * 40),
            ("realAccount", True), ("dataWrites", True), ("providerRequests", 1),
            ("parityClaim", True), ("observed", []), ("profileLookFixture", None), ("exerciseFixture", "wrong"),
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

    def test_exercise_readback_needs_real_matching_action_labels(self):
        node = ET.Element("node", {"clickable": "true"})
        rows = [
            ("Weiter mit Push-Ups · Zuletzt vor 3 Monaten: 10 Wiederholungen", 100, node),
            ("Push-Ups starten · Zählart: Nase · Bestwert 20", 500, node),
            ("Sit-Ups starten · Zählart: Nase · Noch kein Bestwert", 500, node),
        ]
        self.assertTrue(helper.exercise_sample_observed(rows))
        self.assertFalse(helper.exercise_sample_observed(rows[:2]))
        self.assertFalse(helper.exercise_sample_observed(rows + rows[:1]))
        self.assertFalse(helper.exercise_sample_observed([(label.replace("Bestwert 20", "Bestwert 30"), y, n) for label, y, n in rows]))

    def test_settings_search_requires_unique_editable_field(self):
        node = ET.Element("node", {"class": "android.widget.EditText", "enabled": "true",
                                   "bounds": "[30,300][730,388]"})
        rows = [(helper.SETTINGS_SEARCH, 350, node)]
        self.assertTrue(helper.settings_search_observed(rows))
        self.assertFalse(helper.settings_search_observed(rows + rows))
        self.assertFalse(helper.settings_search_observed([(helper.SETTINGS_SEARCH, 350,
                          ET.Element("node", {"class": "android.widget.EditText", "bounds": "[30,300][730,325]"}))]))
        self.assertFalse(helper.settings_search_observed([(helper.SETTINGS_SEARCH, 350,
                          ET.Element("node", {"class": "android.widget.TextView"}))]))
        self.assertFalse(helper.settings_search_observed([(helper.SETTINGS_SEARCH, 350,
                          ET.Element("node", {"class": "android.widget.EditText", "enabled": "false"}))]))

    def test_settings_search_missing_after_bounded_scroll_fails(self):
        ns = types.SimpleNamespace(app_visible=Mock(return_value=[]),
                                   scroll_bounds=Mock(return_value=(0, 40, 780, 1400)))
        xml = self.library_xml()
        with patch.object(visual, "ui_xml", return_value=xml), patch.object(visual, "shell") as shell, patch.object(helper.time, "sleep"):
            with self.assertRaisesRegex(RuntimeError, "Settings search not observed"):
                helper.scroll_settings_search(visual, ns)
        self.assertEqual(shell.call_count, 6)

    def test_exact_observed_labels(self):
        visible = [("Alo-Apps", 1, None), ("Apps suchen", 2, None)]
        self.assertTrue(helper.labels(visible, ("Alo-Apps", "Apps suchen")))
        self.assertFalse(helper.labels(visible, ("Alo", "Apps suchen")))
        self.assertFalse(helper.labels(visible, ("Einstellungen",)))

    def library_xml(self, header=True, duplicate=False, misplaced=False, overlay=False):
        root = ET.Element("hierarchy")
        def node(parent, bounds, **attrs):
            return ET.SubElement(parent, "node", {"package": visual.APP_ID,
                "bounds": bounds, "visible-to-user": "true", **attrs})
        scroll = node(root, "[0,40][780,1400]",
                      **{"class": "android.widget.ScrollView", "scrollable": "true"})
        node(scroll, "[30,60][118,148]", **{"content-desc": "Zurück zu Mira",
            "clickable": "true", "enabled": "true"})
        node(scroll, "[280,70][500,138]", text="Alo-Apps")
        if header:
            where = "[670,600][758,688]" if misplaced else "[670,60][758,148]"
            node(scroll, where, **{"content-desc": "Einstellungen",
                "clickable": "true", "enabled": "true"})
        if duplicate:
            node(scroll, "[560,60][648,148]", **{"content-desc": "Einstellungen",
                "clickable": "true", "enabled": "true"})
        node(root, "[20,1400][700,1490]", **{"content-desc": "Apps suchen"})
        # The real #21 symptom: identical accessible label on the Dock tab
        # outside the scrolling Library. It is intentionally not selectable.
        node(root, "[660,1500][760,1590]", **{"content-desc": "Einstellungen",
            "clickable": "true", "enabled": "true"})
        if overlay:
            ET.SubElement(root, "node", {"package": "another.app",
                "bounds": "[0,0][780,1600]", "visible-to-user": "true"})
        return ET.tostring(root)

    def test_selects_library_header_not_identically_labelled_dock(self):
        xml = self.library_xml()
        target = helper.library_settings_target(visual, news, xml)
        self.assertIsNotNone(target)
        self.assertEqual(visual.point(target), (714, 104))
        with patch.object(visual, "ui_xml", return_value=xml), patch.object(visual, "shell") as shell:
            helper.tap_library_settings(visual, news)
        shell.assert_called_once_with("input", "tap", "714", "104")

    def test_refuses_missing_header_duplicate_or_wrong_row(self):
        for xml in (self.library_xml(header=False), self.library_xml(misplaced=True),
                    self.library_xml(overlay=True)):
            self.assertIsNone(helper.library_settings_target(visual, news, xml))
            with patch.object(visual, "ui_xml", return_value=xml), patch.object(visual, "shell") as shell:
                with self.assertRaisesRegex(RuntimeError, "Unique visible Library Settings"):
                    helper.tap_library_settings(visual, news)
            shell.assert_not_called()
        xml = self.library_xml(duplicate=True)
        with patch.object(visual, "ui_xml", return_value=xml), patch.object(visual, "shell") as shell:
            with self.assertRaisesRegex(RuntimeError, "Ambiguous Library header control"):
                helper.tap_library_settings(visual, news)
        shell.assert_not_called()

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
