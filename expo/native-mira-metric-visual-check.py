"""Pure metric capture guard checks. No emulator, real account, or network."""
from contextlib import redirect_stderr, redirect_stdout
import importlib.util
import io
import json
from pathlib import Path
import struct
import sys
import unittest
from unittest.mock import Mock, patch

def load(name, file):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(file))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

visual = load("native_visual_smoke", "native-visual-smoke.py")
guard = load("native_news_visual", "native-news-visual.py")
metric = load("native_mira_metric_visual", "native-mira-metric-visual.py")


def row(label, top=100, package=visual.APP_ID, **extra):
    attrs = {"text": label, "package": package, "bounds": f"[0,{top}][600,{top + 36}]", **extra}
    return visual.ET.tostring(visual.ET.Element("node", attrs), encoding="unicode")


def visible(*rows):
    return guard.app_visible(visual, "<hierarchy>" + "".join(rows) + "</hierarchy>")


class MetricTests(unittest.TestCase):
    def values(self):
        return [row(metric.BADGE, 100)] + [
            row(label, 150 + i * 50) for i, label in enumerate(metric.METRIC.values())
        ]

    def test_closed_composer_readback_rejects_visible_ime_and_wrong_package(self):
        field = row(metric.FIELD, 1300, **{"class": "android.widget.EditText"})
        xml = "<hierarchy>" + field + "</hierarchy>"
        with patch.object(visual, "ui_xml", return_value=xml):
            actual = metric.closed_composer_readback(visual, guard, metric.FIELD, (0,1300,600,1336))
        self.assertEqual(metric.composer_bounds(visual, actual, metric.FIELD), (0,1300,600,1336))
        for bad in ("<hierarchy>" + field + row("key", 1100, package=metric.IME_PACKAGE) + "</hierarchy>",
                    "<hierarchy>" + field + row("other", 100, package="other.app") + "</hierarchy>",
                    "<hierarchy>" + row(metric.FIELD, 1200, **{"class": "android.widget.EditText"}) + "</hierarchy>"):
            with patch.object(visual, "ui_xml", return_value=bad), self.assertRaises(RuntimeError):
                metric.closed_composer_readback(visual, guard, metric.FIELD, (0,1300,600,1336))

    def test_exact_card_and_local_badge_required(self):
        rows = self.values()
        self.assertEqual(metric.metric_readback(visible(*rows)), metric.METRIC)
        for index in range(len(rows)):
            with self.subTest(index=index):
                self.assertIsNone(metric.metric_readback(visible(*rows[:index], *rows[index+1:])))
        self.assertIsNone(metric.metric_readback(visible(*rows, rows[1])))
        self.assertIsNone(metric.metric_readback(visible(*rows[:-1],
            row(metric.METRIC["footer"], 600, package="other"))))
        self.assertIsNone(metric.metric_readback(visible(*rows[:-1],
            row(metric.METRIC["footer"], 600, **{"visible-to-user": "false"}))))

    def test_field_exact_text_and_unique_real_edit_control(self):
        field = row(metric.FIELD, 900, **{"class": "android.widget.EditText"})
        self.assertEqual(metric.composer_field(visual, visible(field), metric.FIELD), (300, 918))
        for bad in [visible(row(metric.FIELD)), visible(field, field),
                    visible(row(metric.FIELD, package="other", **{"class": "android.widget.EditText"})),
                    visible(row("1RM 100 kg x 50", **{"class": "android.widget.EditText"}))]:
            self.assertIsNone(metric.composer_field(visual, bad, metric.FIELD))
        self.assertIsNone(metric.composer_field(visual, visible(field), metric.PROMPT))

    def test_exact_clickable_isolated_send(self):
        send = row("Senden", 900, clickable="true", enabled="true")
        self.assertEqual(metric.unique_click(visual, visible(send), "Senden"), (300, 918))
        for bad in [visible(row("Senden")), visible(send, send),
                    visible(row("Senden", package="other", clickable="true")),
                    visible(row("Senden", clickable="true", enabled="false"))]:
            with self.assertRaises(RuntimeError):
                metric.unique_click(visual, bad, "Senden")

    def test_metric_disabled_and_mutually_exclusive(self):
        for args in (["verify", "apk", "tools", "--include-mira-metric"],
                     ["capture", "apk", "shots", "--include-news", "--include-mira-metric"]):
            with patch.object(sys, "argv", ["visual"] + args), \
                 patch.object(visual, "load_metric_helper") as helper, \
                 patch.object(visual, "load_news_helper") as optional, \
                 redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                visual.main()
            helper.assert_not_called()
            optional.assert_not_called()
        with patch.object(sys, "argv", ["visual", "capture", "apk", "shots"]), \
             patch.dict(sys.modules, {visual.__name__: visual}), \
             patch.object(visual, "capture") as base, \
             patch.object(visual, "load_metric_helper") as helper:
            visual.main()
        base.assert_called_once()
        helper.assert_not_called()

    def test_opt_in_uses_one_use_preflight_before_real_capture(self):
        helper, news = Mock(), Mock()
        permit = object()
        events = []
        news.preflight_news.side_effect = lambda *a: events.append("preflight") or permit
        helper.capture_metric.side_effect = lambda *a: events.append("metric")
        with patch.object(sys, "argv", ["visual", "capture", "apk", "shots", "--include-mira-metric"]), \
             patch.dict(sys.modules, {visual.__name__: visual}), \
             patch.object(visual, "capture", side_effect=lambda *a: events.append("baseline")), \
             patch.object(visual, "load_metric_helper", return_value=helper), \
             patch.object(visual, "load_news_helper", return_value=news):
            visual.main()
        self.assertEqual(events, ["preflight", "baseline", "metric"])
        helper.capture_metric.assert_called_once_with(visual, Path("shots"), news, permit)
        with patch.object(sys, "argv", ["visual", "capture", "apk", "shots", "--include-mira-metric"]), \
             patch.dict(sys.modules, {visual.__name__: visual}), \
             patch.object(visual, "capture", side_effect=RuntimeError("baseline failed")), \
             patch.object(visual, "load_metric_helper", return_value=helper), \
             patch.object(visual, "load_news_helper", return_value=news), self.assertRaisesRegex(RuntimeError, "baseline failed"):
            visual.main()
        self.assertEqual(helper.capture_metric.call_count, 1)
        with patch.object(sys, "argv", ["visual", "compare", "shots", "--include-mira-metric"]), \
             patch.dict(sys.modules, {visual.__name__: visual}), \
             patch.object(visual, "compare"), patch.object(visual, "load_metric_helper", return_value=helper):
            visual.main()
        helper.compare_metric.assert_called_once_with(visual, Path("shots"))

    def keyboard_xml(self, field_top=900, send_top=950, ime_top=1120, root=True,
                     duplicate=False, other_package=None):
        def xml(*parts): return "<hierarchy>" + "".join(parts) + "</hierarchy>"
        field = row(metric.PROMPT, field_top, **{"class": "android.widget.EditText"})
        send = row("Senden", send_top, clickable="true", enabled="true")
        ime = visual.ET.Element("node", {
            "package": metric.IME_PACKAGE, "class": "android.widget.FrameLayout",
            "bounds": f"[0,{ime_top}][780,1504]",
        })
        key = visual.ET.SubElement(ime, "node", {
            "package": metric.IME_PACKAGE, "class": "android.widget.Button",
            "bounds": f"[0,{ime_top + 20}][80,{ime_top + 100}]",
        })
        keyboard = visual.ET.tostring(ime if root else key, encoding="unicode")
        extra = []
        if duplicate:
            extra.append(keyboard)
        if other_package:
            extra.append(row("other", 60, package=other_package))
        return xml(field, send, keyboard, *extra)

    def test_keyboard_geometry_is_actual_full_aosp_root_and_exact_controls(self):
        actual = metric.keyboard_geometry(visual, guard, self.keyboard_xml())
        self.assertEqual(actual, {"imePackage": metric.IME_PACKAGE, "imeSource": "ui-xml-root", "imeBounds": [0,1120,780,1504],
                                  "composerBounds": [0,900,600,936], "sendBounds": [0,950,600,986]})
        for bad in [self.keyboard_xml(root=False), self.keyboard_xml(duplicate=True),
                    self.keyboard_xml(other_package="wrong.app"), self.keyboard_xml(field_top=1110),
                    self.keyboard_xml(send_top=1110), self.keyboard_xml(ime_top=0),
                    "<hierarchy>" + row(metric.PROMPT, 900, **{"class": "android.widget.EditText"}) + "</hierarchy>"]:
            with self.subTest(bad=bad), self.assertRaises(RuntimeError):
                metric.keyboard_geometry(visual, guard, bad)

    def test_keyboard_capture_requires_real_shown_state_and_safe_root(self):
        from unittest.mock import MagicMock
        shots = MagicMock()
        png = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 780, 1600)
        with patch.object(metric, "same_device"), patch.object(visual, "stable_ime_visibility", return_value=True), \
             patch.object(visual, "ui_xml", return_value=self.keyboard_xml()), patch.object(visual, "adb", return_value=png):
            self.assertTrue(metric.valid_keyboard_geometry(visual, metric.capture_keyboard(visual, guard, shots)))
        shots.__truediv__.assert_called_once_with("native-mira-keyboard.png")
        for shown, xml in [(False, self.keyboard_xml()), (True, self.keyboard_xml(send_top=1110))]:
            with patch.object(metric, "same_device"), patch.object(visual, "stable_ime_visibility", return_value=shown), \
                 patch.object(visual, "ui_xml", return_value=xml), patch.object(visual, "adb") as adb, self.assertRaises(RuntimeError):
                metric.capture_keyboard(visual, guard, shots)
            adb.assert_not_called()

    def system_dumps(self):
        component = metric.IME_PACKAGE + "/.LatinIME"
        input_dump = (
            f"Current Input Method Manager state:\n  mCurMethodId={component}\n"
            f"  mCurId={component} mHaveConnection=true mBoundToMethod=true mVisibleBound=true\n"
            "  mCurTokenDisplayId=0\n  mInputShown=true\n"
        )
        display_dump = (
            "WINDOW MANAGER DISPLAY CONTENTS (dumpsys window displays)\n"
            "  Display: mDisplayId=0\n"
            f"  mCurrentFocus=Window{{abc u0 {visual.APP_ID}/app.lovable.nosypushup.MainActivity}}\n"
            "  WindowInsetsStateController\n"
            "    InsetsState\n"
            "      mDisplayFrame=Rect(0, 0 - 780, 1600)\n"
            "        InsetsSource id=3 type=ime frame=[0,1120][780,1504] visible=true flags= sideHint=BOTTOM boundingRects=null\n"
            "    Control map:\n"
            "    InsetsSourceProviders:\n"
            "        InsetsSource id=3 type=ime frame=[0,1000][780,1504] visible=false flags= sideHint=BOTTOM boundingRects=null\n"
        )
        return component, input_dump, display_dump

    def test_exact_aosp_system_dump_parser_rejects_ambiguous_stale_or_wrong_display(self):
        component, input_dump, display = self.system_dumps()
        self.assertEqual(metric.system_ime_identity(visual, input_dump), component)
        self.assertEqual(metric.display_ime_frame(visual, display), (0,1120,780,1504))
        for bad in (input_dump.replace("mInputShown=true", "mInputShown=false"),
                    input_dump.replace("mBoundToMethod=true", "mBoundToMethod=false"),
                    input_dump.replace("mVisibleBound=true", "mVisibleBound=false"),
                    input_dump.replace("mCurTokenDisplayId=0", "mCurTokenDisplayId=1"),
                    input_dump.replace(component, "other.ime/.Keyboard"),
                    input_dump + f"mCurId={component} mHaveConnection=false mBoundToMethod=false mVisibleBound=false\n"):
            self.assertIsNone(metric.system_ime_identity(visual, bad))
        for bad in (display.replace("mDisplayId=0", "mDisplayId=1"),
                    display.replace("780, 1600", "781, 1600"),
                    display.replace("visible=true", "visible=false", 1),
                    display.replace("sideHint=BOTTOM", "sideHint=TOP", 1),
                    display.replace(visual.APP_ID, "other.app"),
                    display.replace("    Control map:", "        InsetsSource id=4 type=ime frame=[0,1100][780,1504] visible=true flags= sideHint=BOTTOM boundingRects=null\n    Control map:"),
                    display.replace("    Control map:", "    Not a global state:"),
                    display.replace("frame=[0,1120][780,1504]", "frame=[0,1120][780,1504] visibleFrame=[0,1100][780,1600]"),
                    display + "  Display: mDisplayId=2\n"):
            self.assertIsNone(metric.display_ime_frame(visual, bad))
        self.assertEqual(metric.display_ime_frame(visual, display.replace("frame=[0,1120][780,1504]",
                         "frame=[0,1120][780,1504] visibleFrame=[0,1140][780,1490]")), (0,1120,780,1504))

    def test_system_fallback_brackets_unchanged_frame_and_app_snapshot_without_readback_leak(self):
        from unittest.mock import MagicMock
        shots = MagicMock()
        xml = "<hierarchy>" + row(metric.PROMPT, 900, **{"class": "android.widget.EditText"}) + row("Senden", 950, clickable="true") + "</hierarchy>"
        component, input_dump, display = self.system_dumps()
        png = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 780, 1600)
        with patch.object(metric, "same_device"), patch.object(visual, "stable_ime_visibility", return_value=True), \
             patch.object(visual, "ui_xml", return_value=xml) as snap, \
             patch.object(visual, "shell", side_effect=[input_dump, display, input_dump, display]) as shell, \
             patch.object(visual, "adb", return_value=png):
            proof = metric.capture_keyboard(visual, guard, shots)
        self.assertEqual(proof["imeSource"], "aosp-window-insets")
        self.assertEqual(proof["imeBounds"], [0,1120,780,1504])
        self.assertEqual(snap.call_count, 3)
        self.assertEqual([x.args for x in shell.call_args_list], [
            ("dumpsys", "input_method"), ("dumpsys", "window", "displays"),
            ("dumpsys", "input_method"), ("dumpsys", "window", "displays")
        ])
        shots.__truediv__.assert_called_once_with("native-mira-keyboard.png")
        # A changed frame or proven XML overlap must never be accepted.
        rejected = MagicMock()
        with patch.object(metric, "same_device"), patch.object(visual, "stable_ime_visibility", return_value=True), \
             patch.object(visual, "ui_xml", return_value=xml), \
             patch.object(visual, "shell", side_effect=[input_dump, display, input_dump,
                 display.replace("frame=[0,1120][780,1504]", "frame=[0,1110][780,1504]")]), \
             patch.object(visual, "adb", return_value=png), self.assertRaises(RuntimeError):
            metric.capture_keyboard(visual, guard, rejected)
        rejected.__truediv__.assert_not_called()
        with patch.object(metric, "same_device"), patch.object(visual, "stable_ime_visibility", return_value=True), \
             patch.object(visual, "ui_xml", return_value=self.keyboard_xml(send_top=1110)), \
             patch.object(metric, "system_ime_snapshot") as fallback, patch.object(visual, "adb") as adb, self.assertRaises(RuntimeError):
            metric.capture_keyboard(visual, guard, rejected)
        fallback.assert_not_called()
        adb.assert_not_called()

    def test_missing_serialization_is_not_invalid_or_foreign_state(self):
        component, input_dump, display = self.system_dumps()
        self.assertEqual(metric.checked_system_identity(visual, input_dump), component)
        self.assertEqual(metric.checked_display_frame(visual, display), (0,1120,780,1504))
        self.assertIsNone(metric.checked_system_identity(visual, "Current Input Method Manager state:\n  mInputShown=true\n"))
        self.assertIsNone(metric.checked_display_frame(visual, display.replace(
            "        InsetsSource id=3 type=ime frame=[0,1120][780,1504] visible=true flags= sideHint=BOTTOM boundingRects=null\n", "")))
        for bad in (input_dump.replace("mInputShown=true", "mInputShown=false"),
                    input_dump.replace("mBoundToMethod=true", "mBoundToMethod=false"),
                    input_dump.replace(component, "other.ime/.Keyboard"),
                    input_dump.replace("mCurTokenDisplayId=0", "mCurTokenDisplayId=1")):
            with self.assertRaises(RuntimeError):
                metric.checked_system_identity(visual, bad)
        for bad in (display.replace("mDisplayId=0", "mDisplayId=1"),
                    display.replace("mDisplayFrame=Rect(0, 0 - 780, 1600)", "mDisplayFrame=Rect(0, 0 - 780, 1500)"),
                    display.replace(visual.APP_ID, "other.app"),
                    display.replace("visible=true", "visible=false", 1)):
            with self.assertRaises(RuntimeError):
                metric.checked_display_frame(visual, bad)

    def test_unavailable_keyboard_is_human_review_only_no_actual_overlap_ignored(self):
        from unittest.mock import MagicMock
        shots = MagicMock()
        xml = "<hierarchy>" + row(metric.PROMPT, 900, **{"class": "android.widget.EditText"}) + row("Senden", 950, clickable="true") + "</hierarchy>"
        component, _, _ = self.system_dumps()
        png = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 780, 1600)
        with patch.object(metric, "same_device"), patch.object(visual, "stable_ime_visibility", return_value=True), \
             patch.object(visual, "ui_xml", return_value=xml), \
             patch.object(metric, "system_ime_snapshot", return_value=(component, None)), \
             patch.object(visual, "adb", return_value=png), redirect_stdout(io.StringIO()):
            proof = metric.capture_keyboard(visual, guard, shots)
        self.assertTrue(metric.valid_keyboard_observation(visual, proof))
        self.assertFalse(metric.valid_keyboard_geometry(visual, proof))
        self.assertEqual(proof["imeSource"], "unavailable")
        self.assertIsNone(proof["imeBounds"])
        shots.__truediv__.assert_called_once_with("native-mira-keyboard.png")
        # A known system frame can still establish obstruction even with no
        # verified IME identity; this must not degrade to unavailable.
        for partial in ((None, (0,900,780,1504)), (component, (0,900,780,1504))):
            with patch.object(metric, "same_device"), patch.object(visual, "stable_ime_visibility", return_value=True), \
                 patch.object(visual, "ui_xml", return_value=xml), patch.object(metric, "system_ime_snapshot", return_value=partial), \
                 patch.object(visual, "adb") as adb, self.assertRaises(RuntimeError):
                metric.capture_keyboard(visual, guard, shots)
            adb.assert_not_called()
        # A partial visible IME key overlapping the composer is positive
        # obstruction evidence even though the full root is absent.
        obstruction = xml.replace("</hierarchy>", row("key", 905, package=metric.IME_PACKAGE) + "</hierarchy>")
        with patch.object(metric, "same_device"), patch.object(visual, "stable_ime_visibility", return_value=True), \
             patch.object(visual, "ui_xml", return_value=obstruction), patch.object(metric, "system_ime_snapshot") as fallback, \
             patch.object(visual, "adb") as adb, self.assertRaises(RuntimeError):
            metric.capture_keyboard(visual, guard, shots)
        fallback.assert_not_called()
        adb.assert_not_called()
        # Missing state that changes across capture is not eligible.
        with patch.object(metric, "same_device"), patch.object(visual, "stable_ime_visibility", return_value=True), \
             patch.object(visual, "ui_xml", return_value=xml), \
             patch.object(metric, "system_ime_snapshot", side_effect=[(component, None), (component, (0,1120,780,1504))]), \
             patch.object(visual, "adb", return_value=png), self.assertRaises(RuntimeError):
            metric.capture_keyboard(visual, guard, MagicMock())

    def test_measured_keyboard_dismissal_refuses_a_remaining_gap(self):
        keyboard = metric.keyboard_geometry(visual, guard, self.keyboard_xml())
        item = {"baselineComposer": [0,1300,600,1336],
                "restoredDraftComposer": [0,1300,600,1336], "clearedComposer": [0,1300,600,1336]}
        self.assertTrue(metric.valid_dismissal(visual, keyboard, item))
        for bad in ({**item, "restoredDraftComposer": [0,900,600,936]},
                    {**item, "clearedComposer": [0,1000,600,1036]},
                    {**item, "baselineComposer": [0,900,600,936]}):
            self.assertFalse(metric.valid_dismissal(visual, keyboard, bad))

    def test_actual_capture_flow_has_exact_typed_readback_and_one_send(self):
        class Mem:
            def __init__(self, value=None): self.value = value
            def read_text(self): return json.dumps(self.value)
            def write_text(self, text): self.value = json.loads(text)
            def write_bytes(self, data): self.value = data
        class Shots(dict):
            def __truediv__(self, name): return self.setdefault(name, Mem())
        def xml(*parts): return "<hierarchy>" + "".join(parts) + "</hierarchy>"
        baseline = {"package": visual.APP_ID, "actualEmulator": visual.SERIAL, "offline": True,
                    "syntheticFixture": True, "logicalDisplay": [390, 800], "pixelDisplay": list(visual.PIXELS),
                    "observed": ["open Spotlight", "2+2 = 4", "native clipboard confirmation", "open Training"],
                    "parityClaim": False}
        files = Shots({"native-actions.json": Mem(baseline)})
        png = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 780, 1600)
        dock = xml(row("Mira", 1200, clickable="true"))
        blank = xml(row(metric.FIELD, 1300, **{"class": "android.widget.EditText"}))
        typed = xml(row(metric.PROMPT, 900, **{"class": "android.widget.EditText"}))
        restored = xml(row(metric.PROMPT, 1300, **{"class": "android.widget.EditText"}))
        ready = xml(row(metric.PROMPT, 1300, **{"class": "android.widget.EditText"}),
                    row("Senden", 1350, clickable="true"))
        result = xml(*self.values())
        copy_ready = xml(*self.values(), row("Antwort kopieren", 800, clickable="true"))
        copied = xml(*self.values(), row("Kopiert", 850))
        for still_shown in (True, False):
            with patch.object(guard, "consume_news_preflight"), patch.object(metric, "same_device"), \
                 patch.object(visual, "ui_xml", side_effect=[dock, blank, blank, typed, self.keyboard_xml(), restored, restored, ready, blank, blank, result, result, copy_ready, copied]), \
                 patch.object(visual, "shell") as shell, \
                 patch.object(visual, "stable_ime_visibility", side_effect=[False, True, True, False, False, False] if still_shown else [False, True, False, False, False]) as ime, \
                 patch.object(visual, "adb", return_value=png), patch.object(metric.time, "sleep"):
                metric.capture_metric(visual, files, guard, object())
            expected = [("input", "tap", "300", "1218"), ("input", "tap", "300", "1318"),
                        ("input", "text", "1RM%s100%skg%sx%s5")]
            if still_shown:
                expected.append(("input", "keyevent", "4"))
                self.assertEqual(ime.call_args_list[3].kwargs, {"expected": False})
            expected.append(("input", "tap", "300", "1368"))
            expected.append(("input", "tap", "300", "818"))
            self.assertEqual([x.args for x in shell.call_args_list], expected)
        proof = files["native-mira-metric-actions.json"].value
        self.assertTrue(metric.valid_keyboard_geometry(visual, proof["keyboard"]))
        self.assertTrue(metric.valid_dismissal(visual, proof["keyboard"], proof["dismissal"]))
        self.assertEqual(proof["metric"], metric.METRIC)
        # Both serialization sources missing: genuine typed/own-app readback,
        # screenshot and stable IME state still allow the independent local card
        # test after hide; no automated keyboard geometry acceptance is written.
        no_root = xml(row(metric.PROMPT, 900, **{"class": "android.widget.EditText"}),
                      row("Senden", 950, clickable="true"))
        with patch.object(guard, "consume_news_preflight"), patch.object(metric, "same_device"), \
             patch.object(visual, "ui_xml", side_effect=[dock, blank, blank, typed, no_root, no_root, no_root,
                 restored, restored, ready, blank, blank, result, result, copy_ready, copied]), \
             patch.object(visual, "shell") as shell, \
             patch.object(metric, "system_ime_snapshot", return_value=(metric.IME_PACKAGE + "/.LatinIME", None)), \
             patch.object(visual, "stable_ime_visibility", side_effect=[False, True, True, True, True, False, False, False]), \
             patch.object(visual, "adb", return_value=png), patch.object(metric.time, "sleep"), redirect_stdout(io.StringIO()):
            metric.capture_metric(visual, files, guard, object())
        proof = files["native-mira-metric-actions.json"].value
        self.assertEqual(shell.call_args_list[-2].args, ("input", "tap", "300", "1368"))
        self.assertEqual(shell.call_args_list[-1].args, ("input", "tap", "300", "818"))
        self.assertTrue(proof["nativeAnswerCopyConfirmed"])
        self.assertFalse(proof["keyboardGeometryVerified"])
        self.assertEqual(proof["keyboardGeometryStatus"], "unavailable")
        self.assertEqual(proof["metric"], metric.METRIC)
        self.assertTrue(metric.valid_dismissal(visual, proof["keyboard"], proof["dismissal"]))
        # Loss of draft after genuine keyboard hide cannot issue a send.
        with patch.object(guard, "consume_news_preflight"), patch.object(metric, "same_device"), \
             patch.object(visual, "ui_xml", side_effect=[dock, blank, blank, typed, self.keyboard_xml()] + [blank] * 8), \
             patch.object(visual, "shell") as shell, patch.object(visual, "adb", return_value=png), \
             patch.object(visual, "stable_ime_visibility", side_effect=[False, True, True, False]), \
             patch.object(metric.time, "sleep"), patch.object(metric, "diagnostic_metric"), \
             self.assertRaisesRegex(RuntimeError, "draft not observed after keyboard check"):
            metric.capture_metric(visual, files, guard, object())
        self.assertEqual(shell.call_args_list[-1].args, ("input", "keyevent", "4"))
        self.assertEqual(shell.call_count, 4)
        # Real keyboard hidden but composer remains raised: no send.
        files.pop("native-mira-metric-actions.json", None)
        files.pop("native-mira-metric.png", None)
        with patch.object(guard, "consume_news_preflight"), patch.object(metric, "same_device"), \
             patch.object(visual, "ui_xml", side_effect=[dock, blank, blank, typed, self.keyboard_xml(), typed, typed]), \
             patch.object(visual, "shell") as shell, patch.object(visual, "adb", return_value=png), \
             patch.object(visual, "stable_ime_visibility", side_effect=[False, True, True, False, False]), \
             patch.object(metric, "diagnostic_metric"), self.assertRaisesRegex(RuntimeError, "did not return"):
            metric.capture_metric(visual, files, guard, object())
        self.assertEqual(shell.call_count, 4)
        # Mismatched dismissal records exact partial diagnostic before
        # failing, with no acceptance artifact or raw XML.
        partial = files["diagnostic-mira-dismissal-observation.json"].value
        self.assertEqual(partial, {
            "syntheticFixture": True, "actualEmulator": visual.SERIAL, "offline": True,
            "logicalDisplay": [390, 800], "diagnosticOnly": True, "parityClaim": False,
            "baselineComposer": [0,1300,600,1336], "restoredDraftComposer": [0,900,600,936],
            "deltaBottomPixels": -400,
        })
        self.assertEqual(files["native-mira-keyboard-baseline.png"].value, png)
        self.assertNotIn("native-mira-metric-actions.json", files)
        self.assertNotIn("native-mira-metric.png", files)
        # Unknown IME visibility is a hard stop, not guessed interaction.
        with patch.object(guard, "consume_news_preflight"), patch.object(metric, "same_device"), \
             patch.object(visual, "ui_xml", side_effect=[dock, blank, blank, typed]), \
             patch.object(visual, "shell") as shell, patch.object(visual, "adb", return_value=png), \
             patch.object(visual, "stable_ime_visibility", side_effect=[False, RuntimeError("unknown IME")]), \
             patch.object(metric, "diagnostic_metric"), self.assertRaisesRegex(RuntimeError, "unknown IME"):
            metric.capture_metric(visual, files, guard, object())
        self.assertEqual(shell.call_count, 3)
        # Incorrect text readback cannot send even if the UI has a Send control.
        wrong = xml(row("1RM 100 kg x 50", 900, **{"class": "android.widget.EditText"}),
                    row("Senden", 950, clickable="true"))
        with patch.object(guard, "consume_news_preflight"), patch.object(metric, "same_device"), \
             patch.object(visual, "ui_xml", side_effect=[dock, blank, blank] + [wrong] * 8), \
             patch.object(visual, "shell") as shell, patch.object(visual, "adb", return_value=png), patch.object(metric.time, "sleep"), \
             patch.object(visual, "stable_ime_visibility", return_value=False), \
             patch.object(metric, "diagnostic_metric"), self.assertRaises(RuntimeError):
            metric.capture_metric(visual, files, guard, object())
        self.assertEqual(shell.call_count, 3)

    def test_provider_count_badge_and_exact_value_are_mandatory(self):
        class Mem:
            def __init__(self, data): self.data = data
            def is_file(self): return True
            def read_bytes(self): return self.data
            def read_text(self): return self.data.decode()
            def write_text(self, text): self.data = text.encode()
        class Shots(dict):
            def __truediv__(self, name): return self.setdefault(name, Mem(b""))
        png = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 780, 1600)
        files = Shots()
        evidence = {"typedCommand": metric.PROMPT, "observed": metric.OBSERVED,
                    "metric": metric.METRIC, "syntheticFixture": True, "parityClaim": False}
        native = {**evidence, "actualEmulator": visual.SERIAL, "offline": True,
                  "logicalDisplay": [390, 800], "localBadge": metric.BADGE,
                  "nativeAnswerCopyConfirmed": True,
                  "keyboard": metric.keyboard_geometry(visual, guard, self.keyboard_xml()),
                  "keyboardGeometryVerified": True, "keyboardGeometryStatus": "verified",
                  "dismissal": {"baselineComposer": [0,1300,600,1336], "restoredDraftComposer": [0,1300,600,1336], "clearedComposer": [0,1300,600,1336]}}
        web = {**evidence, "realAccount": False, "providerRequests": 0, "logicalViewport": [390, 800]}
        files["native-mira-keyboard-baseline.png"] = Mem(png)
        files["native-mira-keyboard.png"] = Mem(png)
        files["native-mira-keyboard-dismissed.png"] = Mem(png)
        files["native-mira-answer-copy.png"] = Mem(png)
        for side in ("native", "web"):
            files[f"{side}-mira-metric.png"] = Mem(png)
            files[f"{side}-mira-metric-actions.json"] = Mem(json.dumps(native if side == "native" else web).encode())
        diagnostic = {"syntheticFixture": True, "actualEmulator": visual.SERIAL, "offline": True,
                      "logicalDisplay": [390, 800], "diagnosticOnly": True, "parityClaim": False,
                      "baselineComposer": [0,1300,600,1336], "restoredDraftComposer": [0,1300,600,1336],
                      "deltaBottomPixels": 0}
        files["diagnostic-mira-dismissal-observation.json"] = Mem(json.dumps(diagnostic).encode())
        metric.compare_metric(visual, files)
        self.assertFalse(json.loads(files["mira-metric-comparison.json"].read_text())["parityClaim"])
        files["diagnostic-mira-dismissal-observation.json"].data = json.dumps({**diagnostic, "deltaBottomPixels": 32}).encode()
        with self.assertRaises(RuntimeError):
            metric.compare_metric(visual, files)
        files["diagnostic-mira-dismissal-observation.json"].data = json.dumps(diagnostic).encode()
        for bad in [{**web, "providerRequests": 1}, {**web, "providerRequests": False},
                    {**web, "metric": {**metric.METRIC, "value": "100 kg"}}]:
            files["web-mira-metric-actions.json"].data = json.dumps(bad).encode()
            with self.assertRaises(RuntimeError):
                metric.compare_metric(visual, files)
        files["web-mira-metric-actions.json"].data = json.dumps(web).encode()
        for bad in ({**native, "localBadge": ""}, {**native, "keyboard": None},
                    {**native, "nativeAnswerCopyConfirmed": False},
                    {**native, "keyboardGeometryVerified": False},
                    {**native, "keyboardGeometryStatus": "unavailable"},
                    {**native, "keyboard": {**native["keyboard"], "sendBounds": [0,1110,600,1200]}}):
            files["native-mira-metric-actions.json"].data = json.dumps(bad).encode()
            with self.assertRaises(RuntimeError):
                metric.compare_metric(visual, files)
        unverified = {**native, "keyboardGeometryVerified": False, "keyboardGeometryStatus": "unavailable",
                      "keyboard": {**native["keyboard"], "imePackage": None, "imeSource": "unavailable", "imeBounds": None}}
        files["native-mira-metric-actions.json"].data = json.dumps(unverified).encode()
        with redirect_stdout(io.StringIO()) as log:
            metric.compare_metric(visual, files)
        comparison = json.loads(files["mira-metric-comparison.json"].read_text())
        self.assertFalse(comparison["keyboardGeometryVerified"])
        self.assertEqual(comparison["keyboardGeometryStatus"], "unavailable")
        self.assertIn("keyboard geometry: unavailable", log.getvalue())
        self.assertFalse(comparison["parityClaim"])

    def test_read_phase_requires_exact_badge_metric_and_unique_real_controls(self):
        def state(phase, control, rows=None):
            data = self.values() if rows is None else rows
            if phase:
                data = data + [row(metric.READ_PHASES[phase], 1000)]
            data = data + [row(control, 1060, clickable="true", enabled="true")]
            return "<hierarchy>" + "".join(data) + "</hierarchy>"
        for phase, control in (("starting", metric.STOP), ("speaking", metric.STOP),
                                ("stopped", metric.READ), ("error", metric.READ)):
            with patch.object(visual, "ui_xml", return_value=state(phase, control)):
                self.assertEqual(metric.read_state(visual, guard, metric.METRIC)[0], phase)
        for xml in (state("speaking", metric.READ), state("speaking", metric.STOP, self.values()[1:]),
                    state("speaking", metric.STOP, self.values() + [row("Foreign", package="not.alo")]),
                    state("speaking", metric.STOP, self.values() + [row(metric.READ_PHASES["starting"])])):
            with patch.object(visual, "ui_xml", return_value=xml), self.assertRaises(RuntimeError):
                metric.read_state(visual, guard, metric.METRIC)

    def test_read_opt_in_requires_metric_and_preserves_ordinary_preflight(self):
        for args in (["capture", "apk", "shots", "--include-mira-read-aloud"],
                     ["verify", "apk", "tools", "--include-mira-metric", "--include-mira-read-aloud"],
                     ["compare", "shots", "--include-news", "--include-mira-read-aloud"]):
            with patch.object(sys, "argv", ["visual", *args]), redirect_stderr(io.StringIO()), \
                 patch.object(visual, "capture") as capture, self.assertRaises(SystemExit):
                visual.main()
            capture.assert_not_called()
        helper, news = Mock(), Mock()
        permit = object()
        news.preflight_news.return_value = permit
        with patch.object(sys, "argv", ["visual", "capture", "apk", "shots", "--include-mira-metric", "--include-mira-read-aloud"]), \
             patch.dict(sys.modules, {visual.__name__: visual}), patch.object(visual, "capture"), \
             patch.object(visual, "load_metric_helper", return_value=helper), \
             patch.object(visual, "load_news_helper", return_value=news):
            visual.main()
        helper.capture_metric.assert_called_once_with(visual, Path("shots"), news, permit, include_read_aloud=True)
        helper.reset_mock()
        with patch.object(sys, "argv", ["visual", "compare", "shots", "--include-mira-metric", "--include-mira-read-aloud"]), \
             patch.dict(sys.modules, {visual.__name__: visual}), patch.object(visual, "compare"), \
             patch.object(visual, "load_metric_helper", return_value=helper):
            visual.main()
        self.assertEqual([call[0] for call in helper.method_calls], ["compare_metric", "compare_read_aloud"])

    def test_read_aloud_never_stops_before_actual_speaking_phase(self):
        png, screenshot, receipt = b"image", Mock(), Mock()
        class Shots(dict):
            def __truediv__(self, path): return self[path]
        shots = Shots({"native-mira-read-aloud.png": screenshot, "native-mira-read-aloud-actions.json": receipt})
        start, stop = (100, 100), (100, 200)
        for states, expected, taps in [
            ([("idle", start), ("starting", stop), ("error", start), ("error", start)], "engine-error", [start]),
            ([("idle", start), ("starting", stop), ("speaking", stop), ("stopping", None),
              ("stopped", start), ("stopped", start)], "native-start-stop-confirmed", [start, stop]),
            ([("idle", start)] + [("starting", stop)] * (metric.READ_START_ATTEMPTS + 1), "start-not-observed", [start]),
        ]:
            with patch.object(metric, "same_device"), patch.object(metric, "read_state", side_effect=states), \
                 patch.object(metric.time, "sleep"), patch.object(visual, "stable_ime_visibility", return_value=False), \
                 patch.object(visual, "shell") as shell, patch.object(visual, "adb", return_value=png), \
                 patch.object(visual, "png_size", return_value=visual.PIXELS):
                metric.capture_read_aloud(visual, shots, guard, metric.METRIC)
            self.assertEqual([call.args for call in shell.call_args_list],
                             [("input", "tap", *map(str, point)) for point in taps])
            proof = json.loads(receipt.write_text.call_args.args[0])
            self.assertEqual(proof["status"], expected)
            self.assertFalse(proof["audiblePlaybackVerified"])
            self.assertEqual(proof["stopClicked"], len(taps) == 2)

    def test_read_aloud_comparison_rejects_fake_native_success(self):
        class Shots(dict):
            def __truediv__(self, path): return self[path]
        receipt = Mock()
        shot = Mock()
        shot.is_file.return_value = True
        shots = Shots({"native-mira-read-aloud.png": shot, "native-mira-read-aloud-actions.json": receipt})
        proof = {"syntheticFixture": True, "actualEmulator": visual.SERIAL, "offline": True,
                 "typedCommand": metric.PROMPT, "readClicked": True, "stopClicked": True,
                 "observedPhases": ["starting", "speaking", "stopped"], "finalPhase": "stopped",
                 "status": "native-start-stop-confirmed", "audiblePlaybackVerified": False, "parityClaim": False}
        with patch.object(visual, "png_size", return_value=visual.PIXELS):
            receipt.read_text.return_value = json.dumps(proof)
            metric.compare_read_aloud(visual, shots)
            for bad in ({"observedPhases": ["starting", "stopped"]},
                        {"observedPhases": ["stopped", "speaking"]},
                        {"stopClicked": False}, {"audiblePlaybackVerified": True}, {"offline": False},
                        {"finalPhase": "speaking"}):
                receipt.read_text.return_value = json.dumps({**proof, **bad})
                with self.assertRaises(RuntimeError):
                    metric.compare_read_aloud(visual, shots)

    def test_unissued_capability_rejects_before_any_device_access(self):
        with patch.object(visual, "wait_boot") as boot, self.assertRaises(RuntimeError):
            metric.capture_metric(visual, Path("unused"), guard, object())
        boot.assert_not_called()

if __name__ == "__main__":
    unittest.main()
