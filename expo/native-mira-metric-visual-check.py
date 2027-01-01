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
        with patch.object(guard, "consume_news_preflight"), patch.object(metric, "same_device"), \
             patch.object(visual, "ui_xml", side_effect=[dock, blank, typed, ready, blank, blank, result, result]), \
             patch.object(visual, "shell") as shell, patch.object(visual, "stable_ime_visibility", return_value=False), \
             patch.object(visual, "adb", return_value=png), patch.object(metric.time, "sleep"):
            metric.capture_metric(visual, files, guard, object())
        self.assertEqual([x.args for x in shell.call_args_list], [
            ("input", "tap", "300", "1218"), ("input", "tap", "300", "918"),
            ("input", "text", "1RM%s100%skg%sx%s5"), ("input", "tap", "300", "968")
        ])
        self.assertEqual(files["native-mira-metric-actions.json"].value["metric"], metric.METRIC)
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
                  "logicalDisplay": [390, 800], "localBadge": metric.BADGE}
        web = {**evidence, "realAccount": False, "providerRequests": 0, "logicalViewport": [390, 800]}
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
        files["native-mira-metric-actions.json"].data = json.dumps({**native, "localBadge": ""}).encode()
        with self.assertRaises(RuntimeError):
            metric.compare_metric(visual, files)

    def test_unissued_capability_rejects_before_any_device_access(self):
        with patch.object(visual, "wait_boot") as boot, self.assertRaises(RuntimeError):
            metric.capture_metric(visual, Path("unused"), guard, object())
        boot.assert_not_called()

if __name__ == "__main__":
    unittest.main()
