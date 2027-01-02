"""Synthetic guards for opt-in app-surface visual smoke (no emulator/device)."""
import contextlib
import hashlib
import importlib.util
import io
import pathlib
import types
import struct
import zlib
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
    digests = {name: hashlib.sha256(name.encode()).hexdigest() for name in helper.SCREENS}
    common = {
        "syntheticFixture": True, "realAccount": False, "dataWrites": False,
        "providerRequests": 0, "sourceHead": HEAD, "observed": helper.OBSERVED,
        "parityClaim": False, "sha256": digests,
        "settingsAppFixture": helper.SETTINGS_APP_FIXTURE, "settingsAppQueryVerified": True,
        "miraSettingsFixture": helper.MIRA_SETTINGS_FIXTURE, "miraSettingsDetailsVerified": True,
        "alarmFixture": helper.ALARM_FIXTURE, "alarmDraftVerified": True,
        "profileLookFixture": helper.PROFILE_LOOK_FIXTURE, "exerciseFixture": helper.EXERCISE_FIXTURE,
        "characterFixture": helper.CHARACTER_FIXTURE, "characterSourcesVerified": True,
        "draftToolFixture": helper.DRAFT_TOOL_FIXTURE, "draftControlsVerified": True,
        "worldFixture": helper.WORLD_FIXTURE, "worldSelectionVerified": True,
        "sleepFixture": helper.SLEEP_FIXTURE, "sleepComparisonVerified": True,
        "bodyFixture": helper.BODY_FIXTURE, "bodyDraftVerified": True,
        "boardFixture": helper.BOARD_FIXTURE, "boardStrokeVerified": True,
    }
    native = {**common, "package": visual.APP_ID, "actualEmulator": visual.SERIAL,
              "offline": True, "logicalDisplay": [390, 800], "pixelDisplay": [780, 1600],
              "nativeDateDialogVerified": True, "boardStrokeSpanVerified": True,
              "profileEditorVerified": True, "workspaceTabsVerified": True}
    web = {**common, "logicalViewport": [390, 800], "pixelSize": [780, 1600]}
    return native, web, digests


