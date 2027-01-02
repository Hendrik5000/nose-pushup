"""Opt-in Library, Nexus, Settings, Exercises and Tools on the same isolated AVD."""
import hashlib
import json
import re
import time
import struct
import zlib

SCREENS = ("library", "nexus", "settings", "settings-search", "settings-app-query", "mira-settings", "mira-settings-voice", "mira-settings-data", "alarm", "character", "exercises", "tools", "tools-strength", "tools-diary", "tools-capsule", "tools-world", "tools-sleep", "tools-body", "tools-board")
OBSERVED = ["open App Library", "open Nexus from Library", "open Settings from Library", "scroll to settings search", "search Gemini API settings and clear", "open Mira settings from actual search", "open and close voice settings without changes", "open and close sent data details without changes", "prepare unsaved Wecker 06:45 and weekend", "open Character from Settings", "open Exercises from Library", "open Tools from Library", "calculate local 1RM 70 kg", "open Diary and select unsaved mood", "open Time Capsule and choose custom date without sealing", "open World and select Strength", "compare sleep and training from synthetic owner rows", "enter unsaved body measurement and discard", "draw and undo an unsaved blue Whiteboard stroke"]
PROFILE_LOOK_FIXTURE = "lagune-frame-revision-1"
EXERCISE_FIXTURE = "pushup-best20-last10"
CHARACTER_FIXTURE = "workouts2-battles3-friends0-streak7"
DRAFT_TOOL_FIXTURE = "diary-good-capsule-custom-unsaved"
WORLD_FIXTURE = "character-source-world-strength"
SLEEP_FIXTURE = "scoped-6-training-days-50-percent"
BODY_FIXTURE = "body-82cm-unsaved"
BOARD_FIXTURE = "board-blue-stroke-unsaved"
BASELINE = ["open Spotlight", "2+2 = 4", "native clipboard confirmation", "open Training"]


def source_head(shots):
    head = (shots / "source-head.txt").read_text().strip()
    if not re.fullmatch(r"[a-f0-9]{40}", head):
        raise RuntimeError("Missing exact verified screenshot source")
    return head


def same_run(visual, proof):
    return (
        proof.get("package") == visual.APP_ID and proof.get("actualEmulator") == visual.SERIAL
        and proof.get("offline") is True and proof.get("syntheticFixture") is True
        and proof.get("logicalDisplay") == [390, 800] and proof.get("pixelDisplay") == list(visual.PIXELS)
        and proof.get("observed") == BASELINE and proof.get("parityClaim") is False
    )


def labels(visible, required):
    values = {label for label, _, _ in visible}
    return all(label in values for label in required)


SETTINGS_SEARCH = "In Einstellungen suchen"
SETTINGS_APP_QUERY = "Gemini API"
SETTINGS_APP_FIXTURE = "settings-gemini-api-mira"
MIRA_SETTINGS_FIXTURE = "mira-settings-overview-voice-data"
ALARM_FIXTURE = "alarm-0645-weekend-unsaved"
NEXUS_LABELS = ("Chats", "Nexus · Cloud-Chats", "Nexus Chats durchsuchen", "Test-Lounge",
                "1 ungelesene Nachricht", "Noch keine Direktnachrichten.", "Gespräch starten")

PROFILE_BANNER_STATUS = "Banner · im Konto gespeichert"
PROFILE_EDITOR = "Profil gestalten"
WORKSPACE_TABS = ("Werkzeuge", "Apps", "Marketplace")


def profile_editor_target(visible):
    # The visible text and RN's accessibility label may include the status hint.
    # Require exactly one enabled clickable control, never a text descendant.
    matches = {id(node): node for label, _, node in visible
               if re.fullmatch(r"Profil gestalten(?:[,.]?\s+Banner · im Konto gespeichert)?", label)
               and node.attrib.get("clickable") == "true"
               and node.attrib.get("enabled") != "false"}
    if len(matches) > 1:
        raise RuntimeError("Ambiguous native profile editor")
    return next(iter(matches.values()), None)


def profile_status_nodes(visible):
    # A collapsed button's accessibility hint is not a visible status message.
    return {id(node) for label, _, node in visible
            if label == PROFILE_BANNER_STATUS and node.attrib.get("clickable") != "true"}


def profile_status_visible(visible):
    return len(profile_status_nodes(visible)) == 1


def profile_collapsed(visible):
    return profile_editor_target(visible) is not None and not profile_status_nodes(visible)


def wait_profile_header(visual, news):
    required = ("Alo Test", "Level 3", "450", "Charakter öffnen")
    for attempt in range(12):
        xml = visual.ui_xml()
        visible = news.app_visible(visual, xml)
        if visible_canvas(visual, xml) and labels(visible, required) and profile_collapsed(visible):
            return required
        if attempt != 11:
            time.sleep(0.35)
    raise RuntimeError("Collapsed native profile and enabled Character shortcut not observed")


