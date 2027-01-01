"""Pure News screenshot helper tests; no Android, network, or filesystem writes."""
from contextlib import redirect_stdout
import io
import importlib.util
import json
import struct
from pathlib import Path
import unittest
from unittest.mock import patch

def load_helper(name, filename):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

visual = load_helper("native_visual_smoke", "native-visual-smoke.py")
news = load_helper("native_news_visual", "native-news-visual.py")


def row(label, top, bottom, package=visual.APP_ID, **extra):
    attrs = {"text": label, "package": package, "bounds": f"[0,{top}][600,{bottom}]", **extra}
    # ET escapes even synthetic characters correctly.
    return visual.ET.tostring(visual.ET.Element("node", attrs), encoding="unicode")


def hierarchy(*rows):
    return "<hierarchy>" + "".join(rows) + "</hierarchy>"


class NewsGuardTests(unittest.TestCase):
    def test_active_title_range_are_observed(self):
        xml = hierarchy(
            row("Jetzt aktiv · 27. Dezember – 1. Januar", 100, 120),
            row("Silvester 2027", 125, 165),
            row("Ostern 2027", 300, 330),
        )
        self.assertEqual(news.active_event(news.app_visible(visual, xml)),
                         {"title": "Silvester 2027", "range": "27. Dezember – 1. Januar"})
        self.assertIsNone(news.active_event(news.app_visible(visual, hierarchy(
            row("Jetzt aktiv · 27. Dezember – 1. Januar", 100, 120),
            row("Unbekannt 2027", 125, 165),
        ))))

    def test_inactive_only_exact_status(self):
        self.assertEqual(news.active_event(news.app_visible(visual, hierarchy(
            row(news.NO_EVENT, 100, 130)
        ))), {"title": None, "range": None})
        self.assertIsNone(news.active_event(news.app_visible(visual, hierarchy(
            row(news.NO_EVENT + "?", 100, 130)
        ))))

    def test_first_expanded_calendar_event_and_date(self):
        xml = hierarchy(
            row("Silvester 2027", 100, 130),
            row("Event-Kalender", 200, 220, **{"clickable": "true"}),
            row("Valentinswoche 2027", 250, 280),
            row("8. Februar – 14. Februar", 290, 310),
            row("Ostern 2027", 400, 440),
            row("21. März – 29. März", 450, 470),
        )
        self.assertEqual(news.first_calendar_event(news.app_visible(visual, xml)),
                         {"title": "Valentinswoche 2027", "range": "8. Februar – 14. Februar"})

    def test_missing_first_event_date_cannot_use_second_range(self):
        xml = hierarchy(
            row("Event-Kalender", 100, 120, **{"clickable": "true"}),
            row("Valentinswoche 2027", 130, 170),
            row("Ostern 2027", 180, 210),
            row("21. März – 29. März", 230, 250),
        )
        self.assertIsNone(news.first_calendar_event(news.app_visible(visual, xml)))

    def calendar_xml(self, header_top=1000, expanded=None, content=False, duplicate=False,
                     clickable=True, package=visual.APP_ID, distant=False):
        attrs = {"clickable": str(clickable).lower(), "enabled": "true"}
        if expanded is not None:
            attrs["expanded"] = str(expanded).lower()
        nodes = [
            row("", 100, 1450, **{"scrollable": "true", "class": "android.widget.ScrollView"}),
            row("Event-Kalender", header_top, header_top + 96, package, **attrs),
        ]
        if duplicate:
            nodes.append(row("Event-Kalender", header_top - 100, header_top - 40, **attrs))
        if content:
            top = header_top + (220 if distant else 106)
            nodes.extend([row("Valentinswoche 2027", top, top + 36),
                          row("8. Februar – 14. Februar", top + 40, top + 80)])
        return hierarchy(*nodes)

    def test_exact_calendar_button_and_real_adjacent_row_without_expanded_flag(self):
        collapsed = self.calendar_xml()
        expanded = self.calendar_xml(content=True)
        with patch.object(visual, "ui_xml", side_effect=[collapsed, collapsed, expanded]), \
             patch.object(visual, "shell") as shell, patch.object(news.time, "sleep"):
            self.assertEqual(news.open_calendar_first_event(visual),
                             {"title": "Valentinswoche 2027", "range": "8. Februar – 14. Februar"})
        shell.assert_called_once_with("input", "tap", "300", "1048")

    def test_calendar_repositions_before_tap_only_and_requires_header_readback(self):
        low = self.calendar_xml(header_top=1220)
        higher = self.calendar_xml(header_top=1050)
        expanded = self.calendar_xml(header_top=1050, expanded=True, content=True)
        with patch.object(visual, "ui_xml", side_effect=[low, low, higher, expanded]), \
             patch.object(visual, "shell") as shell, patch.object(news.time, "sleep"):
            self.assertEqual(news.open_calendar_first_event(visual)["title"], "Valentinswoche 2027")
        self.assertEqual(shell.call_count, 2)
        self.assertEqual(shell.call_args_list[0].args[1], "swipe")
        self.assertEqual(shell.call_args_list[1].args, ("input", "tap", "300", "1098"))

    def test_calendar_refuses_nonclickable_foreign_or_duplicate_and_preopened(self):
        for bad in (self.calendar_xml(clickable=False),
                    self.calendar_xml(duplicate=True),
                    self.calendar_xml(expanded=True),
                    self.calendar_xml(content=True)):
            with self.subTest(bad=bad), patch.object(visual, "ui_xml", return_value=bad), \
                 patch.object(visual, "shell") as shell, patch.object(news.time, "sleep"), \
                 self.assertRaises(RuntimeError):
                news.open_calendar_first_event(visual)
            shell.assert_not_called()
        foreign = self.calendar_xml(package="other")
        self.assertEqual(news.app_visible(visual, foreign)[0:] , [])
        with self.assertRaises(RuntimeError):
            news.calendar_header(visual, news.app_visible(visual, foreign))

    def test_calendar_disappearing_after_reposition_or_tap_fails_without_later_scroll(self):
        low = self.calendar_xml(header_top=1220)
        collapsed = self.calendar_xml()
        missing = hierarchy(row("", 100, 1450, **{"scrollable": "true", "class": "android.widget.ScrollView"}))
        for states, expected_action in (([low, low, missing], "swipe"),
                                        ([collapsed, collapsed, missing], "tap")):
            with patch.object(visual, "ui_xml", side_effect=states), \
                 patch.object(visual, "shell") as shell, patch.object(news.time, "sleep"), \
                 self.assertRaises(RuntimeError):
                news.open_calendar_first_event(visual)
            self.assertEqual(shell.call_count, 1)
            self.assertEqual(shell.call_args.args[1], expected_action)

    def test_calendar_after_tap_requires_row_not_just_expanded_flag_never_scrolls(self):
        collapsed = self.calendar_xml()
        for bad in (self.calendar_xml(expanded=True),
                    self.calendar_xml(expanded=False, content=True),
                    self.calendar_xml(content=True, distant=True),
                    collapsed):
            with self.subTest(bad=bad), patch.object(visual, "ui_xml", side_effect=[collapsed, collapsed] + [bad] * 8), \
                 patch.object(visual, "shell") as shell, patch.object(news.time, "sleep"), \
                 self.assertRaisesRegex(RuntimeError, "immediately after"):
                news.open_calendar_first_event(visual)
            shell.assert_called_once_with("input", "tap", "300", "1048")

    def test_foreign_hidden_or_invalid_bounds_are_never_observed(self):
        xml = hierarchy(
            row(news.NO_EVENT, 100, 130, "other"),
            row(news.NO_EVENT, 140, 180, **{"visible-to-user": "false"}),
            row(news.NO_EVENT, 1550, 1700),
        )
        self.assertEqual(news.app_visible(visual, xml), [])

    def test_scroll_refuses_multiple_or_non_application_scrollviews(self):
        proper = row("", 100, 1500, **{"scrollable": "true", "class": "android.widget.ScrollView"})
        foreign = row("", 100, 1500, "another", **{"scrollable": "true", "class": "android.widget.ScrollView"})
        self.assertEqual(news.scroll_bounds(visual, hierarchy(proper, foreign)), (0, 100, 600, 1500))
        for xml in (hierarchy(proper, proper), hierarchy(foreign)):
            with self.assertRaises(RuntimeError):
                news.scroll_bounds(visual, xml)

    def test_swipe_stays_inside_current_observed_scroll_area(self):
        proper = row("", 100, 1500, **{"scrollable": "true", "class": "android.widget.ScrollView"})
        with patch.object(visual, "ui_xml", side_effect=[
            hierarchy(proper), hierarchy(proper, row("Alo News öffnen", 200, 280))
        ]), patch.object(visual, "shell") as shell, patch.object(news.time, "sleep"):
            self.assertTrue(news.scroll_until(visual, lambda nodes: news.label_present(nodes, "Alo News öffnen")))
        shell.assert_called_once_with("input", "swipe", "300", "1150", "300", "790", "350")

    def test_tap_refuses_unknown_or_duplicate_ui(self):
        for xml in [
            hierarchy(row("Event-Kalender", 100, 150, "other")),
            hierarchy(row("Event-Kalender", 100, 150), row("Event-Kalender", 200, 250)),
        ]:
            with patch.object(visual, "ui_xml", return_value=xml), patch.object(visual, "shell") as shell:
                with self.assertRaises(RuntimeError):
                    news.tap_app_label(visual, "Event-Kalender")
            shell.assert_not_called()

    def library_xml(self, value="", focused=False, clear=False, target=False, field_type="android.widget.EditText",
                    package=visual.APP_ID, label="Apps suchen"):
        nodes = [row(value or "Apps suchen", 1350, 1440, package,
                     **{"class": field_type, "content-desc": label,
                        "focused": "true" if focused else "false"})]
        if clear:
            nodes.append(row("App-Suche zurücksetzen", 1450, 1510))
        if target:
            nodes.append(row("Alo News öffnen", 220, 320, **{"clickable": "true"}))
        return hierarchy(*nodes)

    def test_retained_training_filter_is_cleared_and_visible_news_selected(self):
        dock = hierarchy(row("App-Bibliothek", 1480, 1550, **{"clickable": "true"}))
        training = self.library_xml("Training", clear=True)
        blank = self.library_xml("")
        # Actual diagnostic: target remains visible despite IME hiding the editor.
        news_view = hierarchy(row("Alo News öffnen", 220, 320, **{"clickable": "true"}))
        with patch.object(visual, "ui_xml", side_effect=[
            dock, training, training, blank, news_view, news_view
        ]), patch.object(visual, "expect_label") as expect, \
             patch.object(visual, "shell") as shell, patch.object(news.time, "sleep"):
            news.open_news_from_library(visual)
        self.assertEqual([call.args for call in shell.call_args_list], [
            ("input", "tap", "300", "1515"), ("input", "tap", "300", "1480"),
            ("input", "tap", "300", "270"),
        ])
        expect.assert_called_once_with("App-Bibliothek")

    def test_unfiltered_library_does_not_invent_reset_or_type(self):
        dock = hierarchy(row("App-Bibliothek", 1480, 1550, **{"clickable": "true"}))
        blank = self.library_xml("")
        result = self.library_xml("", target=True)
        with patch.object(visual, "ui_xml", side_effect=[dock, blank, result, result]), \
             patch.object(visual, "expect_label"), patch.object(visual, "shell") as shell:
            news.open_news_from_library(visual)
        self.assertEqual([call.args for call in shell.call_args_list], [
            ("input", "tap", "300", "1515"), ("input", "tap", "300", "270"),
        ])

    def test_wrong_library_field_or_missing_clear_fails_before_navigation(self):
        dock = hierarchy(row("App-Bibliothek", 1480, 1550, **{"clickable": "true"}))
        for bad in (
            self.library_xml("Wrong query", clear=True),
            self.library_xml("Training", clear=False),
            self.library_xml("Training", clear=True, field_type="android.widget.TextView"),
            self.library_xml("Training", clear=True, package="other"),
            self.library_xml("Training", clear=True, label="Other field"),
            hierarchy(row("Unrelated", 100, 150)),
        ):
            with self.subTest(bad=bad), patch.object(visual, "ui_xml", side_effect=[dock] + [bad] * 8), \
                 patch.object(visual, "expect_label"), patch.object(visual, "shell") as shell, \
                 patch.object(news.time, "sleep"), self.assertRaises(RuntimeError):
                news.open_news_from_library(visual)
            shell.assert_called_once_with("input", "tap", "300", "1515")

    def test_retained_filter_must_be_verified_cleared_before_scroll(self):
        dock = hierarchy(row("App-Bibliothek", 1480, 1550, **{"clickable": "true"}))
        training = self.library_xml("Training", clear=True, target=True)
        with patch.object(visual, "ui_xml", side_effect=[dock] + [training] * 10), \
             patch.object(visual, "expect_label"), patch.object(visual, "shell") as shell, \
             patch.object(news.time, "sleep"), self.assertRaises(RuntimeError):
            news.open_news_from_library(visual)
        self.assertEqual([call.args for call in shell.call_args_list],
                         [("input", "tap", "300", "1515"), ("input", "tap", "300", "1480")])

    def test_direct_news_target_is_found_only_within_observed_scroll_area(self):
        dock = hierarchy(row("App-Bibliothek", 1480, 1550, **{"clickable": "true"}))
        blank = self.library_xml("")
        scroll = row("", 100, 1300, **{"scrollable": "true", "class": "android.widget.ScrollView"})
        missing = hierarchy(scroll, row("Alo News öffnen", 220, 320, "other"))
        result = hierarchy(scroll, row("Alo News öffnen", 220, 320, **{"clickable": "true"}))
        with patch.object(visual, "ui_xml", side_effect=[dock, blank, missing, result, result]), \
             patch.object(visual, "expect_label"), patch.object(visual, "shell") as shell, \
             patch.object(news.time, "sleep"):
            news.open_news_from_library(visual)
        self.assertEqual([call.args for call in shell.call_args_list], [
            ("input", "tap", "300", "1515"), ("input", "swipe", "300", "1000", "300", "640", "350"),
            ("input", "tap", "300", "270"),
        ])
        with patch.object(visual, "ui_xml", side_effect=[dock, blank] + [missing] * 7), \
             patch.object(visual, "expect_label"), patch.object(visual, "shell") as shell, \
             patch.object(news.time, "sleep"), self.assertRaises(RuntimeError):
            news.open_news_from_library(visual)
        self.assertEqual(shell.call_count, 7)  # dock tap and at most six observed swipes
        self.assertTrue(all(call.args[1] == "swipe" for call in shell.call_args_list[1:]))

    def test_direct_news_target_is_rejected_if_ambiguous(self):
        dock = hierarchy(row("App-Bibliothek", 1480, 1550, **{"clickable": "true"}))
        blank = self.library_xml("")
        result = hierarchy(
            row("Alo News öffnen", 220, 320, **{"clickable": "true"}),
            row("Alo News öffnen", 420, 520, **{"clickable": "true"}),
        )
        with patch.object(visual, "ui_xml", side_effect=[dock, blank, result, result]), \
             patch.object(visual, "expect_label"), patch.object(visual, "shell") as shell, \
             self.assertRaises(RuntimeError):
            news.open_news_from_library(visual)
        shell.assert_called_once_with("input", "tap", "300", "1515")

    def test_news_canvas_hides_only_observed_ime_and_rechecks_hero(self):
        for shown in (False, True):
            with patch.object(visual, "expect_label") as expect, \
                 patch.object(visual, "stable_ime_visibility", side_effect=[shown, False] if shown else [False]) as ime, \
                 patch.object(visual, "shell") as shell:
                news.prepare_news_canvas(visual)
            self.assertEqual([call.args for call in expect.call_args_list], [(news.HERO,), (news.HERO,)])
            if shown:
                shell.assert_called_once_with("input", "keyevent", "4")
                self.assertEqual(ime.call_args_list[1].kwargs, {"expected": False})
            else:
                shell.assert_not_called()
        with patch.object(visual, "expect_label"), \
             patch.object(visual, "stable_ime_visibility", side_effect=RuntimeError("unknown")), \
             patch.object(visual, "shell") as shell, self.assertRaises(RuntimeError):
            news.prepare_news_canvas(visual)
        shell.assert_not_called()

    def test_news_diagnostic_is_not_a_paired_screenshot(self):
        from unittest.mock import MagicMock
        png = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 780, 1600)
        installed = f"package:/data/app/{visual.APP_ID}-suffix/base.apk"
        shots = MagicMock()
        xml = self.library_xml("Training")
        devices = f"List of devices attached\n{visual.SERIAL}\tdevice\n".encode()
        with patch.object(visual, "command", return_value=devices), \
             patch.object(visual, "shell", side_effect=["1", "x86_64", "1", installed]), \
             patch.object(visual, "ui_xml", return_value=xml), \
             patch.object(visual, "adb", return_value=png), redirect_stdout(io.StringIO()):
            news.diagnostic_news(visual, shots)
        shots.__truediv__.assert_called_once_with("diagnostic-news-failure.png")
        shots.__truediv__.return_value.write_bytes.assert_called_once_with(png)

        with patch.object(visual, "command", return_value=devices), \
             patch.object(visual, "shell", side_effect=["1", "x86_64", "1", installed]), \
             patch.object(visual, "ui_xml", return_value=self.library_xml("Training", package="other")), \
             patch.object(visual, "adb") as adb:
            news.diagnostic_news(visual, shots)
        adb.assert_not_called()

    def test_epoch_requires_actual_close_clock(self):
        with patch.object(news.time, "time", return_value=1798785000), \
             patch.object(visual, "shell", return_value="1798785000"):
            self.assertEqual(news.epoch_seconds(visual), 1798785000)
        for value in ("bad", "1798786000"):
            with patch.object(news.time, "time", return_value=1798785000), \
                 patch.object(visual, "shell", return_value=value), self.assertRaises(RuntimeError):
                news.epoch_seconds(visual)

    def test_event_evidence_refuses_unknown_labels_and_missing_ranges(self):
        self.assertTrue(news.valid_event({"title": None, "range": None}, active=True))
        self.assertFalse(news.valid_event({"title": None, "range": None}))
        self.assertTrue(news.valid_event({"title": "Silvester 2027", "range": "27. Dezember – 1. Januar"}))
        for item in ({"title": "Private 2027", "range": "27. Dezember – 1. Januar"},
                     {"title": "Silvester 2027", "range": None}, {}):
            self.assertFalse(news.valid_event(item))

    def test_pair_comparison_requires_matching_actual_event_evidence(self):
        class MemoryFile:
            def __init__(self, name, data):
                self.name = name
                self.data = data

            def is_file(self):
                return True

            def read_bytes(self):
                return self.data

            def read_text(self):
                return self.data.decode()

            def write_text(self, text):
                self.data = text.encode()

        class MemoryShots(dict):
            def __truediv__(self, name):
                return self.setdefault(name, MemoryFile(name, b""))

        png = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 780, 1600)
        files = MemoryShots()
        for screen in news.SCREENS:
            for platform in ("native", "web"):
                name = f"{platform}-news-{screen}.png"
                files[name] = MemoryFile(name, png)
        evidence = {
            "syntheticFixture": True, "parityClaim": False,
            "epochBefore": 1798785000, "epochAfter": 1798785010,
            "observed": ["News landing", "active event status", "expanded calendar first event"],
            "active": {"title": "Silvester 2027", "range": "27. Dezember – 1. Januar"},
            "upcoming": {"title": "Valentinswoche 2027", "range": "8. Februar – 14. Februar"},
        }
        native = {**evidence, "actualEmulator": visual.SERIAL, "offline": True,
                  "logicalDisplay": [390, 800]}
        web = {**evidence, "realAccount": False, "logicalViewport": [390, 800]}
        for platform, item in (("native", native), ("web", web)):
            name = f"{platform}-news-actions.json"
            files[name] = MemoryFile(name, json.dumps(item).encode())
        news.compare_news(visual, files)
        self.assertFalse(json.loads(files["news-comparison.json"].read_text())["parityClaim"])
        wrong = {**web, "upcoming": {"title": "Ostern 2027", "range": "21. März – 29. März"}}
        files["web-news-actions.json"].data = json.dumps(wrong).encode()
        with self.assertRaises(RuntimeError):
            news.compare_news(visual, files)

    def test_runner_contexts_fail_closed_without_raw_environment(self):
        env = {
            "GITHUB_ACTIONS": "true",
            "ALO_VISUAL_EVENT_NAME": "workflow_dispatch",
            "RUNNER_OS": "Linux",
            "RUNNER_ARCH": "X64",
            "ALO_VISUAL_RUNNER_ENVIRONMENT": "github-hosted",
        }
        stream = io.StringIO()
        with patch.dict(visual.os.environ, env, clear=True), \
             patch.object(visual.os, "access", return_value=True), redirect_stdout(stream):
            news.require_news_runner(visual)
        self.assertIn("manual=matched", stream.getvalue())
        self.assertIn("hosted=matched", stream.getvalue())
        for field in env:
            stream = io.StringIO()
            with patch.dict(visual.os.environ, {**env, field: "private-value"}, clear=True), \
                 patch.object(visual.os, "access", return_value=True), redirect_stdout(stream), \
                 self.assertRaises(RuntimeError):
                news.require_news_runner(visual)
            self.assertIn("unmatched", stream.getvalue())
            self.assertNotIn("private-value", stream.getvalue())
        with patch.dict(visual.os.environ, env, clear=True), \
             patch.object(visual.os, "access", return_value=False), redirect_stdout(io.StringIO()), \
             self.assertRaises(RuntimeError):
            news.require_news_runner(visual)

    def test_preflight_once_and_same_process_consumption_without_kvm_reopen(self):
        env = {
            "GITHUB_ACTIONS": "true", "ALO_VISUAL_EVENT_NAME": "workflow_dispatch",
            "RUNNER_OS": "Linux", "RUNNER_ARCH": "X64",
            "ALO_VISUAL_RUNNER_ENVIRONMENT": "github-hosted",
        }
        with patch.object(news, "_preflight_issued", False), \
             patch.object(news, "_pending_preflight", None), \
             patch.dict(visual.os.environ, env, clear=True), redirect_stdout(io.StringIO()):
            with patch.object(visual.os, "access", return_value=True) as access:
                permit = news.preflight_news(visual)
            access.assert_called_once_with("/dev/kvm", visual.os.R_OK | visual.os.W_OK)
            with patch.object(visual.os, "access", return_value=False) as access:
                news.consume_news_preflight(visual, permit)
            access.assert_not_called()
            with self.assertRaises(RuntimeError):
                news.consume_news_preflight(visual, permit)
            with self.assertRaises(RuntimeError):
                news.preflight_news(visual)

    def test_preflight_refuses_invalid_token_or_changed_context(self):
        env = {
            "GITHUB_ACTIONS": "true", "ALO_VISUAL_EVENT_NAME": "workflow_dispatch",
            "RUNNER_OS": "Linux", "RUNNER_ARCH": "X64",
            "ALO_VISUAL_RUNNER_ENVIRONMENT": "github-hosted",
        }
        for invalid_token in (True, False):
            with patch.object(news, "_preflight_issued", False), \
                 patch.object(news, "_pending_preflight", None), \
                 patch.dict(visual.os.environ, env, clear=True), \
                 patch.object(visual.os, "access", return_value=True), redirect_stdout(io.StringIO()):
                permit = news.preflight_news(visual)
                with patch.dict(visual.os.environ, {"ALO_VISUAL_RUNNER_ENVIRONMENT": "self-hosted"}), \
                     self.assertRaises(RuntimeError):
                    news.consume_news_preflight(visual, object() if invalid_token else permit)
                with self.assertRaises(RuntimeError):
                    news.consume_news_preflight(visual, permit)

    def test_continuation_rejects_bad_baseline_and_offline_readback(self):
        class Proof:
            def __init__(self, value):
                self.value = value

            def __truediv__(self, name):
                self.assert_name = name
                return self

            def read_text(self):
                return json.dumps(self.value)

        env = {
            "GITHUB_ACTIONS": "true", "ALO_VISUAL_EVENT_NAME": "workflow_dispatch",
            "RUNNER_OS": "Linux", "RUNNER_ARCH": "X64",
            "ALO_VISUAL_RUNNER_ENVIRONMENT": "github-hosted",
        }
        baseline = {
            "package": visual.APP_ID, "actualEmulator": visual.SERIAL, "offline": True,
            "syntheticFixture": True, "logicalDisplay": [390, 800],
            "pixelDisplay": list(visual.PIXELS), "parityClaim": False,
            "observed": ["open Spotlight", "2+2 = 4", "native clipboard confirmation", "open Training"],
        }
        for proof in ({**baseline, "observed": []}, baseline):
            with patch.object(news, "_preflight_issued", False), \
                 patch.object(news, "_pending_preflight", None), \
                 patch.dict(visual.os.environ, env, clear=True), \
                 patch.object(visual.os, "access", return_value=True), redirect_stdout(io.StringIO()):
                permit = news.preflight_news(visual)
                with patch.object(visual, "wait_boot") as boot, \
                     patch.object(visual, "shell", return_value="0"), \
                     patch.object(visual, "expect_label") as label, \
                     self.assertRaises(RuntimeError):
                    news.capture_news(visual, Proof(proof), permit)
                self.assertEqual(boot.call_count, 1 if proof is baseline else 0)
                label.assert_not_called()

    def test_capture_is_not_a_local_device_entrypoint(self):
        with patch.dict(visual.os.environ, {"GITHUB_ACTIONS": "false"}, clear=True):
            with self.assertRaisesRegex(RuntimeError, "no local device"):
                news.capture_news(visual, Path("unused"), None)


if __name__ == "__main__":
    unittest.main()