class SurfaceGuards(unittest.TestCase):
    def test_mira_settings_result_and_detail_require_actual_unique_controls(self):
        target = ET.Element("node", {"clickable": "true", "enabled": "true"})
        rows = [("Mira-Einstellungen öffnen", 420, target)]
        self.assertIs(helper.mira_settings_result(rows), target)
        self.assertIsNone(helper.mira_settings_result(rows + [("Mira-Einstellungen öffnen", 430, ET.Element("node", {"clickable": "true", "enabled": "true"}))]))
        target.set("enabled", "false")
        self.assertIsNone(helper.mira_settings_result(rows))
        modal = [(label, 400, ET.Element("node")) for label in ("Miras Stimme", "Einstellungsfenster schließen", "Antworten vorlesen")]
        self.assertTrue(helper.mira_detail_open(modal, "Miras Stimme", "Antworten vorlesen"))
        self.assertFalse(helper.mira_detail_open(modal[:2], "Miras Stimme", "Antworten vorlesen"))

    def test_nexus_requires_current_exact_unread_accessibility(self):
        actual = [(label, 400, ET.Element("node")) for label in helper.NEXUS_LABELS]
        self.assertTrue(helper.labels(actual, helper.NEXUS_LABELS))
        for invalid in ("1 ungelesen", "1", "Ungelesen-Status nicht verfügbar"):
            stale = [(invalid if label == "1 ungelesene Nachricht" else label, y, node)
                     for label, y, node in actual]
            self.assertFalse(helper.labels(stale, helper.NEXUS_LABELS), invalid)

    def test_isolated_diagnostic_focus_only_actual_fixture(self):
        app = "app.lovable.nosypushup.emulator"
        good = "  mCurrentFocus=Window{fedc u0 app.lovable.nosypushup.emulator/.MainActivity}\n"
        self.assertTrue(helper.isolated_diagnostic_focus(good, app))
        self.assertFalse(helper.isolated_diagnostic_focus(good.replace(".emulator", ""), app))
        self.assertFalse(helper.isolated_diagnostic_focus(good.replace("mCurrentFocus", "mLastFocus"), app))
        self.assertFalse(helper.isolated_diagnostic_focus(good + good, app))
        self.assertFalse(helper.isolated_diagnostic_focus("  mCurrentFocus=null", app))
        self.assertFalse(helper.isolated_diagnostic_focus(good, "app.*"))

    def test_action_evidence(self):
        native, web, hashes = evidence()
        self.assertTrue(helper.valid_evidence(visual, native, web, HEAD, hashes, hashes))
        for key, invalid in (
            ("offline", False), ("settingsAppFixture", "wrong"), ("settingsAppQueryVerified", False), ("miraSettingsFixture", "wrong"), ("miraSettingsDetailsVerified", False), ("alarmFixture", "wrong"), ("alarmDraftVerified", False), ("profileEditorVerified", False), ("workspaceTabsVerified", False),
            ("characterSourcesVerified", False), ("characterFixture", "wrong"),
            ("draftToolFixture", None), ("draftControlsVerified", False),
            ("worldFixture", None), ("worldSelectionVerified", False), ("nativeDateDialogVerified", False),
            ("sleepFixture", None), ("sleepComparisonVerified", False),
            ("bodyFixture", None), ("bodyDraftVerified", False),
            ("boardFixture", None), ("boardStrokeVerified", False), ("boardStrokeSpanVerified", False),
            ("package", "production"), ("sourceHead", "b" * 40),
            ("logicalDisplay", [320, 800]), ("realAccount", True), ("dataWrites", True),
            ("providerRequests", 1), ("providerRequests", False), ("parityClaim", True),
            ("observed", ["open App Library"]), ("sha256", {}), ("profileLookFixture", "legacy-local"), ("exerciseFixture", None),
        ):
            self.assertFalse(helper.valid_evidence(visual, {**native, key: invalid}, web, HEAD, hashes, hashes), key)
        for key, invalid in (
            ("settingsAppFixture", "wrong"), ("settingsAppQueryVerified", False), ("alarmFixture", "wrong"), ("alarmDraftVerified", False), ("logicalViewport", [390, 844]), ("sourceHead", "b" * 40),
            ("realAccount", True), ("dataWrites", True), ("providerRequests", 1),
            ("characterSourcesVerified", False), ("characterFixture", None),
            ("draftToolFixture", "wrong"), ("draftControlsVerified", False),
            ("worldFixture", "wrong"), ("worldSelectionVerified", False),
            ("sleepFixture", "wrong"), ("sleepComparisonVerified", False),
            ("bodyFixture", "wrong"), ("bodyDraftVerified", False),
            ("boardFixture", "wrong"), ("boardStrokeVerified", False),
            ("parityClaim", True), ("observed", []), ("profileLookFixture", None), ("exerciseFixture", "wrong"),
        ):
            self.assertFalse(helper.valid_evidence(visual, native, {**web, key: invalid}, HEAD, hashes, hashes), key)
        self.assertFalse(helper.valid_evidence(visual, native, web, HEAD, {"library": hashes["library"]}, hashes))
        self.assertFalse(helper.valid_evidence(visual, native, web, HEAD, hashes, {**hashes, "nexus": "f" * 64}))

    def test_ui_dump_never_reads_stale_xml(self):
        path = "/sdcard/alo-visual-review.xml"
        xml = b"<hierarchy><node /></hierarchy>"
        with patch.object(visual, "shell", side_effect=["", "ERROR: could not get idle state.", "", "UI hierchary dumped to: "+path]) as shell, patch.object(visual, "adb", return_value=xml) as adb, patch.object(visual.time, "sleep"):
            self.assertEqual(visual.ui_xml(), xml)
            self.assertEqual(shell.call_args_list[0].args, ("rm","-f",path))
            self.assertEqual(shell.call_args_list[2].args, ("rm","-f",path))
            self.assertEqual(adb.call_count, 1)
        with patch.object(visual, "shell", side_effect=["", "ERROR: could not get idle state."]*3), patch.object(visual, "adb") as adb, patch.object(visual.time, "sleep"):
            with self.assertRaises(ET.ParseError): visual.ui_xml()
            adb.assert_not_called()

    def test_board_shape_and_blue_pixel_guards(self):
        canvas=ET.Element("node",{"bounds":"[20,200][740,680]"})
        rows=[("Skizze",440,canvas)]
        self.assertEqual(helper.board_canvas(rows),(20,200,740,680))
        self.assertIsNone(helper.board_canvas(rows+[("Skizze",440,ET.Element("node",canvas.attrib))]))
        self.assertIsNone(helper.board_canvas([("Skizze",440,ET.Element("node",{"bounds":"[20,200][740,700]"}))]))
        def chunk(name,data): return struct.pack(">I",len(data))+name+data+struct.pack(">I",zlib.crc32(name+data))
        def png(with_ink):
            frame=[]
            for y in range(1600):
                r=bytearray(b"\x12\x12\x12"*780)
                if with_ink == "full" and 320<=y<=560:
                    x=164+round((y-320)*432/240)
                    r[x*3:(x+4)*3]=bytes([124,199,255])*4
                elif with_ink and 300<=y<310: r[200*3:210*3]=bytes([124,199,255])*10
                frame.append(b"\0"+r)
            return b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",780,1600,8,2,0,0,0))+chunk(b"IDAT",zlib.compress(b"".join(frame)))+chunk(b"IEND",b"")
        self.assertEqual(helper.blue_pixels(png(False),(20,200,740,680)),0)
        self.assertEqual(helper.blue_pixels(png(True),(20,200,740,680)),100)
        self.assertEqual(helper.blue_pixels(png(True),(20,200,120,680)),0)
        self.assertFalse(helper.full_board_stroke(png(False),(20,200,740,680)))
        self.assertFalse(helper.full_board_stroke(png(True),(20,200,740,680)))
        self.assertTrue(helper.full_board_stroke(png("full"),(20,200,740,680)))
        with self.assertRaises(RuntimeError): helper.blue_pixels(b"nope",(20,200,740,680))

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

    def test_alarm_proof_requires_exact_time_weekend_and_disabled_os_handoff(self):
        time_label = ET.Element("node", {"enabled": "true"})
        rows = [("Weckzeit 06:45 Uhr", 300, time_label)]
        for day in ("Wochenende", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"):
            rows.append((day, 600, ET.Element("node", {"clickable": "true", "enabled": "true",
                         "selected": str(day in ("Wochenende", "Samstag", "Sonntag")).lower()})))
        self.assertTrue(helper.alarm_weekend_observed(rows))
        self.assertFalse(helper.alarm_weekend_observed(rows[1:]))
        self.assertFalse(helper.alarm_weekend_observed([("Weckzeit 07:45 Uhr", 300, time_label)] + rows[1:]))
        rows[1][2].set("selected", "false")
        self.assertFalse(helper.alarm_weekend_observed(rows))
        unsaved = [("Noch kein Entwurf gespeichert.", 800, ET.Element("node"))]
        handoff = ET.Element("node", {"class": "android.widget.Button", "enabled": "false"})
        unsaved.append(("Wecker in Android erstellen", 900, handoff))
        self.assertTrue(helper.alarm_unsaved_observed(unsaved))
        handoff.set("enabled", "true")
        self.assertFalse(helper.alarm_unsaved_observed(unsaved))

    def test_settings_keyword_requires_exact_edit_value_and_real_enabled_result(self):
        field = ET.Element("node", {"class": "android.widget.EditText", "enabled": "true", "text": "Gemini API", "bounds": "[30,200][730,288]"})
        result = ET.Element("node", {"class": "android.view.ViewGroup", "clickable": "true", "enabled": "true", "bounds": "[30,300][730,428]"})
        rows = [(helper.SETTINGS_SEARCH, 244, field), ("Mira-Einstellungen öffnen", 364, result)]
        self.assertTrue(helper.settings_app_query_observed(rows))
        self.assertFalse(helper.settings_app_query_observed(rows[:1]))
        result.set("enabled", "false")
        self.assertFalse(helper.settings_app_query_observed(rows))
        result.set("enabled", "true")
        result.set("bounds", "[30,300][730,325]")
        self.assertFalse(helper.settings_app_query_observed(rows))
        result.set("bounds", "[30,300][730,428]")
        field.set("text", "Gemini")
        self.assertFalse(helper.settings_app_query_observed(rows))

    def test_settings_search_missing_after_bounded_scroll_fails(self):
        ns = types.SimpleNamespace(app_visible=Mock(return_value=[]),
                                   scroll_bounds=Mock(return_value=(0, 40, 780, 1400)))
        xml = self.library_xml()
        with patch.object(visual, "ui_xml", return_value=xml), patch.object(visual, "shell") as shell, patch.object(helper.time, "sleep"):
            with self.assertRaisesRegex(RuntimeError, "Settings search not observed"):
                helper.scroll_settings_search(visual, ns)
        self.assertEqual(shell.call_count, 6)

    def test_profile_hint_is_not_visible_saved_status(self):
        toggle = ET.Element("node", {"clickable": "true", "enabled": "true"})
        hint = [(helper.PROFILE_EDITOR + ", " + helper.PROFILE_BANNER_STATUS, 600, toggle)]
        self.assertIs(helper.profile_editor_target(hint), toggle)
        self.assertTrue(helper.profile_collapsed(hint))
        self.assertFalse(helper.profile_status_visible(hint))
        self.assertFalse(helper.profile_status_visible(hint + [(helper.PROFILE_BANNER_STATUS, 600, toggle)]))
        status = ET.Element("node", {"clickable": "false"})
        expanded = hint + [(helper.PROFILE_BANNER_STATUS, 700, status)]
        self.assertTrue(helper.profile_status_visible(expanded))
        self.assertFalse(helper.profile_collapsed(expanded))
        self.assertFalse(helper.profile_collapsed(expanded + [(helper.PROFILE_BANNER_STATUS, 710, ET.Element("node"))]))
        with self.assertRaisesRegex(RuntimeError, "Ambiguous"):
            helper.profile_editor_target(hint + [(helper.PROFILE_EDITOR, 621, ET.Element("node", {"clickable": "true"}))])
        self.assertIsNone(helper.profile_editor_target([(helper.PROFILE_EDITOR, 600, ET.Element("node", {"clickable": "true", "enabled": "false"}))]))

    def test_workspace_tabs_need_unique_enabled_same_row_actual_selected(self):
        def row(selected):
            return [(label, 1300, ET.Element("node", {"clickable": "true", "enabled": "true",
                      "selected": str(label == selected).lower()})) for label in helper.WORKSPACE_TABS]
        tabs = row("Werkzeuge")
        self.assertEqual(list(helper.workspace_tab_row(tabs, "Werkzeuge")), list(helper.WORKSPACE_TABS))
        self.assertIsNone(helper.workspace_tab_row(tabs, "Marketplace"))
        self.assertIsNotNone(helper.workspace_tab_row(row("Marketplace"), "Marketplace"))
        self.assertIsNone(helper.workspace_tab_row(tabs[:2], "Werkzeuge"))
        self.assertIsNone(helper.workspace_tab_row(tabs + [("Marketplace", 1300, ET.Element("node", {"clickable": "true"}))], "Werkzeuge"))
        other_row = list(tabs)
        other_row[1] = ("Apps", 300, other_row[1][2])
        self.assertIsNone(helper.workspace_tab_row(other_row, "Werkzeuge"))
        tabs[1][2].set("enabled", "false")
        self.assertIsNone(helper.workspace_tab_row(tabs, "Werkzeuge"))

    def test_real_draft_controls_guards(self):
        field=ET.Element("node",{"class":"android.widget.EditText","enabled":"true"})
        radio=ET.Element("node",{"clickable":"true","enabled":"true","checked":"true"})
        button=ET.Element("node",{"clickable":"true","enabled":"false"})
        rows=[("Eigenes Öffnungsdatum",300,field),("Eigener Tag",200,radio),("Verschließen",400,button)]
        self.assertTrue(helper.native_draft_field(rows,"Eigenes Öffnungsdatum"))
        self.assertFalse(helper.native_draft_field(rows+[(rows[0][0], 350,ET.Element("node",field.attrib))],"Eigenes Öffnungsdatum"))
        self.assertTrue(helper.native_control_state(rows,"Eigener Tag",True,True))
        self.assertFalse(helper.native_control_state(rows,"Eigener Tag",True,False))
        radio.set("selected","false")
        self.assertFalse(helper.native_control_state(rows,"Eigener Tag",True,False))
        self.assertTrue(helper.native_control_state(rows,"Verschließen",False))
        self.assertFalse(helper.native_control_state(rows,"Verschließen",True))
        self.assertFalse(helper.native_control_state(rows + [("Verschließen",450,ET.Element("node",button.attrib))],"Verschließen",False))

    def test_local_date_and_world_guards(self):
        class Visual:
            APP_ID = "app.lovable.nosypushup.emulator"
            @staticmethod
            def nodes(xml):
                return ET.fromstring(xml).iter("node")
        def xml(package, klass):
            return f'<hierarchy><node package="{package}" class="{klass}" /></hierarchy>'
        self.assertTrue(helper.capsule_date_dialog(Visual, xml(Visual.APP_ID, "android.widget.DatePicker")))
        self.assertFalse(helper.capsule_date_dialog(Visual, xml("other.app", "android.widget.DatePicker")))
        self.assertFalse(helper.capsule_date_dialog(Visual, xml(Visual.APP_ID, "android.widget.TextView")))
        field=ET.Element("node", {"class":"android.widget.EditText","enabled":"true","text":"JJJJ-MM-TT"})
        self.assertEqual(helper.own_date_text([("Eigenes Öffnungsdatum",1,field)]),"JJJJ-MM-TT")
        button=ET.Element("node", {"clickable":"true","enabled":"true","selected":"true"})
        rows=[("1 Berg",100,button),("Deine Insel · Mindestwert: 1 Berg",200,ET.Element("node")),
              ("Training bringt hier etwas Neues. Noch 10 Punkte auf Basis des Mindestwerts.",300,ET.Element("node"))]
        self.assertTrue(helper.world_selected(rows))
        self.assertFalse(helper.world_selected(rows[:-1]))
        button.set("selected","false")
        self.assertFalse(helper.world_selected(rows))

    def test_sleep_requires_observed_result_and_retry(self):
        button = ET.Element("node", {"clickable":"true","enabled":"true"})
        rows = [("Nach mindestens 7 Stunden Schlaf schaffst du im Schnitt 50 % mehr Wiederholungen.", 100, ET.Element("node")),
                ("Ab 7 Stunden Schlaf 3 Trainingstage",200,ET.Element("node")),
                ("Unter 7 Stunden 3 Trainingstage",300,ET.Element("node")),
                ("30 Wdh. am Tag",240,ET.Element("node")),("20 Wdh. am Tag",340,ET.Element("node")),
                ("Neu laden",400,button)]
        self.assertTrue(helper.sleep_comparison_verified(rows))
        for index in range(len(rows)):
            self.assertFalse(helper.sleep_comparison_verified(rows[:index]+rows[index+1:]))
        self.assertFalse(helper.sleep_comparison_verified([("50 % mehr Wiederholungen.",100,ET.Element("node"))]+rows[1:]))
        button.set("enabled","false")
        self.assertFalse(helper.sleep_comparison_verified(rows))

    def test_body_draft_requires_exact_input_and_enabled_state(self):
        field=ET.Element("node",{"class":"android.widget.EditText","enabled":"true","text":"–"})
        save=ET.Element("node",{"clickable":"true","enabled":"false"})
        part=ET.Element("node",{"clickable":"true","enabled":"true","checked":"true"})
        rows=[("Umfang",100,field),("Für heute merken",200,save),("Bauch",50,part)]
        self.assertTrue(helper.body_draft(rows,False))
        self.assertEqual(helper.body_initial_diagnostic(rows), "Synthetic body initial evidence: field=True empty=True saveDisabled=True selectedBauch=True")
        self.assertFalse(helper.body_draft(rows,True))
        field.set("text","");self.assertTrue(helper.body_draft(rows,False))
        for value in ("cm", "0", "82", "-"):
            field.set("text", value);self.assertFalse(helper.body_draft(rows,False))
        field.set("text","–");save.set("enabled","true");self.assertFalse(helper.body_draft(rows,False))
        save.set("enabled","false");part.set("checked","false");self.assertFalse(helper.body_draft(rows,False))
        part.set("checked","true")
        field.set("text","82");save.set("enabled","true")
        self.assertTrue(helper.body_draft(rows,True))
        self.assertFalse(helper.body_draft(rows,False))
        self.assertFalse(helper.body_draft(rows+[("Umfang",101,ET.Element("node",field.attrib))],True))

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