def tap_profile_editor(visual, news, scroll_back=False):
    for attempt in range(6):
        xml = visual.ui_xml()
        visual.insist(visible_canvas(visual, xml), "Expected isolated profile editor canvas")
        target = profile_editor_target(news.app_visible(visual, xml))
        if target is not None:
            x, y = visual.point(target)
            visual.shell("input", "tap", str(x), str(y))
            return
        if not scroll_back or attempt == 5:
            break
        left, top, right, bottom = news.scroll_bounds(visual, xml)
        x = (left + right) // 2
        y = top + (bottom - top) // 4
        distance = min((bottom - top) // 3, 300)
        visual.shell("input", "swipe", str(x), str(y), str(x), str(y + distance), "350")
        time.sleep(0.35)
    raise RuntimeError("Visible profile editor toggle not observed")


def verify_profile_editor(visual, news):
    # Opening and closing a read-only editor may not select a banner or save anything.
    tap_profile_editor(visual, news)
    for attempt in range(7):
        xml = visual.ui_xml()
        visual.insist(visible_canvas(visual, xml), "Expected isolated expanded profile editor")
        visible = news.app_visible(visual, xml)
        if profile_status_visible(visible):
            break
        if attempt == 6:
            raise RuntimeError("Actual saved banner status not visible inside the expanded editor")
        left, top, right, bottom = news.scroll_bounds(visual, xml)
        x = (left + right) // 2
        y = top + (bottom - top) * 3 // 4
        distance = min((bottom - top) // 3, 300)
        visual.shell("input", "swipe", str(x), str(y), str(x), str(y - distance), "350")
        time.sleep(0.35)
    tap_profile_editor(visual, news, scroll_back=True)
    for attempt in range(12):
        xml = visual.ui_xml()
        visible = news.app_visible(visual, xml)
        if visible_canvas(visual, xml) and profile_collapsed(visible):
            return
        if attempt != 11:
            time.sleep(0.35)
    raise RuntimeError("Profile editor did not return to the collapsed state")


def workspace_tab_row(visible, selected):
    if selected not in ("Werkzeuge", "Marketplace"):
        return None
    tabs = {}
    for value in WORKSPACE_TABS:
        matches = {id(node): (y, node) for label, y, node in visible
                   if label == value and node.attrib.get("clickable") == "true"
                   and node.attrib.get("enabled") != "false"}
        if len(matches) != 1:
            return None
        tabs[value] = next(iter(matches.values()))
    ys = [value[0] for value in tabs.values()]
    if max(ys) - min(ys) > 48:
        return None
    if any((node.attrib.get("selected") == "true") != (label == selected)
           for label, (_, node) in tabs.items()):
        return None
    return {label: node for label, (_, node) in tabs.items()}


def wait_workspace_tabs(visual, news, selected, required):
    for attempt in range(12):
        xml = visual.ui_xml()
        visible = news.app_visible(visual, xml)
        if visible_canvas(visual, xml) and labels(visible, required):
            row = workspace_tab_row(visible, selected)
            if row:
                return row
        if attempt != 11:
            time.sleep(0.35)
    raise RuntimeError("Actual workspace context tabs not observed for " + selected)


def tap_workspace_tab(visual, news, selected, target, required):
    row = wait_workspace_tabs(visual, news, selected, required)
    visual.insist(target in row and target != selected, "Unexpected workspace tab target")
    x, y = visual.point(row[target])
    visual.shell("input", "tap", str(x), str(y))



def settings_search_observed(visible):
    fields = [node for label, _, node in visible
              if label == SETTINGS_SEARCH and node.attrib.get("class") == "android.widget.EditText"
              and node.attrib.get("enabled") != "false"]
    if len(fields) != 1:
        return False
    value = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", fields[0].attrib.get("bounds", ""))
    if not value:
        return False
    left, top, right, bottom = map(int, value.groups())
    # At 2x density the 44 dp input is 88 pixels high. Reject a clipped
    # sliver instead of calling an offscreen field visible.
    return right - left >= 200 and bottom - top >= 80


def scroll_settings_search(visual, news):
    """Observe the top profile first, then move inside its real scroll area to the search."""
    for attempt in range(7):
        xml = visual.ui_xml()
        visual.insist(visible_canvas(visual, xml), "Expected isolated settings canvas")
        if settings_search_observed(news.app_visible(visual, xml)):
            return
        if attempt == 6:
            break
        left, top, right, bottom = news.scroll_bounds(visual, xml)
        x = (left + right) // 2
        y = top + (bottom - top) * 3 // 4
        distance = min((bottom - top) // 3, 360)
        visual.shell("input", "swipe", str(x), str(y), str(x), str(y - distance), "350")
        time.sleep(0.35)
    raise RuntimeError("Settings search not observed in bounded scrolling")

def settings_query_field(visible, value):
    fields = {id(node): node for label, _, node in visible
              if label == SETTINGS_SEARCH and node.attrib.get("class") == "android.widget.EditText"
              and node.attrib.get("enabled") == "true"}
    if len(fields) != 1:
        return None
    field = next(iter(fields.values()))
    actual = field.attrib.get("text", "")
    if actual == SETTINGS_SEARCH:
        actual = ""
    if actual != value or not settings_search_observed(visible):
        return None
    return field


def settings_app_query_observed(visible):
    if settings_query_field(visible, SETTINGS_APP_QUERY) is None:
        return False
    matches = {id(node): node for label, _, node in visible
               if re.fullmatch(r"Mira-Einstellungen öffnen(?:[,.]?\s+Mira-Einstellungen öffnen · API-Verwaltung fehlt)?", label)
               and node.attrib.get("clickable") == "true"
               and node.attrib.get("enabled") == "true"}
    if len(matches) != 1:
        return False
    v = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", next(iter(matches.values())).attrib.get("bounds", ""))
    if not v:
        return False
    left, top, right, bottom = map(int, v.groups())
    return right - left >= 200 and bottom - top >= 88


def mira_settings_result(visible):
    matches = {id(node): node for label, _, node in visible
               if re.fullmatch(r"Mira-Einstellungen öffnen(?:[,.]?\\s+Mira-Einstellungen öffnen · API-Verwaltung fehlt)?", label)
               and node.attrib.get("clickable") == "true"
               and node.attrib.get("enabled") == "true"}
    return next(iter(matches.values())) if len(matches) == 1 else None


def mira_detail_open(visible, title, fact):
    return labels(visible, (title, "Einstellungsfenster schließen", fact))


def observe_settings_app_query(visual, news):
    xml = visual.ui_xml()
    visual.insist(visible_canvas(visual, xml), "Expected isolated settings canvas")
    field = settings_query_field(news.app_visible(visual, xml), "")
    visual.insist(field is not None, "Expected empty settings query field")
    x, y = visual.point(field)
    visual.shell("input", "tap", str(x), str(y))
    visual.stable_ime_visibility(expected=True)
    visual.shell("input", "text", "Gemini%sAPI")
    # Use the actual search keyboard action first; it blurs the input without
    # changing any setting. Back is used only if the IME is still visible.
    visual.shell("input", "keyevent", "66")
    if visual.stable_ime_visibility():
        visual.shell("input", "keyevent", "4")
        visual.stable_ime_visibility(expected=False)
    news.scroll_until(visual, lambda nodes: True if settings_app_query_observed(nodes) else None)


def clear_settings_app_query(visual, news):
    xml = visual.ui_xml()
    visual.insist(visible_canvas(visual, xml), "Expected isolated settings query canvas")
    field = settings_query_field(news.app_visible(visual, xml), SETTINGS_APP_QUERY)
    visual.insist(field is not None, "Expected exact settings test query")
    clear = {id(node): node for label, _, node in news.app_visible(visual, xml)
             if label == "Einstellungssuche zurücksetzen" and node.attrib.get("clickable") == "true"
             and node.attrib.get("enabled") == "true"}
    visual.insist(len(clear) == 1, "Expected unique real search reset control")
    x, y = visual.point(next(iter(clear.values())))
    visual.shell("input", "tap", str(x), str(y))
    visual.stable_ime_visibility(expected=False)
    news.scroll_until(visual, lambda nodes: True if settings_query_field(nodes, "") is not None else None)


def alarm_draft_time(visible):
    # The visible preview announces the actual selected hour and minute, not a
    # fixture or action label. The optional known accessibility hint is read-only.
    values = {id(node) for label, _, node in visible
              if re.fullmatch(r"Weckzeit 06:45 Uhr(?:[,.]?\s+Vorschau: in .+)?", label)
              and node.attrib.get("enabled") != "false"}
    return len(values) == 1


def alarm_weekend_observed(visible):
    return alarm_draft_time(visible) and native_control_state(visible, "Wochenende", True, True) and all(
        native_control_state(visible, day, True, day in ("Samstag", "Sonntag"))
        for day in ("Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag")
    )


def alarm_unsaved_observed(visible):
    return labels(visible, ("Noch kein Entwurf gespeichert.",)) and native_control_state(visible, "Wecker in Android erstellen", False)


def exercise_sample_observed(visible):
    actions = [label for label, _, node in visible if node.attrib.get("clickable") == "true"]
    hero = [label for label in actions if label.startswith("Weiter mit Push-Ups ·") and "10 Wiederholungen" in label]
    best = [label for label in actions if label.startswith("Push-Ups starten ·") and "Bestwert 20" in label]
    sit = [label for label in actions if label.startswith("Sit-Ups starten ·") and "Noch kein Bestwert" in label]
    return len(hero) == len(best) == len(sit) == 1


def wait_surface(visual, news, required):
    for attempt in range(12):
        if labels(news.app_visible(visual, visual.ui_xml()), required):
            return
        if attempt != 11:
            time.sleep(0.35)
    raise RuntimeError("Required native surface not observed: " + ", ".join(required))


def visible_canvas(visual, xml):
    packages = {
        node.attrib.get("package") for node in visual.nodes(xml)
        if visual.point(node) is not None and node.attrib.get("visible-to-user") != "false"
    }
    return visual.APP_ID in packages and packages <= {visual.APP_ID, "android", "com.android.systemui"}


def library_settings_target(visual, news, xml):
    """The Library header Action, not the identically labelled bottom Dock tab."""
    if not visible_canvas(visual, xml):
        return None
    if not labels(news.app_visible(visual, xml), ("Alo-Apps", "Apps suchen")):
        return None
    bounds = news.scroll_bounds(visual, xml)
    left, top, right, bottom = bounds

    def inside(node):
        value = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.attrib.get("bounds", ""))
        if not value:
            return False
        nl, nt, nr, nb = map(int, value.groups())
        return left <= nl < nr <= right and top <= nt < nb <= bottom

    # Source: Library.js renders the header within its ScrollView, while Dock
    # is outside that ScrollView. Require both the hierarchy and observed bounds.
    containers = [
        node for node in visual.nodes(xml)
        if node.attrib.get("package") == visual.APP_ID
        and node.attrib.get("class") == "android.widget.ScrollView"
        and node.attrib.get("scrollable") == "true"
        and node.attrib.get("visible-to-user") != "false"
        and tuple(map(int, re.findall(r"\d+", node.attrib.get("bounds", "")))) == bounds
    ]
    visual.insist(len(containers) == 1, "Expected unique observed Library ScrollView")
    descendants = [
        node for node in containers[0].iter("node")
        if node is not containers[0] and node.attrib.get("package") == visual.APP_ID
        and node.attrib.get("visible-to-user") != "false" and inside(node)
    ]

    def exact(label, action=False):
        result = [
            node for node in descendants
            if label in (node.attrib.get("content-desc"), node.attrib.get("text"))
            and (not action or (node.attrib.get("content-desc") == label
                and node.attrib.get("clickable") == "true" and node.attrib.get("enabled") != "false"))
        ]
        visual.insist(len(result) <= 1, "Ambiguous Library header control: " + label)
        return result[0] if result else None

    heading = exact("Alo-Apps")
    back = exact("Zurück zu Mira", action=True)
    target = exact("Einstellungen", action=True)
    if heading is None or back is None or target is None:
        return None
    hx, hy = visual.point(heading)
    bx, by = visual.point(back)
    tx, ty = visual.point(target)
    # All three are in the same source header row, left/back to right/settings.
    # This rejects a coincidentally labelled card lower in the scroll view.
    if not (bx < hx < tx and abs(by - hy) <= 88 and abs(ty - hy) <= 88):
        return None
    return target


def tap_library_settings(visual, news):
    target = library_settings_target(visual, news, visual.ui_xml())
    visual.insist(target is not None, "Unique visible Library Settings header action not observed")
    x, y = visual.point(target)
    # One observed action only. No fallback to a guessed coordinate, Dock, or
    # duplicate label; the subsequent actual Settings readback is mandatory.
    visual.shell("input", "tap", str(x), str(y))


def isolated_diagnostic_focus(window_dump, package):
    # Exactly one current focused window in the already verified offline emulator.
    if not isinstance(window_dump, str) or not re.fullmatch(r"[a-z0-9.]+", package):
        return False
    focused = re.findall(r"^\s*mCurrentFocus=Window\{[^\n]*? (?:u\d+ )?([^\s/]+)/[^\n]*\}\s*$",
                         window_dump, flags=re.MULTILINE)
    return focused == [package]


def diagnostic_surfaces(visual, shots):
    """At most one distinctly named synthetic failure image, not acceptance."""
    try:
        connected = visual.command("adb", "devices").decode().splitlines()[1:]
        if ([row.split() for row in connected if row.strip()] != [[visual.SERIAL, "device"]]
                or visual.shell("getprop", "ro.kernel.qemu") != "1"
                or visual.shell("getprop", "ro.product.cpu.abi") != "x86_64"
                or visual.shell("settings", "get", "global", "airplane_mode_on") != "1"
                or not visual.isolated_package_path(visual.shell("pm", "path", visual.APP_ID))):
            return
        # A keyboard cursor can prevent UiAutomator from ever reaching idle.
        # This fallback is diagnostic only and never satisfies an evidence predicate.
        if not isolated_diagnostic_focus(visual.shell("dumpsys", "window", "windows"), visual.APP_ID):
            return
        data = visual.adb("exec-out", "screencap", "-p")
        if visual.png_size(data) == visual.PIXELS and len(data) <= 8_000_000:
            (shots / "diagnostic-app-surfaces-failure.png").write_bytes(data)
            print("Synthetic app-surface failure diagnostic only, not screenshot-pair acceptance")
    except (RuntimeError, ValueError, OSError, visual.subprocess.CalledProcessError,
            visual.subprocess.TimeoutExpired, visual.ET.ParseError):
        return


def library_top(visual, news, require_settings=False):
    # Reuse actual AOSP fixture Library action. The prior Spotlight smoke may
    # leave its query after selecting Training. Reset only if observed.
    visual.expect_label("App-Bibliothek")
    news.tap_app_label(visual, "App-Bibliothek")
    _, value, clear = news.wait_library_field(visual, {"", "Training", "Wecker 6:45"})
    visual.insist(clear == bool(value), "App Library search reset state differs")
    if value:
        news.tap_app_label(visual, "App-Suche zurücksetzen")
        news.wait_library_field(visual, {""}, clear=False)
    if visual.stable_ime_visibility():
        visual.shell("input", "keyevent", "4")
        visual.stable_ime_visibility(expected=False)
    # Returning to the library may retain a scroll position. Only move within
    # its observed ScrollView, in bounded overlapping downward finger swipes.
    for attempt in range(5):
        xml = visual.ui_xml()
        if labels(news.app_visible(visual, xml), ("Alo-Apps", "Einstellungen", "Apps suchen")):
            if not require_settings or library_settings_target(visual, news, xml) is not None:
                return
        if attempt == 4:
            break
        left, top, right, bottom = news.scroll_bounds(visual, xml)
        x = (left + right) // 2
        y = top + (bottom - top) // 4
        distance = min((bottom - top) // 3, 360)
        visual.shell("input", "swipe", str(x), str(y), str(x), str(y + distance), "350")
        time.sleep(0.35)
    raise RuntimeError("Native Library heading, settings control and search not observed")


def native_draft_field(visible, label):
    matches = {id(node): node for value, _, node in visible
               if value == label and node.attrib.get("class") == "android.widget.EditText"
               and node.attrib.get("enabled") == "true"}
    return len(matches) == 1


def native_control_state(visible, label, enabled, checked=None):
    matched = {id(node): node for value, _, node in visible
               if value == label and (node.attrib.get("clickable") == "true"
                   or node.attrib.get("class") == "android.widget.Button")}
    if len(matched) != 1:
        return False
    node = next(iter(matched.values()))
    if node.attrib.get("enabled") != str(enabled).lower():
        return False
    states = (node.attrib.get("selected"), node.attrib.get("checked"))
    return checked is None or ("true" in states if checked else "false" in states and "true" not in states)


def wait_draft(visual, news, condition, diagnostic=None):
    for attempt in range(12):
        xml = visual.ui_xml()
        canvas = visible_canvas(visual, xml)
        visible = news.app_visible(visual, xml) if canvas else []
        if canvas and condition(visible):
            return
        if attempt == 11 and diagnostic is not None:
            print(diagnostic(visible))
        if attempt != 11:
            time.sleep(0.35)
    raise RuntimeError("Actual native draft control/state not observed")


def capsule_date_dialog(visual, xml):
    # Only the local app's actual Android DATE PICKER hierarchy is accepted.
    # No other dialog, notification shade, or external app can be dismissed.
    nodes = [node for node in visual.nodes(xml)
             if node.attrib.get("package") == visual.APP_ID
             and node.attrib.get("visible-to-user") != "false"]
    ids = {node.attrib.get("resource-id") for node in nodes}
    return (any(node.attrib.get("class") == "android.widget.DatePicker" for node in nodes)
            or {"android:id/date_picker_header_year", "android:id/date_picker_day_picker"} <= ids)


def own_date_text(visible):
    unique = {id(node): node for value, _, node in visible
              if value == "Eigenes Öffnungsdatum" and node.attrib.get("class") == "android.widget.EditText"
              and node.attrib.get("enabled") == "true"}
    if len(unique) != 1:
        return None
    return next(iter(unique.values())).attrib.get("text", "")


def world_selected(visible):
    values = {label for label, _, _ in visible}
    return (native_control_state(visible, "1 Berg", True, True)
            and any(label.startswith("Deine Insel · Mindestwert:") and "1 Berg" in label for label in values)
            and any(label.startswith("Training bringt hier etwas Neues. Noch ")
                    and label.endswith(" Punkte auf Basis des Mindestwerts.") for label in values))


def sleep_comparison_verified(visible):
    values = {label for label, _, _ in visible}
    phrase = "Nach mindestens 7 Stunden Schlaf schaffst du im Schnitt 50 % mehr Wiederholungen."
    def heading(value):
        return value + " 3 Trainingstage" in values or (value in values and "3 Trainingstage" in values)
    def repetitions(value):
        return value + " Wdh. am Tag" in values or (value in values and "Wdh. am Tag" in values)
    return (phrase in values and heading("Ab 7 Stunden Schlaf") and heading("Unter 7 Stunden")
            and repetitions("30") and repetitions("20")
            and native_control_state(visible, "Neu laden", True))


def body_field(visible):
    nodes = {id(node):node for label, _, node in visible
             if label == "Umfang" and node.attrib.get("class") == "android.widget.EditText"
             and node.attrib.get("enabled") == "true"}
    return next(iter(nodes.values())) if len(nodes) == 1 else None


def body_draft(visible, entered):
    node = body_field(visible)
    if node is None:
        return False
    value = (node.attrib.get("text") or "").strip()
    if entered:
        if value != "82" or not native_control_state(visible, "Für heute merken", True):
            return False
    # NativeBody uses the compact en dash placeholder since #1180; the unit is now a separate label.
    elif value not in ("", "–") or not native_control_state(visible, "Für heute merken", False):
        return False
    return native_control_state(visible, "Bauch", True, True)


def body_initial_diagnostic(visible):
    node = body_field(visible)
    empty = node is not None and (node.attrib.get("text") or "").strip() in ("", "–")
    return ("Synthetic body initial evidence: field=%s empty=%s saveDisabled=%s selectedBauch=%s"
            % (node is not None, empty, native_control_state(visible, "Für heute merken", False),
               native_control_state(visible, "Bauch", True, True)))


def board_canvas(visible):
    nodes = {id(node): node for label, _, node in visible if label == "Skizze"}
    if len(nodes) != 1:
        return None
    match = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", next(iter(nodes.values())).attrib.get("bounds", ""))
    if not match:
        return None
    left, top, right, bottom = map(int, match.groups())
    if not (0 <= left < right <= 780 and 0 <= top < bottom <= 1600):
        return None
    if abs((right-left)/(bottom-top)-1.5) > 0.06:
        return None
    return left, top, right, bottom


def blue_ink(data, bounds):
    # Android screencap produces non-interlaced RGB/RGBA 8-bit PNG. Decode it
    # directly, fail closed for other encodings, and count only within canvas.
    if len(data) > 8_000_000 or data[:8] != b"\x89PNG\r\n\x1a\n":
        raise RuntimeError("Unexpected board screenshot")
    off, payload, shape = 8, [], None
    while off + 12 <= len(data):
        size = struct.unpack_from(">I",data,off)[0]
        if off+12+size > len(data):
            raise RuntimeError("Invalid board PNG chunk")
        kind = data[off+4:off+8]
        body = data[off+8:off+8+size]
        if kind == b"IHDR":
            if size != 13 or shape is not None:
                raise RuntimeError("Invalid board PNG header")
            shape = struct.unpack(">IIBBBBB",body)
        elif kind == b"IDAT":
            payload.append(body)
        elif kind == b"IEND":
            break
        off += size+12
    if shape is None or shape[:2] != (780,1600) or shape[2] != 8 or shape[3] not in (2,6) or shape[4:] != (0,0,0):
        raise RuntimeError("Unsupported board PNG encoding")
    width,height=shape[:2]
    stride = 3 if shape[3] == 2 else 4
    row_size=width*stride
    limit=height*(row_size+1)
    dec=zlib.decompressobj()
    raw=dec.decompress(b"".join(payload),limit+1)
    if len(raw)!=limit or not dec.eof or dec.unconsumed_tail:
        raise RuntimeError("Invalid board PNG pixels")
    before=bytearray(row_size)
    n=0
    extent=None
    left,top,right,bottom=bounds
    if not (0<=left<right<=width and 0<=top<bottom<=height):
        raise RuntimeError("Invalid board region")
    for y in range(bottom):
        pos=y*(row_size+1)
        mode=raw[pos]
        line=bytearray(raw[pos+1:pos+1+row_size])
        if mode not in range(5): raise RuntimeError("Unsupported PNG filter")
        if mode:
            for i in range(row_size):
                a=line[i-stride] if i>=stride else 0
                b=before[i]
                c=before[i-stride] if i>=stride else 0
                if mode==1: f=a
                elif mode==2: f=b
                elif mode==3: f=(a+b)//2
                else:
                    t=a+b-c
                    pa,pb,pc=abs(t-a),abs(t-b),abs(t-c)
                    f=a if pa<=pb and pa<=pc else b if pb<=pc else c
                line[i]=(line[i]+f)&255
        if y>=top:
            for i in range(left*stride,right*stride,stride):
                r,g,b=line[i:i+3]
                if abs(r-124)<=6 and abs(g-199)<=6 and abs(b-255)<=6:
                    n+=1
                    x=i//stride
                    if extent is None: extent=(x,y,x,y)
                    else: extent=(min(extent[0],x),min(extent[1],y),max(extent[2],x),max(extent[3],y))
        before=line
    return n,extent


def blue_pixels(data, bounds):
    return blue_ink(data,bounds)[0]


def full_board_stroke(data,bounds):
    # The fixture swipes from 20%/25% to 80%/75%. A dot or cancelled
    # short stroke must not pass merely for containing blue pixels.
    n,extent=blue_ink(data,bounds)
    if n<=50 or extent is None: return False
    left,top,right,bottom=bounds
    w,h=right-left,bottom-top
    x1,y1,x2,y2=extent
    return (
        x2-x1 >= .45*w and y2-y1 >= .35*h
        and abs(x1-(left+w//5)) <= .10*w
        and abs(x2-(left+4*w//5)) <= .10*w
        and abs(y1-(top+h//4)) <= .12*h
        and abs(y2-(top+3*h//4)) <= .12*h
    )


def open_draft_tool(visual, news, tool, required, query=None):
    # Previous tool is an actual modal. Close it and use the exact search
    # control again; never save anything or launch a provider.
    news.tap_app_label(visual, "Werkzeug schließen")
    wait_surface(visual, news, ("Werkzeuge filtern", "Suche löschen"))
    news.tap_app_label(visual, "Suche löschen")
    news.tap_app_label(visual, "Werkzeuge filtern")
    visual.stable_ime_visibility(expected=True)
    visual.shell("input", "text", query or tool)
    result = tool + ", Teilfunktion verfügbar"
    wait_surface(visual, news, (result, "Suche löschen"))
    if visual.stable_ime_visibility():
        visual.shell("input", "keyevent", "4")
        visual.stable_ime_visibility(expected=False)
    news.tap_app_label(visual, result)
    wait_surface(visual, news, required)


def capture_surfaces(visual, shots, news, permit):
    news.consume_news_preflight(visual, permit)
    proof = json.loads((shots / "native-actions.json").read_text())
    visual.insist(same_run(visual, proof), "Verified same-run Spotlight evidence required")
    head = source_head(shots)
    visual.wait_boot()
    visual.insist(visual.shell("settings", "get", "global", "airplane_mode_on") == "1"
                  and visual.isolated_package_path(visual.shell("pm", "path", visual.APP_ID)),
                  "Expected installed offline isolated fixture")
    visual.insist("780x1600" in visual.shell("wm", "size") and "320" in visual.shell("wm", "density"),
                  "Unexpected native surface viewport")
    digests = {}

    def shot(name, required, extra=None):
        visual.insist(not visual.stable_ime_visibility(), "IME must be hidden before surface capture")
        xml = visual.ui_xml()
        visible = news.app_visible(visual, xml)
        visual.insist(visible_canvas(visual, xml) and labels(visible, required)
                      and (extra is None or extra(visible)),
                      "Expected isolated visible surface before capture")
        visual.insist(visual.shell("settings", "get", "global", "airplane_mode_on") == "1",
                      "Emulator no longer offline")
        data = visual.adb("exec-out", "screencap", "-p")
        visual.insist(visual.png_size(data) == visual.PIXELS and len(data) <= 8_000_000,
                      "Unexpected native surface PNG")
        (shots / f"native-surfaces-{name}.png").write_bytes(data)
        digests[name] = hashlib.sha256(data).hexdigest()

    try:
        library_top(visual, news)
        shot("library", ("Alo-Apps", "Apps suchen"))
        news.scroll_until(visual, lambda nodes: news.label_present(nodes, "Nexus öffnen"))
        news.tap_app_label(visual, "Nexus öffnen")
        # Actual fixture room and current native status; no send or read-marker
        # mutation (never enter a room, favorite, profile edit or privacy setting).
        wait_surface(visual, news, NEXUS_LABELS)
        shot("nexus", NEXUS_LABELS)

        library_top(visual, news, require_settings=True)
        tap_library_settings(visual, news)
        settings_labels = wait_profile_header(visual, news)
        shot("settings", settings_labels, profile_collapsed)
        verify_profile_editor(visual, news)
        # The profile header and search do not fit simultaneously at 390 × 800.
        # Keep the header proof, then require a separate visible genuine edit field.
        scroll_settings_search(visual, news)
        shot("settings-search", (SETTINGS_SEARCH,), settings_search_observed)
        observe_settings_app_query(visual, news)
        shot("settings-app-query", (), settings_app_query_observed)
        clear_settings_app_query(visual, news)
        observe_settings_app_query(visual, news)
        target = mira_settings_result(news.app_visible(visual, visual.ui_xml()))
        visual.insist(target is not None, "Unique Mira settings search result required")
        x, y = visual.point(target)
        visual.shell("input", "tap", str(x), str(y))
        mira_overview = ("Mira-Einstellungen schließen", "So ist Mira", "Miras Stimme", "Alo Pets", "KI-Anbieter")
        wait_surface(visual, news, mira_overview)
        shot("mira-settings", mira_overview)
        news.tap_app_label(visual, "Miras Stimme")
        voice = lambda nodes: mira_detail_open(nodes, "Miras Stimme", "Antworten vorlesen")
        wait_draft(visual, news, voice)
        shot("mira-settings-voice", (), voice)
        news.tap_app_label(visual, "Einstellungsfenster schließen")
        wait_surface(visual, news, mira_overview)
        news.scroll_until(visual, lambda nodes: news.label_present(nodes, "Daten, die beim Senden mitgehen"))
        news.tap_app_label(visual, "Daten, die beim Senden mitgehen")
        sent = lambda nodes: mira_detail_open(nodes, "Daten, die beim Senden mitgehen", "Was an Alo gesendet wird")
        wait_draft(visual, news, sent)
        shot("mira-settings-data", (), sent)
        news.tap_app_label(visual, "Einstellungsfenster schließen")
        wait_surface(visual, news, ("Mira-Einstellungen schließen",))
        news.tap_app_label(visual, "Mira-Einstellungen schließen")

        # Real local Spotlight draft path. The offline system-clock adapter is
        # deliberately unavailable, and no draft is saved or handed to Android.
        library_top(visual, news)
        visual.expect_label("Überall suchen", tap=True)
        visual.expect_label("Spotlight schließen")
        visual.hide_spotlight_keyboard()
        visual.expect_label("Nach Wecker 6:45 suchen", tap=True)
        visual.expect_label("Weckzeit 06:45 vorbereiten")
        visual.hide_spotlight_keyboard()
        visual.expect_label("Weckzeit 06:45 vorbereiten", tap=True)
        wait_draft(visual, news, alarm_draft_time)
        news.scroll_until(visual, lambda nodes: True if native_control_state(nodes, "Wochenende", True) else None)
        news.tap_app_label(visual, "Wochenende")
        wait_draft(visual, news, alarm_weekend_observed)
        shot("alarm", ("An diesen Tagen",), alarm_weekend_observed)
        news.scroll_until(visual, lambda nodes: True if alarm_unsaved_observed(nodes) else None)

        library_top(visual, news, require_settings=True)
        tap_library_settings(visual, news)
        wait_profile_header(visual, news)
        news.tap_app_label(visual, "Charakter öffnen")
        character_labels = ("Dein Charakter", "Stufe 3 · Mindestwert", "Stärke Details")
        wait_surface(visual, news, character_labels)
        shot("character", character_labels)
        # No reward selection; only expand genuine read-only source details.
        for ability, facts in (
            ("Stärke Details", ("2 Trainings", "20 Punkte")),
            ("Sozial Details", ("3 Battles", "45 Punkte", "0 Freunde", "0 Punkte")),
            ("Disziplin Details", ("7 Tage in der längsten Serie", "84 Punkte")),
        ):
            news.scroll_until(visual, lambda nodes: news.label_present(nodes, ability))
            news.tap_app_label(visual, ability)
            news.scroll_until(visual, lambda nodes: True if labels(nodes, facts) else None)
        news.tap_app_label(visual, "Werkzeug schließen")

        library_top(visual, news)
        news.scroll_until(visual, lambda nodes: news.label_present(nodes, "Übungen öffnen"))
        news.tap_app_label(visual, "Übungen öffnen")
        # No workout start, favorites mutation or provider call. Real scrollable first view.
        exercise_labels = ("Übungen durchsuchen", "Alle Übungen")
        wait_surface(visual, news, exercise_labels)
        visible = news.app_visible(visual, visual.ui_xml())
        visual.insist(exercise_sample_observed(visible), "Native synthetic 10-rep hero, 20 best and Sit-Ups row not observed")
        # Retain exact observed action labels for the screenshot recheck.
        observed = tuple(label for label, _, _ in visible if label.startswith(("Weiter mit Push-Ups ·", "Push-Ups starten ·", "Sit-Ups starten ·")))
        shot("exercises", exercise_labels + observed)

        library_top(visual, news)
        news.scroll_until(visual, lambda nodes: news.label_present(nodes, "Werkzeuge öffnen"))
        news.tap_app_label(visual, "Werkzeuge öffnen")
        tool_labels = ("Werkzeuge", "Werkzeuge filtern", "Spielen und wachsen")
        wait_workspace_tabs(visual, news, "Werkzeuge", tool_labels)
        shot("tools", tool_labels, lambda visible: workspace_tab_row(visible, "Werkzeuge") is not None)
        tap_workspace_tab(visual, news, "Werkzeuge", "Marketplace", tool_labels)
        market_labels = ("Marketplace", "Apps und Spiele suchen")
        wait_workspace_tabs(visual, news, "Marketplace", market_labels)
        tap_workspace_tab(visual, news, "Marketplace", "Apps", market_labels)
        wait_surface(visual, news, ("Alo-Apps", "Apps suchen"))
        news.scroll_until(visual, lambda nodes: news.label_present(nodes, "Werkzeuge öffnen"))
        news.tap_app_label(visual, "Werkzeuge öffnen")
        wait_workspace_tabs(visual, news, "Werkzeuge", tool_labels)
        news.tap_app_label(visual, "Werkzeuge filtern")
        visual.stable_ime_visibility(expected=True)
        visual.shell("input", "text", "Maximalkraft")
        result_label = "Maximalkraft, Teilfunktion verfügbar"
        wait_surface(visual, news, (result_label, "Suche löschen"))
        if visual.stable_ime_visibility():
            visual.shell("input", "keyevent", "4")
            visual.stable_ime_visibility(expected=False)
        news.tap_app_label(visual, result_label)
        result_labels = ("Werkzeug schließen", "Maximalkraft", "70 kg", "geschätztes Maximum für eine Wiederholung")
        wait_surface(visual, news, result_labels)
        shot("tools-strength", result_labels)
        diary_labels = ("Werkzeug schließen", "Tagebuch", "Gut", "Heute", "Speichern")
        open_draft_tool(visual, news, "Tagebuch", diary_labels)
        wait_draft(visual, news, lambda v: native_draft_field(v, "Heute")
                   and native_control_state(v, "Speichern", False))
        news.tap_app_label(visual, "Gut")
        diary_selected = lambda v: native_draft_field(v, "Heute") and native_control_state(v, "Gut", True, True) and native_control_state(v, "Speichern", True)
        wait_draft(visual, news, diary_selected)
        shot("tools-diary", diary_labels, diary_selected)
        # No save; only change ephemeral form state. Closing discards the draft.
        capsule_labels = ("Werkzeug schließen", "Zeitkapsel", "Nachricht an dein späteres Ich", "Eigener Tag")
        open_draft_tool(visual, news, "Zeitkapsel", capsule_labels)
        wait_draft(visual, news, lambda v: native_draft_field(v, "Nachricht an dein späteres Ich"))
        news.tap_app_label(visual, "Eigener Tag")
        wait_draft(visual, news, lambda v: native_control_state(v, "Eigener Tag", True, True))
        capsule_selected = lambda v: native_draft_field(v, "Eigenes Öffnungsdatum") and native_control_state(v, "Verschließen", False)
        news.scroll_until(visual, lambda nodes: True if capsule_selected(nodes) else None)
        shot("tools-capsule", ("Werkzeug schließen", "Zeitkapsel", "Eigenes Öffnungsdatum", "Verschließen"), capsule_selected)
        before_date = own_date_text(news.app_visible(visual, visual.ui_xml()))
        visual.insist(before_date is not None and not re.fullmatch(r"20\d\d-\d\d-\d\d", before_date),
                      "Expected unsaved empty custom date before opening local calendar")
        news.tap_app_label(visual, "Kalender öffnen")
        for attempt in range(12):
            if capsule_date_dialog(visual, visual.ui_xml()):
                break
            if attempt != 11: time.sleep(0.35)
        else:
            raise RuntimeError("Actual local in-app Android date picker hierarchy not observed")
        visual.insist(visual.shell("settings", "get", "global", "airplane_mode_on") == "1",
                      "Emulator no longer offline")
        # Dismiss only the observed local date dialog. No selection, save or provider.
        visual.shell("input", "keyevent", "4")
        wait_draft(visual, news, lambda v: capsule_selected(v) and own_date_text(v) == before_date)

        world_labels = ("Werkzeug schließen", "Deine Welt", "1 Berg")
        open_draft_tool(visual, news, "Deine Welt", world_labels, query="Welt")
        news.tap_app_label(visual, "1 Berg")
        wait_draft(visual, news, world_selected)
        shot("tools-world", world_labels, world_selected)

        sleep_labels = ("Werkzeug schließen", "Schlaf und Training", "Meine Werte vergleichen")
        open_draft_tool(visual, news, "Schlaf und Training", sleep_labels, query="Schlaf")
        wait_draft(visual, news, lambda v: native_control_state(v, "Meine Werte vergleichen", True))
        news.tap_app_label(visual, "Meine Werte vergleichen")
        wait_draft(visual, news, sleep_comparison_verified)
        shot("tools-sleep", ("Werkzeug schließen", "Schlaf und Training", "Neu laden"), sleep_comparison_verified)

        body_labels = ("Werkzeug schließen", "Körpermaße", "Bauch", "Umfang", "Für heute merken")
        open_draft_tool(visual, news, "Körpermaße", body_labels, query="Umfang")
        wait_draft(visual, news, lambda v: body_draft(v, False), body_initial_diagnostic)
        field = body_field(news.app_visible(visual, visual.ui_xml()))
        visual.insist(field is not None, "Missing exact body edit control")
        x, y = visual.point(field)
        visual.shell("input", "tap", str(x), str(y))
        visual.stable_ime_visibility(expected=True)
        visual.shell("input", "text", "82")
        # A normal Done/Enter action commits only the input focus, not the
        # measurement. It avoids leaving the cursor blinking in the field.
        visual.shell("input", "keyevent", "66")
        if visual.stable_ime_visibility():
            visual.shell("input", "keyevent", "4")
            visual.stable_ime_visibility(expected=False)
        # Android can retain the scroll offset used to bring the field above
        # the keyboard. Restore the top of the same modal before accepting
        # both the selected Bauch button and unchanged 82-cm edit.
        for attempt in range(4):
            try:
                xml = visual.ui_xml()
            except visual.ET.ParseError:
                # The actual input can leave a blinking focus even after the
                # IME disappears. One ordinary hardware Tab moves focus
                # without activating any control. Fresh hierarchy and exact
                # unsaved draft are still required; no stale XML fallback.
                if attempt != 0:
                    raise
                visual.stable_ime_visibility(expected=False)
                visual.shell("input", "keyevent", "61")
                xml = visual.ui_xml()
            visible = news.app_visible(visual, xml)
            if body_draft(visible, True):
                break
            if attempt == 3:
                raise RuntimeError("Measured draft and selected body area not observed together")
            field = body_field(visible)
            visual.insist(field is not None and field.attrib.get("text") == "82" and native_control_state(visible, "Für heute merken", True),
                          "Body draft value not confirmed before scroll")
            left, top, right, bottom = news.scroll_bounds(visual, xml)
            x = right - 12
            y = top + (bottom-top)//4
            visual.shell("input", "swipe", str(x), str(y), str(x), str(y+min(300,(bottom-top)//2)), "350")
        shot("tools-body", body_labels, lambda v: body_draft(v, True))
        # No save: close/re-open and prove the empty draft stayed unsaved.
        open_draft_tool(visual, news, "Körpermaße", body_labels, query="Umfang")
        wait_draft(visual, news, lambda v: body_draft(v, False))
        # No board persistence: require actual touch ink, then undo and reopen.
        board_labels = ("Werkzeug schließen", "Whiteboard", "Skizze", "Blau", "Letzten Strich zurücknehmen")
        open_draft_tool(visual, news, "Whiteboard", board_labels)
        wait_draft(visual, news, lambda v: board_canvas(v) is not None and native_control_state(v, "Letzten Strich zurücknehmen", False))
        area = board_canvas(news.app_visible(visual, visual.ui_xml()))
        visual.insist(blue_pixels(visual.adb("exec-out", "screencap", "-p"), area) == 0, "Board must initially be empty")
        news.tap_app_label(visual, "Blau")
        left, top, right, bottom = area
        x1,y1=left+(right-left)//5,top+(bottom-top)//4
        x2,y2=left+4*(right-left)//5,top+3*(bottom-top)//4
        visual.shell("input", "swipe", str(x1), str(y1), str(x2), str(y2), "450")
        wait_draft(visual, news, lambda v: board_canvas(v) == area and native_control_state(v, "Letzten Strich zurücknehmen", True))
        shot("tools-board", board_labels)
        visual.insist(full_board_stroke((shots / "native-surfaces-tools-board.png").read_bytes(), area),
                      "Actual native stroke did not reach both intended endpoint regions")
        news.tap_app_label(visual, "Letzten Strich zurücknehmen")
        wait_draft(visual, news, lambda v: board_canvas(v) == area and native_control_state(v, "Letzten Strich zurücknehmen", False))
        visual.insist(blue_pixels(visual.adb("exec-out", "screencap", "-p"), area)==0, "Undo did not remove the stroke")
        open_draft_tool(visual, news, "Whiteboard", board_labels)
        wait_draft(visual, news, lambda v: board_canvas(v) is not None and native_control_state(v, "Letzten Strich zurücknehmen", False))
        news.tap_app_label(visual, "Werkzeug schließen")

    except (RuntimeError, ValueError, OSError, visual.subprocess.CalledProcessError,
            visual.subprocess.TimeoutExpired, visual.ET.ParseError):
        diagnostic_surfaces(visual, shots)
        raise

    (shots / "native-surfaces-actions.json").write_text(json.dumps({
        "syntheticFixture": True, "actualEmulator": visual.SERIAL, "offline": True,
        "package": visual.APP_ID, "sourceHead": head, "logicalDisplay": [390, 800],
        "pixelDisplay": list(visual.PIXELS), "observed": OBSERVED, "sha256": digests,
        "realAccount": False, "dataWrites": False, "providerRequests": 0, "parityClaim": False,
        "profileLookFixture": PROFILE_LOOK_FIXTURE, "exerciseFixture": EXERCISE_FIXTURE,
        "profileEditorVerified": True, "workspaceTabsVerified": True,
        "settingsAppFixture": SETTINGS_APP_FIXTURE, "settingsAppQueryVerified": True,
        "miraSettingsFixture": MIRA_SETTINGS_FIXTURE, "miraSettingsDetailsVerified": True,
        "alarmFixture": ALARM_FIXTURE, "alarmDraftVerified": True,
        "characterFixture": CHARACTER_FIXTURE, "characterSourcesVerified": True,
        "draftToolFixture": DRAFT_TOOL_FIXTURE, "draftControlsVerified": True,
        "worldFixture": WORLD_FIXTURE, "worldSelectionVerified": True, "nativeDateDialogVerified": True,
        "sleepFixture": SLEEP_FIXTURE, "sleepComparisonVerified": True,
        "bodyFixture": BODY_FIXTURE, "bodyDraftVerified": True,
        "boardFixture": BOARD_FIXTURE, "boardStrokeVerified": True, "boardStrokeSpanVerified": True,
    }, ensure_ascii=False, indent=2) + "\n")


def valid_evidence(visual, native, web, head, native_digests, web_digests):
    return (
        native.get("package") == visual.APP_ID and native.get("actualEmulator") == visual.SERIAL
        and native.get("offline") is True
        and native.get("profileEditorVerified") is True and native.get("workspaceTabsVerified") is True
        and native.get("nativeDateDialogVerified") is True
        and native.get("boardStrokeSpanVerified") is True
        and native.get("logicalDisplay") == [390, 800] and native.get("pixelDisplay") == list(visual.PIXELS)
        and web.get("logicalViewport") == [390, 800] and web.get("pixelSize") == list(visual.PIXELS)
        and all(p.get("syntheticFixture") is True and p.get("realAccount") is False
                and p.get("dataWrites") is False and type(p.get("providerRequests")) is int
                and p["providerRequests"] == 0 and p.get("parityClaim") is False
                and p.get("sourceHead") == head and p.get("observed") == OBSERVED
                and p.get("settingsAppFixture") == SETTINGS_APP_FIXTURE and p.get("settingsAppQueryVerified") is True
                and p.get("miraSettingsFixture") == MIRA_SETTINGS_FIXTURE and p.get("miraSettingsDetailsVerified") is True
                and p.get("alarmFixture") == ALARM_FIXTURE and p.get("alarmDraftVerified") is True
                and p.get("profileLookFixture") == PROFILE_LOOK_FIXTURE
                and p.get("exerciseFixture") == EXERCISE_FIXTURE
                and p.get("characterFixture") == CHARACTER_FIXTURE and p.get("characterSourcesVerified") is True
                and p.get("draftToolFixture") == DRAFT_TOOL_FIXTURE and p.get("draftControlsVerified") is True
                and p.get("worldFixture") == WORLD_FIXTURE and p.get("worldSelectionVerified") is True
                and p.get("sleepFixture") == SLEEP_FIXTURE and p.get("sleepComparisonVerified") is True
                and p.get("bodyFixture") == BODY_FIXTURE and p.get("bodyDraftVerified") is True
                and p.get("boardFixture") == BOARD_FIXTURE and p.get("boardStrokeVerified") is True
                for p in (native, web))
        and set(native_digests) == set(web_digests) == set(SCREENS)
        and native.get("sha256") == native_digests and web.get("sha256") == web_digests
    )


def compare_surfaces(visual, shots):
    digests = {"native": {}, "web": {}}
    for screen in SCREENS:
        for platform in digests:
            name = shots / f"{platform}-surfaces-{screen}.png"
            visual.insist(name.is_file(), "Missing surface screenshot: " + name.name)
            data = name.read_bytes()
            visual.insist(visual.png_size(data) == visual.PIXELS and len(data) <= 8_000_000,
                          "Unexpected surface PNG: " + name.name)
            digests[platform][screen] = hashlib.sha256(data).hexdigest()
    native = json.loads((shots / "native-surfaces-actions.json").read_text())
    web = json.loads((shots / "web-surfaces-actions.json").read_text())
    visual.insist(valid_evidence(visual, native, web, source_head(shots), digests["native"], digests["web"]),
                  "App surface action or source evidence missing")
    (shots / "surfaces-comparison.json").write_text(json.dumps({
        "pairs": list(SCREENS), "sourceHead": source_head(shots),
        "logicalOuterViewport": [390, 800], "pixelSizeEach": list(visual.PIXELS),
        "meaning": "Real read-only navigation and landing screenshots from isolated fixtures. Native system bars consume viewport, matching synthetic cloud profile look and exercise sample were loaded read-only; the exact public Gemini API settings query produces the original Mira app settings result (no key, provider call or settings change); the actual Mira settings overview and voice and sent-data dialogs were opened and closed without changing any setting; different capabilities are visible; the same 06:45 weekend unsaved alarm draft is visible, the Android system clock is blocked in the fixture, and no alarm was activated or saved; the actual settings search is separately visible after bounded scrolling; the saved banner status was checked inside the reopened editor without writing and actual Android Tools/Marketplace/Apps navigation was exercised; Character shows four matching synthetic account sources, while missing native-only inputs and Web-local progress can still differ; Tools are opened and the shared 60 kg × 5 1RM result is verified without saving a set; Diary mood selection and time-capsule custom date selection are real unsaved drafts; no letter or diary entry was saved; actual native local Android date dialog was opened and cancelled without changing the draft; the World island and Strength selection are verified, unavailable Web-local inputs and local sky can differ; Schlaf und Training reads a separate synthetic six-day history scope, and the actual calculation reports 50 percent more repetitions (30 versus 20, three days each). Earlier account fixtures remain unchanged. Body measurement 82 cm was entered as a draft and left unsaved; on reopening, the Native empty input or the Web default returned. A blue Whiteboard stroke was drawn, both intended endpoint regions and the stroke span were verified from actual Android pixels, then undone without saving. Incidental recent history is synthetic. Other fixture state and feature capabilities differ. No pixel or full feature parity.",
        "samePrivateData": False, "profileLookFixture": PROFILE_LOOK_FIXTURE, "exerciseFixture": EXERCISE_FIXTURE, "characterFixture": CHARACTER_FIXTURE, "sleepFixture": SLEEP_FIXTURE, "bodyFixture": BODY_FIXTURE, "boardFixture": BOARD_FIXTURE, "parityClaim": False,
    }, ensure_ascii=False, indent=2) + "\n")
