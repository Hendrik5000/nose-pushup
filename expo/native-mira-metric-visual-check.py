"""Pure metric capture guard checks. No emulator, real account, or network."""
from contextlib import redirect_stderr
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
        self.assertEqual(actual, {"imePackage": metric.IME_PACKAGE, "imeBounds": [0,1120,780,1504],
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
        blank = xml(row(metric.FIELD, 900, **{"class": "android.widget.EditText"}))
        typed = xml(row(metric.PROMPT, 900, **{"class": "android.widget.EditText"}))
        ready = xml(row(metric.PROMPT, 900, **{"class": "android.widget.EditText"}),
                    row("Senden", 950, clickable="true"))
        result = xml(*self.values())
        for still_shown in (True, False):
            with patch.object(guard, "consume_news_preflight"), patch.object(metric, "same_device"), \
                 patch.object(visual, "ui_xml", side_effect=[dock, blank, typed, self.keyboard_xml(), typed, ready, blank, blank, result, result]), \
                 patch.object(visual, "shell") as shell, \
                 patch.object(visual, "stable_ime_visibility", side_effect=[True, True, False, False] if still_shown else [True, False, False]) as ime, \
                 patch.object(visual, "adb", return_value=png), patch.object(metric.time, "sleep"):
                metric.capture_metric(visual, files, guard, object())
            expected = [("input", "tap", "300", "1218"), ("input", "tap", "300", "918"),
                        ("input", "text", "1RM%s100%skg%sx%s5")]
            if still_shown:
                expected.append(("input", "keyevent", "4"))
                self.assertEqual(ime.call_args_list[2].kwargs, {"expected": False})
            expected.append(("input", "tap", "300", "968"))
            self.assertEqual([x.args for x in shell.call_args_list], expected)
        self.assertTrue(metric.valid_keyboard_geometry(visual, files["native-mira-metric-actions.json"].value["keyboard"]))
        self.assertEqual(files["native-mira-metric-actions.json"].value["metric"], metric.METRIC)
        # Loss of draft after genuine keyboard hide cannot issue a send.
        with patch.object(guard, "consume_news_preflight"), patch.object(metric, "same_device"), \
             patch.object(visual, "ui_xml", side_effect=[dock, blank, typed, self.keyboard_xml()] + [blank] * 8), \
             patch.object(visual, "shell") as shell, patch.object(visual, "adb", return_value=png), \
             patch.object(visual, "stable_ime_visibility", side_effect=[True, True, False]), \
             patch.object(metric.time, "sleep"), patch.object(metric, "diagnostic_metric"), \
             self.assertRaisesRegex(RuntimeError, "draft not observed after keyboard check"):
            metric.capture_metric(visual, files, guard, object())
        self.assertEqual(shell.call_args_list[-1].args, ("input", "keyevent", "4"))
        self.assertEqual(shell.call_count, 4)
        # Unknown IME visibility is a hard stop, not guessed interaction.
        with patch.object(guard, "consume_news_preflight"), patch.object(metric, "same_device"), \
             patch.object(visual, "ui_xml", side_effect=[dock, blank, typed]), \
             patch.object(visual, "shell") as shell, \
             patch.object(visual, "stable_ime_visibility", side_effect=RuntimeError("unknown IME")), \
             patch.object(metric, "diagnostic_metric"), self.assertRaisesRegex(RuntimeError, "unknown IME"):
            metric.capture_metric(visual, files, guard, object())
        self.assertEqual(shell.call_count, 3)
        # Incorrect text readback cannot send even if the UI has a Send control.
        wrong = xml(row("1RM 100 kg x 50", 900, **{"class": "android.widget.EditText"}),
                    row("Senden", 950, clickable="true"))
        with patch.object(guard, "consume_news_preflight"), patch.object(metric, "same_device"), \
             patch.object(visual, "ui_xml", side_effect=[dock, blank] + [wrong] * 8), \
             patch.object(visual, "shell") as shell, patch.object(metric.time, "sleep"), \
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
                  "keyboard": metric.keyboard_geometry(visual, guard, self.keyboard_xml())}
        web = {**evidence, "realAccount": False, "providerRequests": 0, "logicalViewport": [390, 800]}
        files["native-mira-keyboard.png"] = Mem(png)
        for side in ("native", "web"):
            files[f"{side}-mira-metric.png"] = Mem(png)
            files[f"{side}-mira-metric-actions.json"] = Mem(json.dumps(native if side == "native" else web).encode())
        metric.compare_metric(visual, files)
        self.assertFalse(json.loads(files["mira-metric-comparison.json"].read_text())["parityClaim"])
        for bad in [{**web, "providerRequests": 1}, {**web, "providerRequests": False},
                    {**web, "metric": {**metric.METRIC, "value": "100 kg"}}]:
            files["web-mira-metric-actions.json"].data = json.dumps(bad).encode()
            with self.assertRaises(RuntimeError):
                metric.compare_metric(visual, files)
        files["web-mira-metric-actions.json"].data = json.dumps(web).encode()
        for bad in ({**native, "localBadge": ""}, {**native, "keyboard": None},
                    {**native, "keyboard": {**native["keyboard"], "sendBounds": [0,1110,600,1200]}}):
            files["native-mira-metric-actions.json"].data = json.dumps(bad).encode()
            with self.assertRaises(RuntimeError):
                metric.compare_metric(visual, files)

    def test_unissued_capability_rejects_before_any_device_access(self):
        with patch.object(visual, "wait_boot") as boot, self.assertRaises(RuntimeError):
            metric.capture_metric(visual, Path("unused"), guard, object())
        boot.assert_not_called()

if __name__ == "__main__":
    unittest.main()
